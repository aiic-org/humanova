# SPDX-License-Identifier: Apache-2.0
"""Exercise local and staff review with fictional applicant data."""

from contextlib import closing
import json
from pathlib import Path
import secrets

from fastapi.testclient import TestClient
import pytest

from src.ui.app import app

ROOT = Path(__file__).resolve().parents[1]
STAFF_MODE = {"X-Review-Mode": "staff"}
APPROVAL = {
    "action": "APPROVE_FOR_REFERRAL",
    "actor_role": "caseworker",
    "officer_note": "Refer the adult grant application to the Local Board for assessment.",
}


@pytest.fixture(autouse=True)
def isolate_reviewer_keys(monkeypatch):
    monkeypatch.delenv("HUMANOVA_CASEWORKER_KEY", raising=False)
    monkeypatch.delenv("HUMANOVA_ADVOCATE_KEY", raising=False)


@pytest.fixture
def client():
    with TestClient(app, base_url="https://testserver") as browser:
        yield browser


@pytest.fixture
def staff(monkeypatch):
    caseworker = secrets.token_urlsafe(32)
    advocate = secrets.token_urlsafe(32)
    monkeypatch.setenv("HUMANOVA_CASEWORKER_KEY", caseworker)
    monkeypatch.setenv("HUMANOVA_ADVOCATE_KEY", advocate)
    with TestClient(app) as browser:
        yield browser, {"Authorization": f"Bearer {caseworker}"}, {"Authorization": f"Bearer {advocate}"}


@pytest.fixture
def intake():
    persona = json.loads((ROOT / "data/synthetic_personas.json").read_text(encoding="utf-8"))[0]
    assert persona["id"] == "SYNTH-TT-001"
    assert persona["district"] == "Princes Town" and persona["profile"]["age"] == 25
    return {key: persona[key] for key in ("profile", "district", "accommodations_requested")}


def api(response, status=200):
    assert response.status_code == status
    assert response.headers["cache-control"] == "no-store"
    if status == 204:
        assert not response.content
        return
    return response.json()


def test_public_navigation_and_direct_portal_access(client):
    nav = client.get("/").text.partition("<nav")[2].partition("</nav>")[0]
    assert 'href="#eligibility"' in nav
    assert 'href="#documents"' in nav
    assert "/caseworker" not in nav

    portal = client.get("/caseworker")
    assert portal.status_code == 200 and "/static/caseworker.js" in portal.text


