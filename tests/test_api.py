# SPDX-License-Identifier: Apache-2.0
"""Exercise the public browser contract, including uploads larger than 1 MiB."""

from datetime import datetime, timezone
from io import BytesIO

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
import pytest
from starlette import formparsers

from src.engine import rules
from src.ui import app as web


@pytest.fixture
def client(monkeypatch, tmp_path):
    # The API must still cite the local corpus without downloaded model weights.
    monkeypatch.setenv("HF_HOME", str(tmp_path / "absent-model-cache"))
    monkeypatch.delenv("HF_HUB_CACHE", raising=False)
    monkeypatch.delenv("HUGGINGFACE_HUB_CACHE", raising=False)
    with TestClient(web.app) as test_client:
        yield test_client


@pytest.fixture
def profile():
    return {
        "age": 25,
        "is_tt_citizen_or_resident": True,
        "years_residing_in_tt": 4,
        "months_abroad_last_3_years": 0,
        "medical_absence_exception": False,
        "annual_income_ttd": 6000,
        "household_size": 1,
        "household_income_inadequate": False,
        "disability_type": "visual",
        "is_permanent_and_severe": True,
        "has_gmo_or_paediatric_certification": True,
        "existing_grants": [],
        "years_since_last_tatt_device": None,
        "is_caregiver_for_disabled_child": False,
    }


def test_navigator_and_root_scoped_worker(client):
    page = client.get("/")
    assert page.status_code == 200
    assert page.headers["content-type"].startswith("text/html")
    assert 'id="eligibility-form"' in page.text and 'id="document-form"' in page.text
    assert client.get("/static/index.html").content == page.content
    worker = client.get("/sw.js")
    assert worker.status_code == 200
    assert "javascript" in worker.headers["content-type"]
    assert worker.headers["cache-control"] == "no-cache"
    assert client.get("/static/manifest.json").json()["start_url"] == "/"
    for asset in ("app.js", "styles.css", "voice.js", "icon.svg", "coast.svg"):
        assert client.get(f"/static/{asset}").status_code == 200


def test_evaluation_cites_current_adult_grant_and_tatt_guidance(client, profile):
    response = client.post("/api/evaluate", json=profile)
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    payload = response.json()
    report = payload["report"]
    decisions = {item["programme_code"]: item for item in report["decisions"]}
    assert report["requires_caseworker_review"] is True
    assert decisions["DAGA"]["status"] == decisions["TATT"]["status"] == "ELIGIBLE"
    assert decisions["DAGA"]["policy_contradiction_alerts"] == []
    citations = payload["citations"]
    assert [source["id"] for source in citations["DAGA"]] == ["msdfs-adult-disability-assistance"]
    adult_guidance = citations["DAGA"][0]["content"]
    assert "18 or older" in adult_guidance and "3 years" in adult_guidance
    assert citations["TATT"][0]["id"] == "tatt-assistive-mobile-device"
    assert citations["TATT"][0]["url"].startswith("https://tatt.org.tt/")
    assert not citations["PAG"] and not citations["DAGM"]


@pytest.mark.parametrize("age,code,old,new", [(25, "DAGA", 2000, 2250), (12, "DAGM", 1500, 1750)])
def test_local_midnight_switches_grant_rates_in_intake_and_review(
    client, profile, monkeypatch, age, code, old, new
):
    class Clock(datetime):
        @classmethod
        def now(cls, tz=None):
            assert tz is not None  # Server-local time may differ from T&T.
            return instant.astimezone(tz)

    monkeypatch.setattr(rules, "datetime", Clock)
    profile["age"] = age
    guidance = client.get("/").text
    for instant, amount in [
        (datetime(2027, 1, 1, 3, 59, 59, tzinfo=timezone.utc), old),
        (datetime(2027, 1, 1, 4, tzinfo=timezone.utc), new),
    ]:
        result = client.post("/api/evaluate", json=profile).json()
        source = result["citations"][code][0]
        assert f"TT${amount:,}" in guidance and f"TT${amount:,}" in source["content"]
        assert "1 January 2027" in source["content"]
        for page in (7, 46):
            assert any(url.endswith(f"#page={page}") and "printery.gov.tt" in url
                       for url in source["supporting_urls"])
        case = client.post("/api/cases", json={"profile": profile})
        assert case.status_code == 201
        assert case.json()["eligibility_report"] == result["report"]
        if amount == old:
            original = case.json()
        decision = next(d for d in result["report"]["decisions"] if d["programme_code"] == code)
        assert decision["monthly_or_one_time_benefit_ttd"] == amount
    assert client.get("/api/cases/" + original["case_id"]).json() == original


