# SPDX-License-Identifier: Apache-2.0
"""Opt-in checks against the published pages from prepare_public_documents.py."""

from io import BytesIO
from pathlib import Path
import re

from fastapi.testclient import TestClient
from PIL import Image
import pytest

from src.ocr import validator
from src.ui.app import app


IMAGES = Path(__file__).resolve().parents[1] / "tmp" / "public-documents"
BIRTH = "birth_certificate"
MEDICAL = "medical_certificate"
ID = "national_id"
BANK = "bank_passbook"
REPORT = "completed medical report or certificate"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as browser:
        yield browser


@pytest.mark.parametrize("image,kind,name,match,missing", [
    ("birth-uwi", BIRTH, "Fruit", True, []),
    ("birth-uwi", BIRTH, "John Cake", False, []),  # Father, not the child.
    ("birth-certified", BIRTH, None, None, []),
    ("birth-certified-200dpi", BIRTH, "Fruit", True, []),
    ("birth-redacted", BIRTH, None, None, []),
    ("birth-request", BIRTH, None, None, ["issued birth certificate"]),
    ("grant-application", BIRTH, None, None, ["issued birth certificate"]),
    ("grant-application", MEDICAL, None, None, [REPORT]),
    ("medical-minor-1", MEDICAL, None, None, ["medical practitioner, GMO or paediatrician"]),
    ("medical-minor-2", MEDICAL, None, None, [REPORT]),
    ("medical-public", MEDICAL, None, None, [REPORT]),
    ("medical-blank", MEDICAL, None, None, [REPORT]),
    ("medical-completed", MEDICAL, None, None, []),
    ("id-front", ID, "Carol Collymore", True, ["registration number"]),
    ("id-back", ID, "Carol Collymore", True, []),
    ("id-back", ID, "Fruit", False, []),
    ("direct-deposit", BANK, None, None, ["passbook account page"]),
    ("passbook", BANK, None, None, []),
])
def test_published_page(client, image, kind, name, match, missing):
    path = IMAGES / f"{image}.png"
    assert path.is_file(), "Run python examples/prepare_public_documents.py first."
    _check_upload(client, (path.name, path.read_bytes(), "image/png"), kind, name, match, missing)


def test_compact_id_photo(client):
    path = IMAGES / "id-back.png"
    assert path.is_file(), "Run python examples/prepare_public_documents.py first."
    with Image.open(path) as card, BytesIO() as stream:
        with card.resize((695, 440), Image.Resampling.LANCZOS) as photo:
            photo.save(stream, "JPEG", quality=90)
        upload = ("compact-id.jpg", stream.getvalue(), "image/jpeg")
    _check_upload(client, upload, ID, "Carol Collymore", True, [])


@pytest.mark.parametrize("registration_visible,missing", [
    (True, []),
    (False, ["registration number"]),
])
def test_id_back_without_small_headings(client, monkeypatch, registration_visible, missing):
    path = IMAGES / "id-back.png"
    assert path.is_file(), "Run python examples/prepare_public_documents.py first."
    reader = validator._reader()
    headings = {"dateofissue", "expirydate", "dateofbirth", "registrationno",
                "citizenshipstatus", "placeofbirth"}

    def read(pixels):
        lines, elapsed = reader(pixels)
        # Preserve the specimen's real OCR values and positions. Its second
        # 11-digit value is the insurance number and stays visible in both cases.
        registration, _insurance = [line for line in lines if re.fullmatch(r"\d{11}", line[1])]
        visible = [line for line in lines
                   if validator._normalise(line[1]).replace(" ", "") not in headings
                   and (registration_visible or line is not registration)]
        return visible, elapsed

    monkeypatch.setattr(validator, "_reader", lambda: read)
    upload = (path.name, path.read_bytes(), "image/png")
    result = _check_upload(client, upload, ID, "Carol Collymore", True, missing)
    assert "expiry date and citizenship status" not in result["detected_keywords"]


@pytest.mark.parametrize("side,rotation,missing", [
    ("back", Image.Transpose.ROTATE_270, []),
    ("back", Image.Transpose.ROTATE_90, []),
    ("back", Image.Transpose.ROTATE_180, []),
    ("front", Image.Transpose.ROTATE_270, ["registration number"]),
    ("front", Image.Transpose.ROTATE_90, ["registration number"]),
])
def test_rotated_id_photo(client, side, rotation, missing):
    # Simulate a phone photo with visible margins and no EXIF rotation.
    path = IMAGES / f"id-{side}.png"
    assert path.is_file(), "Run python examples/prepare_public_documents.py first."
    with Image.open(path) as card, Image.new("RGB", (1536, 864), "#e0dcb6") as frame:
        frame.paste(card, ((frame.width - card.width) // 2, (frame.height - card.height) // 2))
        with frame.transpose(rotation) as photo, BytesIO() as stream:
            photo.save(stream, "JPEG", quality=90)
            upload = ("sideways.jpg", stream.getvalue(), "image/jpeg")
    _check_upload(client, upload, ID, "Carol Collymore", True, missing)


def _check_upload(client, upload, kind, name, match, missing):
    fields = {"document_type": kind}
    if name:
        fields["expected_applicant_name"] = name
    response = client.post(
        "/api/validate-document", data=fields,
        files={"file": upload},
    )
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    result = response.json()
    assert result["document_type"] == kind
    assert result["resolution_ok"] and not result["is_blurry"]
    assert result["missing_elements"] == missing
    assert result["name_matches_applicant"] is match
    assert result["is_acceptable"] is (not missing and match is not False)
    assert set(result["detected_keywords"] + missing) <= set(validator.document_field_labels(kind))
    assert upload[0] not in response.text
    if name:
        assert name.casefold() not in response.text.casefold()
    return result