def test_princes_town_assessment_through_human_review(client, intake):
    assert api(client.get("/api/review-mode")) == {"mode": "local"}
    evaluation = api(client.post("/api/evaluate", json=intake["profile"]))
    assert evaluation["review_mode"] == "local"
    report = evaluation["report"]
    decisions = {d["programme_code"]: d for d in report["decisions"]}
    assert decisions["DAGA"]["status"] == decisions["TATT"]["status"] == "ELIGIBLE"
    assert decisions["DAGA"]["policy_contradiction_alerts"] == []
    assert any("Option 1" in reason for reason in decisions["TATT"]["reasons"])

    image = ROOT / "examples/synthetic_docs/synthetic_medical_cert_valid.png"
    check = api(client.post(
        "/api/validate-document",
        files={"file": (image.name, image.read_bytes(), "image/png")},
        data={"document_type": "medical_certificate", "expected_applicant_name": "SAMPLE ALPHA"},
    ))
    assert check["is_acceptable"] and check["name_matches_applicant"]
    assert not client.cookies and len(api(client.get("/api/cases"))) == 10
    intake["ocr_checks"] = [check]
    case = api(client.post("/api/cases", json=intake, headers={"X-Review-Mode": "local"}), 201)
    assert case["priority_level"] == "MEDIUM" and not case["has_policy_contradiction"]
    assert case["review_status"] == "PENDING_REVIEW" and not case["is_synthetic"]
    assert case["case_id"].startswith("CASE-")
    assert case["applicant_label"] == "Applicant" and case["disability_type"] is None
    path = "/api/cases/" + case["case_id"]
    detail = api(client.get(path))
    assert detail["eligibility_report"] == report
    assert detail["review_triggers"] == report["review_triggers"]
    assert detail["accommodations_requested"] == ["Large print"]
    assert detail["ocr_checks"][0]["is_acceptable"]
    assert "profile" not in detail and "SAMPLE ALPHA" not in json.dumps(detail)
    assert image.name not in json.dumps(detail)
    sources = {source["id"]: source for source in detail["policy_citations"]}
    corpus = json.loads((ROOT / "data/policy_corpus.json").read_text(encoding="utf-8"))
    assert sources.keys() == {
        "msdfs-adult-disability-assistance", "msdfs-minor-disability-assistance",
        "msdfs-public-assistance", "tatt-assistive-mobile-device",
    }
    for source in sources.values():
        record = next(item for item in corpus if item["id"] == source["id"])
        assert source["content"] == record["content"] and source["url"] == record["url"]

    approved = api(client.post(path + "/decision", json=APPROVAL))
    assert approved["review_status"] == "APPROVED_FOR_REFERRAL"
    assert len(approved["audit_log"]) == len(detail["audit_log"]) + 1
    assert approved["audit_log"][-1]["previous_status"] == "PENDING_REVIEW"
    filters = {"district": "Princes Town", "status": "APPROVED_FOR_REFERRAL", "has_contradiction": False}
    assert api(client.get("/api/cases", params=filters)) == [approved]
    for key, value in (("district", "Arima"), ("has_contradiction", True), ("status", "DEFERRED")):
        assert api(client.get("/api/cases", params={**filters, key: value})) == []

    override = {
        "action": "OVERRIDE_RULE_OUTCOME", "actor_role": "caseworker",
        "officer_note": "Require confirmation of the applicant's residence in Trinidad and Tobago.",
        "override_programme_code": "DAGA", "override_status": "CONDITIONALLY_ELIGIBLE",
    }
    revised = api(client.post(path + "/decision", json=override))
    assert revised["review_status"] == "OVERRIDDEN_BY_OFFICER"
    assert revised["programme_overrides"] == {"DAGA": "CONDITIONALLY_ELIGIBLE"}
    assert revised["eligibility_report"] == report
    assert revised["audit_log"][:-1] == approved["audit_log"]
    assert revised["audit_log"][-1]["previous_status"] == approved["review_status"]
    assert override["officer_note"] in revised["audit_log"][-1]["notes"]
    assert api(client.get(path)) == revised


def test_queue_returns_only_triage_fields_in_the_same_order_as_full_cases(client, intake):
    intake["ocr_checks"] = [
        {"document_type": "national_id", "is_acceptable": True},
        {"document_type": "medical_certificate", "is_acceptable": False, "is_blurry": True},
        {"document_type": "bank_passbook", "is_acceptable": False, "missing_elements": ["holder name"]},
    ]
    created = api(client.post("/api/cases", json=intake), 201)
    path = "/api/cases/" + created["case_id"]
    saved = api(client.post(path + "/decision", json=APPROVAL))
    cases = api(client.get("/api/cases"))
    queue = api(client.get("/api/cases/queue"))
    assert [item["case_id"] for item in queue] == [item["case_id"] for item in cases]
    assert cases[0] == saved and saved["audit_log"][-1]["notes"] == APPROVAL["officer_note"]
    assert queue[0] == {
        "case_id": saved["case_id"], "is_synthetic": False, "applicant_label": "Applicant",
        "created_at_utc": saved["created_at_utc"], "district": intake["district"],
        "priority_level": "HIGH", "review_status": "APPROVED_FOR_REFERRAL",
        "has_policy_contradiction": False,
        "failed_documents": ["medical_certificate", "bank_passbook"],
        "rule_triggers": saved["eligibility_report"]["review_triggers"],
    }
    assert all(row.keys() == queue[0].keys() for row in queue)


