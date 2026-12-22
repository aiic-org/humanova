# SPDX-License-Identifier: Apache-2.0
"""Exercise queue ordering, private submissions and append-only review history."""

from concurrent.futures import ThreadPoolExecutor
import json

from pydantic import ValidationError
import pytest

from src.caseworker.dashboard import (
    PERSONAS, CaseworkerQueueStore, CreateCaseRequest, OfficerDecisionRequest,
)


@pytest.fixture
def intake():
    # The sixth scenario has no conflict or review trigger before a document fails.
    row = json.loads(PERSONAS.read_text(encoding="utf-8"))[5]
    return {"district": row["district"], "profile": row["profile"]}


def test_seeded_queue_orders_conflicts_before_medical_reviews_and_standard_cases():
    queue = CaseworkerQueueStore()
    cases = queue.list_cases()
    assert len(cases) == 10
    assert all(c.is_synthetic and c.review_status == "PENDING_REVIEW" for c in cases)
    assert all(c.policy_citations and c.audit_log[0].actor_role == "system" for c in cases)
    assert all(c.disability_type for c in cases)
    assert [c.priority_level for c in cases] == ["HIGH"] * 4 + ["MEDIUM"] * 5 + ["STANDARD"]
    assert queue.list_cases(has_contradiction=True) == cases[:4]
    assert [c.case_id for c in cases[:4]] == [
        "SYNTH-CASE-010", "SYNTH-CASE-009", "SYNTH-CASE-005", "SYNTH-CASE-001",
    ]
    assert cases[4].case_id == "SYNTH-CASE-008"
    assert any("certification" in reason for reason in cases[4].review_triggers)
    assert queue.list_cases(status="PENDING_REVIEW", has_contradiction=False,
                            district="port of spain") == [cases[-1]]


@pytest.mark.parametrize("claimed_synthetic", [False, True])
def test_only_bundled_examples_can_retain_labels_and_disability_type(intake, claimed_synthetic):
    queue = CaseworkerQueueStore(seed=False)
    profile = {**intake["profile"], "existing_grants": ["PRIVATE_INPUT"]}
    request = CreateCaseRequest(
        profile=profile, is_synthetic=claimed_synthetic, applicant_label="PRIVATE_LABEL",
    )
    case = queue.create_case(request)
    assert not case.is_synthetic and case.case_id.startswith("CASE-")
    assert case.applicant_label == "Applicant" and case.disability_type is None
    assert case.district == "Not specified" and not case.accommodations_requested
    assert case.audit_log[0].actor_role == "applicant_intake"
    assert "PRIVATE" not in queue.get_case(case.case_id).model_dump_json()


def test_failed_photo_alone_escalates_a_case_without_retaining_private_payloads(intake):
    queue = CaseworkerQueueStore(seed=False)
    summary = {"document_type": "bank_passbook", "is_acceptable": False,
               "missing_elements": ["holder name"]}
    check = {**summary, "raw_text": "PRIVATE", "image": "PRIVATE",
             "detected_keywords": ["PRIVATE"], "actionable_feedback": ["PRIVATE"]}
    req = CreateCaseRequest(**intake, applicant_label="PRIVATE", ocr_checks=[check])
    packet = queue.create_case(req)
    assert packet.priority_level == "HIGH" and not packet.has_policy_contradiction
    assert not packet.eligibility_report.requires_caseworker_review
    assert any("passbook" in reason for reason in packet.review_triggers)
    assert packet.ocr_checks == [summary]
    assert packet.audit_log[0].actor_role == "applicant_intake"
    assert "PRIVATE" not in packet.model_dump_json() and "profile" not in packet.model_dump()

    # Neither a post-submit edit nor a modified response can change queue state.
    req.ocr_checks[0]["missing_elements"].clear()
    packet.ocr_checks.clear()
    queue.list_cases()[0].policy_citations.clear()
    stored = queue.get_case(packet.case_id)
    assert stored.ocr_checks == [summary] and stored.policy_citations


