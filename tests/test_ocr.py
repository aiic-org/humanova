# SPDX-License-Identifier: Apache-2.0
"""Synthetic in-memory document checks, including the bundled CPU recognizer."""

from io import BytesIO
import os
from pathlib import Path
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont
import pytest

from src.ocr import validator
from src.ocr.validator import validate_document_bytes


MEDICAL = (
    "MEDICAL CERTIFICATE",
    "GOVERNMENT MEDICAL OFFICER",
    "Name: Alex Taylor",
    "Permanent disability",
    "Signature: Doctor Example",
)


def synthetic_image(lines=MEDICAL, *, blurred=False, size=(1100, 760), fmt="PNG"):
    image = Image.new("L", size, "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=52)
    for i, line in enumerate(lines):
        draw.text((50, 50 + 110 * i), line, fill=0, font=font)
    draw.text((50, size[1] - 160), "SYNTHETIC SAMPLE", fill=100, font=font)
    if blurred:
        image = image.filter(ImageFilter.GaussianBlur(radius=16))
    with BytesIO() as stream:
        image.save(stream, format=fmt)
        return stream.getvalue()


@pytest.fixture(scope="module", autouse=True)
def no_document_artifacts():
    """Include ignored directories and detect overwrites of existing images too."""
    repo = Path(__file__).resolve().parents[1]

    def snapshot():
        artifacts = {}
        for root, _, files in os.walk(repo):
            for name in files:
                if name.startswith("tmp") or name.lower().endswith(
                    (".jpg", ".jpeg", ".png", ".webp", ".tmp", ".temp")
                ):
                    path = Path(root, name)
                    if path.is_file():
                        artifacts[path] = path.stat().st_mtime_ns
        return artifacts

    before = snapshot()
    yield
    assert snapshot() == before


@pytest.fixture(autouse=True)
def no_temporary_files(monkeypatch):
    # Also catch a temporary file that would have been removed before teardown.
    def reject(*args, **kwargs):
        pytest.fail("Document processing attempted to create a temporary file.")

    for factory in ("mkstemp", "NamedTemporaryFile", "TemporaryFile", "SpooledTemporaryFile"):
        monkeypatch.setattr(tempfile, factory, reject)


def test_real_medical_ocr_matches_name_and_releases_bytes(caplog, capfd):
    data = bytearray(synthetic_image())
    result = validate_document_bytes(data, "medical_certificate", "aLÉx TAYLOR")
    assert result.is_acceptable and result.resolution_ok
    assert not result.is_blurry and result.blur_score >= 85
    assert result.name_matches_applicant is True
    assert not result.missing_elements
    assert not any(data)
    out, err = capfd.readouterr()
    public = (result.model_dump_json() + caplog.text + out + err).casefold()
    assert "alex" not in public and "taylor" not in public


def test_blurred_certificate_needs_clearer_photo_before_field_checks():
    result = validate_document_bytes(synthetic_image(blurred=True), "medical_certificate")
    assert result.is_blurry and result.blur_score < 85
    assert not result.is_acceptable
    assert any("focus" in hint.lower() for hint in result.actionable_feedback)


def test_crisp_incomplete_certificate_identifies_specific_omissions():
    sample = synthetic_image(("DOCUMENT REVIEW", "Name: Alex Taylor", "Permanent disability"))
    result = validate_document_bytes(sample, "medical_certificate")
    assert not result.is_blurry and result.resolution_ok
    assert not result.is_acceptable
    assert any("practitioner" in field for field in result.missing_elements)
    assert any("signature" in field for field in result.missing_elements)


@pytest.mark.parametrize("kind, lines, fmt", [
    ("birth_certificate", ["BIRTH CERTIFICATE", "Register of Births", "Name: Alex Taylor",
                           "Date of birth: 2 June 1996"], "PNG"),
    ("national_id", ["TRINIDAD AND TOBAGO", "IDENTIFICATION CARD",
                     "Registration No: 12345678901", "Name: Alex Taylor"], "JPEG"),
    ("bank_passbook", ["CREDIT UNION", "Account holder name", "Alex Taylor"], "WEBP"),
])
def test_other_document_types_return_only_field_labels(kind, lines, fmt):
    result = validate_document_bytes(synthetic_image(lines, fmt=fmt), kind, "alex taylor")
    assert result.is_acceptable and result.name_matches_applicant is True
    assert all(value not in result.model_dump_json().lower() for value in ("alex", "taylor", "12345678901"))


def test_partial_name_match_is_not_enough():
    result = validate_document_bytes(synthetic_image(), "medical_certificate", "Alex Sampleton")
    assert not result.is_acceptable and result.name_matches_applicant is False
    assert not result.missing_elements
    assert "Sampleton" not in result.model_dump_json()


def test_dates_on_an_id_are_not_a_registration_number(monkeypatch):
    def read(pixels):
        return [[None, "Trinidad and Tobago ID 02/06/2022 02/06/2032", 1.0]], None

    monkeypatch.setattr(validator, "_reader", lambda: read)
    result = validate_document_bytes(synthetic_image(size=(500, 500)), "national_id")
    assert result.resolution_ok
    assert result.name_matches_applicant is None
    assert result.missing_elements == ["registration number"]
    assert not result.is_acceptable


@pytest.mark.parametrize("size", [(499, 700), (800, 499)])
def test_either_short_dimension_fails(size):
    result = validate_document_bytes(synthetic_image(size=size), "medical_certificate")
    assert not result.resolution_ok and not result.is_acceptable


@pytest.mark.parametrize("payload, kind", [
    (b"", "medical_certificate"),
    (b"Alex Taylor is not an image", "medical_certificate"),
    (b"\x89PNG\r\n\x1a\ntruncated", "medical_certificate"),
    (b"invalid", "Alex Taylor"),
])
def test_invalid_input_does_not_echo_user_data_or_keep_bytes(payload, kind):
    data = bytearray(payload)
    with pytest.raises(ValueError) as error:
        validate_document_bytes(data, kind)
    assert "Alex" not in str(error.value)
    assert not any(data)


def test_failure_wipes_image_and_encoded_data_without_disclosing_reader_error(monkeypatch):
    observed = []

    def fail(pixels):
        observed.append(pixels)
        raise RuntimeError("Synthetic OCR failure on Alex Taylor")

    monkeypatch.setattr(validator, "_reader", lambda: fail)
    data = bytearray(synthetic_image())
    with pytest.raises(RuntimeError) as error:
        validate_document_bytes(data, "medical_certificate", "Alex Taylor")
    assert not any(data)
    assert observed and not observed[0].any()
    assert "Alex" not in str(error.value)