def test_stale_first_decision_on_an_example_does_not_allocate_a_local_queue(client):
    path = "/api/cases/SYNTH-CASE-001"
    example = api(client.get(path))
    request = {**APPROVAL, "expected_event_id": "SYNTH-CASE-001-002"}
    api(client.post(path + "/decision", json=request), 409)
    assert not client.cookies and not app.state.cases._sessions
    assert api(client.get(path)) == example
    request["expected_event_id"] = example["audit_log"][-1]["event_id"]
    saved = api(client.post(path + "/decision", json=request))
    assert api(client.get(path)) == saved


def test_local_sessions_isolate_submissions_and_notes_and_can_be_cleared(client, intake):
    created = client.post("/api/cases", json=intake)
    case = api(created, 201)
    cookie = created.headers["set-cookie"].lower()
    assert all(flag in cookie for flag in ("httponly", "secure", "samesite=strict", "path=/api/cases"))
    token = client.cookies["humanova_review"]
    path = "/api/cases/" + case["case_id"]
    example = "/api/cases/SYNTH-CASE-001"
    # Different cookie jar, same running server. Only the client fixture owns the lifespan.
    with closing(TestClient(app, base_url="https://testserver")) as other:
        examples = api(other.get("/api/cases"))
        assert len(examples) == 10 and all(item["is_synthetic"] for item in examples)
        assert all(item["is_synthetic"] for item in api(other.get("/api/cases/queue")))
        assert not other.cookies
        api(other.get(path), 404)
        decision = api(other.post(example + "/decision", json=APPROVAL))
        assert other.cookies["humanova_review"] != token
        api(other.post(path + "/decision", json=APPROVAL), 404)
        assert api(client.get(path)) == case
        assert api(client.get(example))["review_status"] == "PENDING_REVIEW"
        assert api(other.get(example)) == decision

        api(client.delete("/api/cases"), 204)
        assert not client.cookies
        # A saved cookie must no longer grant access after server-side deletion.
        api(client.get(path, headers={"Cookie": f"humanova_review={token}"}), 404)
        assert api(client.get("/api/cases")) == examples
        assert api(other.get(example)) == decision


def test_local_updates_return_original_results_and_only_the_latest_applicant_message(client, intake):
    evaluation = api(client.post("/api/evaluate", json=intake["profile"]))
    case = api(client.post("/api/cases", json=intake, headers={"X-Applicant-Updates": "1"}), 201)
    assert "humanova_update" not in client.cookies
    path = "/api/cases/" + case["case_id"]
    update = path + "/update"
    pending = {
        "case_id": case["case_id"], "review_mode": "local", "review_status": "PENDING_REVIEW",
        "updated_at_utc": case["created_at_utc"], "applicant_message": None, "programme_overrides": {},
    }
    assert api(client.get(update)) == {**evaluation, **pending}
    assert api(client.get(update + "?summary=true")) == pending
    missing = api(client.get("/api/cases/SYNTH-CASE-001/update"), 404)
    assert api(client.delete(update), 404) == missing
    with closing(TestClient(app, base_url="https://testserver")) as other:
        assert api(other.get(update), 404) == missing
        assert api(other.get(update + "?summary=true"), 404) == missing
        assert not other.cookies

    message = "Bring your report to the Local Board."
    override = {
        "action": "OVERRIDE_RULE_OUTCOME", "actor_role": "caseworker",
        "officer_note": "Internal rationale.", "accommodation_notes": "Internal arrangements.",
        "applicant_message": message, "override_programme_code": "DAGA",
        "override_status": "CONDITIONALLY_ELIGIBLE",
    }
    saved = api(client.post(path + "/decision", json=override))
    latest = {
        **pending, "review_status": "OVERRIDDEN_BY_OFFICER",
        "updated_at_utc": saved["audit_log"][-1]["timestamp_utc"], "applicant_message": message,
        "programme_overrides": {"DAGA": "CONDITIONALLY_ELIGIBLE"},
    }
    assert api(client.get(update)) == {**evaluation, **latest}
    assert api(client.get(update + "?summary=true")) == latest
    assert message not in client.get("/api/cases/queue").text
    # A subsequent decision can supersede a message without removing it from history.
    approved = api(client.post(path + "/decision", json=APPROVAL))
    assert approved["audit_log"][-2]["applicant_message"] == message
    assert api(client.get(update)) == {
        **evaluation, **latest, "review_status": "APPROVED_FOR_REFERRAL", "applicant_message": None,
        "updated_at_utc": approved["audit_log"][-1]["timestamp_utc"],
    }
    token = client.cookies["humanova_review"]
    api(client.delete("/api/cases"), 204)
    assert api(client.get(update, headers={"Cookie": f"humanova_review={token}"}), 404) == missing