@pytest.mark.parametrize("invalid", [
    {"is_synthetic": "true"}, {"review_status": "DEFERRED"},
    {"district": "PRIVATE"}, {"accommodations_requested": ["PRIVATE"]},
    {"ocr_checks": [{"document_type": "national_id", "is_acceptable": False,
                     "missing_elements": ["PRIVATE"]}]},
    {"ocr_checks": [{"document_type": "national_id", "is_acceptable": True, "is_blurry": True}]},
])
def test_intake_rejects_unsupported_fields_and_untrusted_flags(intake, invalid):
    with pytest.raises(ValidationError):
        CreateCaseRequest.model_validate({**intake, **invalid})


@pytest.mark.parametrize("invalid", [
    {"officer_note": "   wait   "}, {"officer_note": "     "}, {"actor_role": "system"},
    {"officer_note": "Contact test@example.invalid"}, {"accommodation_notes": "ID 00000000"},
    {"action": "OVERRIDE_RULE_OUTCOME", "override_programme_code": "DAGA"},
    {"action": "OVERRIDE_RULE_OUTCOME", "override_status": "ELIGIBLE"},
    {"override_programme_code": "TATT", "override_status": "INELIGIBLE"},
])
def test_decision_requires_a_human_rationale_and_consistent_override_fields(invalid):
    with pytest.raises(ValidationError):
        OfficerDecisionRequest.model_validate({
            "action": "DEFER", "actor_role": "caseworker", "officer_note": "Check", **invalid,
        })


def test_successive_overrides_preserve_engine_verdict_and_immutable_audit_entries():
    queue = CaseworkerQueueStore()
    original = queue.get_case("SYNTH-CASE-001")
    adult = next(d for d in original.eligibility_report.decisions if d.programme_code == "DAGA")
    assert adult.status == "ELIGIBLE"

    def override(status, note):
        return queue.record_decision(original.case_id, OfficerDecisionRequest(
            actor_role="caseworker", action="OVERRIDE_RULE_OUTCOME", officer_note=note,
            override_programme_code="DAGA", override_status=status,
        ))

    first = override("CONDITIONALLY_ELIGIBLE", "Clarify 18+ vs 40+ with the Local Board.")
    second = override("ELIGIBLE", "Reviewed the clarification.")
    assert first.review_status == second.review_status == "OVERRIDDEN_BY_OFFICER"
    assert first.eligibility_report == second.eligibility_report == original.eligibility_report
    assert first.programme_overrides == {"DAGA": "CONDITIONALLY_ELIGIBLE"}
    assert second.programme_overrides == {"DAGA": "ELIGIBLE"}
    assert second.officer_override_notes == "Reviewed the clarification."
    assert len(second.audit_log) == 3
    assert second.audit_log[:-1] == first.audit_log
    assert "18+ vs 40+" in first.audit_log[-1].notes
    assert "CONDITIONALLY_ELIGIBLE" in second.audit_log[-1].notes
    with pytest.raises(ValidationError):
        first.audit_log[-1].notes = "Changed"
    second.audit_log.clear()
    second.eligibility_report.decisions.clear()
    saved = queue.get_case(original.case_id)
    assert len(saved.audit_log) == 3 and saved.eligibility_report == original.eligibility_report


def test_parallel_intakes_and_decisions_never_lose_an_event(intake):
    queue = CaseworkerQueueStore(seed=False)
    req = CreateCaseRequest(**intake)
    decisions = [
        OfficerDecisionRequest(actor_role="ngo_advocate", officer_note=f"Review step {i}",
                               action="DEFER" if i % 2 else "REQUEST_MORE_INFO")
        for i in range(12)
    ]
    with ThreadPoolExecutor(max_workers=4) as pool:
        cases = list(pool.map(queue.create_case, [req] * len(decisions)))
        assert len({c.case_id for c in cases}) == len(queue.list_cases()) == len(decisions)
        case_id = cases[0].case_id
        list(pool.map(lambda d: queue.record_decision(case_id, d), decisions))

    packet = queue.get_case(case_id)
    events = packet.audit_log
    assert len({e.event_id for e in events}) == len(events) == 1 + len(decisions)
    assert {e.notes for e in events[1:]} == {d.officer_note for d in decisions}
    assert events[0].previous_status is None and events[-1].new_status == packet.review_status
    for prior, event in zip(events, events[1:]):
        assert event.previous_status == prior.new_status
        assert event.actor_role == "ngo_advocate" and event.case_id == case_id
        assert event.new_status == ("DEFERRED" if event.action == "DEFER" else "NEEDS_INFO")