def test_conditional_programmes_have_sources_without_irrelevant_adult_citation(client, profile):
    profile.update(age=10, household_income_inadequate=True,
                   has_gmo_or_paediatric_certification=False)
    response = client.post("/api/evaluate", json=profile)
    assert response.status_code == 200
    sources = response.json()["citations"]
    assert sources["DAGM"][0]["id"] == "msdfs-minor-disability-assistance"
    assert sources["PAG"][0]["id"] == "msdfs-public-assistance"
    assert not sources["DAGA"] and not sources["TATT"]


def test_invalid_profile_does_not_echo_private_answers(client, profile):
    profile["age"] = "Sensitive response"
    response = client.post("/api/evaluate", json=profile)
    assert response.status_code == 422
    assert response.headers["cache-control"] == "no-store"
    assert "Sensitive response" not in response.text


def _passbook_png():
    with Image.new("RGB", (1100, 760), "white") as image, BytesIO() as output:
        draw = ImageDraw.Draw(image)
        font = ImageFont.load_default(size=52)
        lines = ["CREDIT UNION", "Account holder name", "Alex Taylor", "SYNTHETIC SAMPLE"]
        for row, text in enumerate(lines):
            draw.text((50, 50 + 110 * row), text, fill="black" if row < 3 else "gray", font=font)
        image.save(output, format="PNG", compress_level=0)
        return output.getvalue()


def test_real_large_upload_runs_ocr_without_spooling_or_disclosing_names(
    client, monkeypatch, caplog
):
    def refuse_spooling(*args, **kwargs):
        pytest.fail("The document route must never create a spooled temporary file")

    monkeypatch.setattr(formparsers, "SpooledTemporaryFile", refuse_spooling)
    image = _passbook_png()
    assert len(image) > 1024 * 1024
    response = client.post(
        "/api/validate-document",
        files={"file": ("private-filename.png", image, "image/png")},
        data={"document_type": "bank_passbook", "expected_applicant_name": "alex TAYLOR"},
    )
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["document_type"] == "bank_passbook"
    assert response.json()["is_acceptable"] is True
    assert response.json()["name_matches_applicant"] is True
    for private in ("alex", "taylor", "private-filename"):
        assert private not in (response.text + caplog.text).lower()


@pytest.mark.parametrize("doc_type", ["medical_certificate", "invalid-document"])
def test_invalid_image_or_document_type_is_redacted(client, doc_type):
    response = client.post(
        "/api/validate-document",
        files={"file": ("private.jpg", b"Secret bytes", "image/jpeg")},
        data={"document_type": doc_type, "expected_applicant_name": "Private Name"},
    )
    assert response.status_code == 422
    assert response.headers["cache-control"] == "no-store"
    assert "Private Name" not in response.text and "Secret bytes" not in response.text
    assert "invalid-document" not in response.text


def test_failure_wipes_the_buffer_and_hides_internal_errors(client, monkeypatch, caplog):
    received = []

    def unavailable(data, document_type, name):
        assert data == b"synthetic bytes"
        received.append(data)
        raise RuntimeError(f"Reader details for {name}")

    monkeypatch.setattr(web, "validate_document_bytes", unavailable)
    response = client.post(
        "/api/validate-document",
        files={"file": ("sample.png", b"synthetic bytes", "image/png")},
        data={"document_type": "birth_certificate", "expected_applicant_name": "Private Name"},
    )
    assert response.status_code == 503
    assert received and not any(received[0])
    assert "Private Name" not in response.text + caplog.text


def test_chunked_upload_uses_actual_byte_count_without_content_length(client, monkeypatch):
    monkeypatch.setattr(web, "MAX_UPLOAD_BYTES", 4096)
    body = iter([
        b'--sample\r\nContent-Disposition: form-data; name="file"; filename="test.jpg"\r\n\r\n',
        b"x" * 3000,
        b"y" * 3000,
        b"\r\n--sample--\r\n",
    ])
    response = client.post(
        "/api/validate-document", content=body,
        headers={"Content-Type": "multipart/form-data; boundary=sample"},
    )
    assert "content-length" not in response.request.headers
    assert response.status_code == 413
    assert response.headers["cache-control"] == "no-store"


def test_duplicate_files_are_rejected_before_screening(client):
    response = client.post(
        "/api/validate-document",
        files=[("file", ("first.png", b"one")), ("file", ("second.png", b"two"))],
        data={"document_type": "national_id"},
    )
    assert response.status_code == 400


def test_unfinished_multipart_body_never_reaches_the_reader(client):
    response = client.post(
        "/api/validate-document",
        headers={"Content-Type": "multipart/form-data; boundary=sample"},
        content=b'--sample\r\nContent-Disposition: form-data; name="file"; filename="test.jpg"\r\n\r\nx',
    )
    assert response.status_code == 400