def test_staff_applicant_receipts_are_private_scoped_and_independently_revocable(staff, intake):
    reviewer, key, _ = staff
    headers = {**STAFF_MODE, "X-Applicant-Updates": "1"}
    with closing(TestClient(app, base_url="https://testserver")) as applicant:
        response = applicant.post("/api/cases", json=intake, headers=headers)
        case = api(response, 201)
        path = "/api/cases/" + case["case_id"]
        update = path + "/update"
        token = applicant.cookies["humanova_update"]
        cookie = response.headers["set-cookie"].lower()
        assert all(flag in cookie for flag in ("httponly", "secure", "samesite=strict", "path=" + update.lower()))
        assert "max-age" not in cookie and "expires=" not in cookie
        assert token not in response.text
        assert api(applicant.get(update))["review_mode"] == "staff"
        assert api(applicant.get(update + "?summary=true"))["review_status"] == "PENDING_REVIEW"
        forbidden = api(reviewer.get(update, headers=key), 404)
        assert forbidden == api(reviewer.get("/api/cases/CASE-UNKNOWN/update"), 404)
        assert forbidden == api(reviewer.delete(update), 404)
        for url in (path, "/api/cases", "/api/cases/queue"):
            denied = applicant.get(url)
            assert "cookie" not in denied.request.headers
            api(denied, 401)
        api(applicant.post(path + "/decision", json=APPROVAL), 401)

        second = api(applicant.post("/api/cases", json=intake, headers=headers), 201)
        other = "/api/cases/" + second["case_id"] + "/update"
        replay = {"Cookie": f"humanova_update={token}"}
        assert api(reviewer.get(other, headers=replay), 404) == forbidden
        assert api(reviewer.delete(other, headers=replay), 404) == forbidden
        message = "Please bring a clearer copy of the medical certificate."
        decision = {**APPROVAL, "action": "REQUEST_MORE_INFO", "applicant_message": message}
        saved = api(reviewer.post(path + "/decision", headers=key, json=decision))
        assert token not in json.dumps(saved)
        assert api(applicant.get(update + "?summary=true")) == {
            "case_id": case["case_id"], "review_mode": "staff", "review_status": "NEEDS_INFO",
            "updated_at_utc": saved["audit_log"][-1]["timestamp_utc"],
            "applicant_message": message, "programme_overrides": {},
        }
        assert APPROVAL["officer_note"] not in applicant.get(update).text
        api(applicant.delete(update), 204)
        assert api(applicant.get(update), 404) == api(reviewer.get(update, headers=replay), 404) == forbidden
        assert api(reviewer.get(path, headers=key)) == saved
        assert api(applicant.get(other))["case_id"] == second["case_id"]
        api(applicant.delete(other), 204)
        assert not applicant.cookies


