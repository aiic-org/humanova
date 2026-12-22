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
    "officer_note": "Refer the conflicting adult grant guidance to the Local Board.",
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


def test_princes_town_assessment_through_human_review(client, intake):
    assert 'href="/caseworker"' in client.get("/").text
    portal = client.get("/caseworker")
    assert portal.status_code == 200 and "/static/caseworker.js" in portal.text

    assert api(client.get("/api/review-mode")) == {"mode": "local"}
    evaluation = api(client.post("/api/evaluate", json=intake["profile"]))
    assert evaluation["review_mode"] == "local"
    report = evaluation["report"]
    decisions = {d["programme_code"]: d for d in report["decisions"]}
    assert decisions["DAGA"]["status"] == decisions["TATT"]["status"] == "ELIGIBLE"
    alerts = " ".join(decisions["DAGA"]["policy_contradiction_alerts"])
    assert "18+" in alerts and "40+" in alerts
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
    assert case["priority_level"] == "HIGH" and case["has_policy_contradiction"]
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
    assert {"msdfs-adult-disability-assistance", "msdfs-adult-form-discrepancy",
            "tatt-assistive-mobile-device"} <= sources.keys()
    for source in sources.values():
        record = next(item for item in corpus if item["id"] == source["id"])
        assert source["content"] == record["content"] and source["url"] == record["url"]

    approved = api(client.post(path + "/decision", json=APPROVAL))
    assert approved["review_status"] == "APPROVED_FOR_REFERRAL"
    assert len(approved["audit_log"]) == len(detail["audit_log"]) + 1
    assert approved["audit_log"][-1]["previous_status"] == "PENDING_REVIEW"
    filters = {"district": "Princes Town", "status": "APPROVED_FOR_REFERRAL", "has_contradiction": True}
    assert api(client.get("/api/cases", params=filters)) == [approved]
    for key, value in (("district", "Arima"), ("has_contradiction", False), ("status", "DEFERRED")):
        assert api(client.get("/api/cases", params={**filters, key: value})) == []

    override = {
        "action": "OVERRIDE_RULE_OUTCOME", "actor_role": "caseworker",
        "officer_note": "Require confirmation of the conflicting residence periods.",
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
    invalid = secrets.token_urlsafe(32)
    for headers in ({}, {"Authorization": f"Bearer {invalid}"}):
        for response in (
            client.get("/api/cases", headers=headers),
            client.get(path, headers=headers),
            client.post(path + "/decision", headers=headers, json=APPROVAL),
        ):
            api(response, 401)
            assert response.headers["www-authenticate"] == "Bearer"
            assert case["case_id"] not in response.text and invalid not in response.text
    api(client.delete("/api/cases", headers=caseworker), 403)
    assert api(client.get("/api/cases", headers=caseworker)) == [case]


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
    assert api(client.get("/api/cases")) == before