def test_staff_update_access_expires_on_server_restart(monkeypatch, intake):
    monkeypatch.setenv("HUMANOVA_CASEWORKER_KEY", secrets.token_urlsafe(32))
    with TestClient(app) as applicant:
        headers = {**STAFF_MODE, "X-Applicant-Updates": "1"}
        case = api(applicant.post("/api/cases", headers=headers, json=intake), 201)
        update = f"/api/cases/{case['case_id']}/update"
        token = applicant.cookies["humanova_update"]
        api(applicant.get(update))
    with TestClient(app) as restarted:
        replay = {"Cookie": f"humanova_update={token}"}
        assert api(restarted.get(update, headers=replay), 404) == api(restarted.get(update), 404)


def test_applicants_can_submit_without_a_staff_key_but_cannot_review(staff, intake):
    client, caseworker, _ = staff
    assert api(client.get("/api/review-mode")) == {"mode": "staff"}
    assert api(client.post("/api/evaluate", json=intake["profile"]))["review_mode"] == "staff"
    assert api(client.get("/api/cases", headers=caseworker)) == []
    intake.update(is_synthetic=True, applicant_label="PRIVATE_INPUT")
    created = client.post("/api/cases", json=intake, headers=STAFF_MODE)
    case = api(created, 201)
    assert not client.cookies and not case["is_synthetic"]
    assert "PRIVATE_INPUT" not in created.text and case["disability_type"] is None
    path = "/api/cases/" + case["case_id"]
    api(client.get(path + "/update"), 404)
    invalid = secrets.token_urlsafe(32)
    for headers in ({}, {"Authorization": f"Bearer {invalid}"}):
        for response in (
            client.get("/api/cases", headers=headers),
            client.get("/api/cases/queue", headers=headers),
            client.get(path, headers=headers),
            client.post(path + "/decision", headers=headers, json=APPROVAL),
        ):
            api(response, 401)
            assert response.headers["www-authenticate"] == "Bearer"
            assert case["case_id"] not in response.text and invalid not in response.text
    api(client.delete("/api/cases", headers=caseworker), 403)
    assert api(client.get("/api/cases", headers=caseworker)) == [case]
    queue = client.get("/api/cases/queue", headers=caseworker)
    assert [row["case_id"] for row in api(queue)] == [case["case_id"]]
    assert queue.headers["x-reviewer-role"] == "caseworker"


def test_staff_must_reload_before_overriding_a_more_recent_decision(staff, intake):
    client, caseworker, advocate = staff
    case = api(client.post("/api/cases", json=intake, headers=STAFF_MODE), 201)
    path = "/api/cases/" + case["case_id"]
    event_id = case["audit_log"][-1]["event_id"]
    approved = api(client.post(path + "/decision", headers=caseworker,
                               json={**APPROVAL, "expected_event_id": event_id}))
    override = {
        "action": "OVERRIDE_RULE_OUTCOME", "actor_role": "ngo_advocate",
        "officer_note": "Verify the medical report.", "override_programme_code": "DAGA",
        "override_status": "CONDITIONALLY_ELIGIBLE", "expected_event_id": event_id,
    }
    conflict = api(client.post(path + "/decision", headers=advocate, json=override), 409)
    assert override["officer_note"] not in json.dumps(conflict)
    latest = api(client.get(path, headers=advocate))
    assert latest == approved
    override["expected_event_id"] = latest["audit_log"][-1]["event_id"]
    revised = api(client.post(path + "/decision", headers=advocate, json=override))
    assert revised["programme_overrides"] == {"DAGA": "CONDITIONALLY_ELIGIBLE"}
    assert revised["audit_log"][:-1] == approved["audit_log"]


def test_staff_keys_bind_decisions_to_their_assigned_roles(staff, intake):
    client, caseworker, advocate = staff
    case = api(client.post("/api/cases", json=intake, headers=STAFF_MODE), 201)
    path = "/api/cases/" + case["case_id"]
    request = {**APPROVAL, "actor_role": "ngo_advocate", "action": "REQUEST_MORE_INFO"}
    for headers, decision in ((advocate, APPROVAL), (caseworker, request)):
        api(client.post(path + "/decision", headers=headers, json=decision), 403)
    assert api(client.get(path, headers=caseworker)) == case
    for headers, decision in ((advocate, request), (caseworker, APPROVAL)):
        response = client.post(path + "/decision", headers=headers, json=decision)
        revised = api(response)
        assert response.headers["x-reviewer-role"] == decision["actor_role"]
        assert revised["audit_log"][-1]["actor_role"] == decision["actor_role"]
        assert revised["audit_log"][-1]["action"] == decision["action"]
        assert api(client.get(path, headers=advocate)) == revised
    assert len(revised["audit_log"]) == 3


def test_staff_rejects_unannounced_or_stale_review_mode(staff, intake):
    client, caseworker, _ = staff
    for headers in ({}, {"X-Review-Mode": "local"}):
        api(client.post("/api/cases", headers=headers, json=intake), 409)
    assert api(client.get("/api/cases", headers=caseworker)) == []


def test_local_rejects_stale_staff_review_mode(client, intake):
    api(client.post("/api/cases", headers=STAFF_MODE, json=intake), 409)
    assert not client.cookies


@pytest.mark.parametrize("variable, role", [
    ("HUMANOVA_CASEWORKER_KEY", "caseworker"),
    ("HUMANOVA_ADVOCATE_KEY", "ngo_advocate"),
])
def test_either_reviewer_key_enables_staff_mode(monkeypatch, variable, role):
    key = secrets.token_urlsafe(32)
    monkeypatch.setenv(variable, key)
    with TestClient(app) as client:
        assert api(client.get("/api/review-mode")) == {"mode": "staff"}
        api(client.get("/api/cases"), 401)
        queue = client.get("/api/cases", headers={"Authorization": f"Bearer {key}"})
        assert api(queue) == []
        assert queue.headers["x-reviewer-role"] == role
        assert key not in str(queue.headers)


@pytest.mark.parametrize("invalid", ["empty", "short", "space", "non_ascii", "duplicate"])
def test_invalid_reviewer_configuration_prevents_startup(monkeypatch, invalid):
    key = secrets.token_urlsafe(32)
    bad_key = {"empty": "", "short": key[:31], "space": key + " ",
               "non_ascii": key + "é", "duplicate": key}[invalid]
    if invalid == "duplicate":
        monkeypatch.setenv("HUMANOVA_CASEWORKER_KEY", key)
    monkeypatch.setenv("HUMANOVA_ADVOCATE_KEY", bad_key)
    with pytest.raises(ValueError) as error:
        with TestClient(app):
            pytest.fail("Invalid staff keys should stop startup")
    assert key[:31] not in str(error.value)


def test_missing_case_reads_and_decisions_return_uncached_404(client):
    path = "/api/cases/SYNTH-CASE-999"
    api(client.get(path), 404)
    api(client.post(path + "/decision", json=APPROVAL), 404)


def test_invalid_submissions_are_redacted_and_leave_queue_unchanged(client, intake):
    before = api(client.get("/api/cases"))
    assert len(before) == 10
    bad_case = {**intake, "is_synthetic": False, "district": "PRIVATE_INPUT"}
    error = api(client.post("/api/cases", json=bad_case), 422)
    assert "PRIVATE_INPUT" not in json.dumps(error)
    path = "/api/cases/" + before[0]["case_id"] + "/decision"
    for note in ("abcd", "    x   ", "private@example.invalid"):
        error = api(client.post(path, json={**APPROVAL, "officer_note": note}), 422)
        assert note not in json.dumps(error)
    message = "private@example.invalid"
    error = api(client.post(path, json={**APPROVAL, "applicant_message": message}), 422)
    assert message not in json.dumps(error)
    assert api(client.get("/api/cases")) == before
