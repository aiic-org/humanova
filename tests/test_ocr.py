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


def test_reverse_of_id_requires_the_registration_number_not_the_insurance_number():
    labels = "expiry date citizenship status trinidad tobago registration no"
    other = "national insurance no 12345678901"
    for value, expected in [("", ["registration number"]), ("12345678901", [])]:
        _, missing, _ = validator._check_rows([labels, value, other], "national_id", [])
        assert missing == expected


def test_id_name_with_joined_multiword_surname_and_given_names_first():
    rows = ["delacruz alex jo"]
    for entered in ("Alex Jo De La Cruz", "De La Cruz Alex Jo"):
        assert validator._name_found(rows[0], "national_id", validator._normalise(entered).split())
    assert not validator._name_found(rows[0], "national_id", ["alex", "jo", "de", "la", "cru"])
    assert not validator._name_found(rows[0], "national_id", ["jo", "alex", "de", "la", "cruz"])


@pytest.mark.parametrize("change,expected", [
    ({}, True),
    ({"expiry": ("2032 02 31", 400, 70)}, None),  # Invalid date.
    ({"expiry": ("2020 07 21", 400, 70)}, None),  # Earlier than issue.
    ({"expiry": ("2032 07 21", 100, 220)}, None),  # Single-column list.
    ({"country": ("trinidad tobago", 100, 320)}, None),
    ({"number": ("12345678901", 410, 120)}, False),  # Unrelated number.
    ({"number": ("19980602567", 410, 320)}, False),  # Insurance row.
    ({"number": ("19980602567", 105, 120)}, False),  # Wrong column.
    ({"number": ("19980602", 410, 120)}, False),  # Date alone.
])
def test_id_layout_when_ocr_misses_the_headings(change, expected):
    # Use OCR boxes only, with the order shuffled and the card turned sideways.
    fields = {
        "country": ("trinidad tobago", 160, 170),
        "number": ("19980602567", 410, 120),
        "birth": ("1998 06 02", 100, 120),
        "expiry": ("2032 07 21", 400, 70),
        "issue": ("2022 07 21", 100, 70),
    }
    fields.update(change)
    lines = []
    for text, x, y in fields.values():
        box = [[500 - y - dy, x + dx] for dx, dy in ((-80, -12), (80, -12), (80, 12), (-80, 12))]
        lines.append([box, text, 1.0])
    rows = [line[1] for line in lines]
    layout = validator._id_layout_registration(lines, rows)
    assert layout is expected
    detected, missing, _ = validator._check_rows(rows, "national_id", [], layout_registration=layout)
    assert (not missing) is (expected is True)
    assert "expiry date and citizenship status" not in detected
    if expected is False:
        assert missing == ["registration number"]


@pytest.mark.parametrize("entered,expected", [
    ("Taylor, Alex Jo Lee", True),
    ("Alex Jo Lee Taylor", True),
    ("Taylor Alex Jo Le", False),
    ("Alex Jon Lee Taylor", False),
    ("Taylor Alex Lee", False),
    ("Taylor Jo Alex Lee", False),
    ("Tay Alex Jo Lee", False),
])
def test_id_matches_merged_given_names_only_at_whole_word_boundaries(entered, expected):
    rows = ["taylor alexjolee", "trinidad tobago", "national identification card", "12345678901"]
    _, missing, matches = validator._check_rows(rows, "national_id", validator._normalise(entered).split())
    assert not missing and matches is expected


@pytest.mark.parametrize("size,expected", [
    ((696, 463), True), ((463, 696), True), ((500, 400), True), ((400, 500), True),
    ((750, 399), False), ((399, 750), False), ((499, 499), False),
])
def test_id_resolution_in_either_orientation(monkeypatch, size, expected):
    def read(pixels):
        assert expected, "A too-small photo should skip OCR"
        return [[None, "Trinidad & Tobago ID Registration No. 12345678901", 1.0]], None

    monkeypatch.setattr(validator, "_reader", lambda: read)
    result = validate_document_bytes(synthetic_image(size=size), "national_id")
    assert result.resolution_ok is expected
    assert result.is_acceptable is expected
    if not expected:
        assert "500 by 400" in result.actionable_feedback[0]
        assert not result.detected_keywords and not result.missing_elements


def test_compact_id_still_needs_a_clear_photo(monkeypatch):
    monkeypatch.setattr(validator, "_reader", lambda: pytest.fail("Blurry photo should skip OCR"))
    result = validate_document_bytes(synthetic_image(size=(696, 463), blurred=True), "national_id")
    assert result.resolution_ok and result.is_blurry and not result.is_acceptable
    assert not result.missing_elements


def test_recognized_back_with_unreadable_number_does_not_ask_to_flip_card(monkeypatch):
    def read(pixels):
        rows = ["Expiry date", "Registration No.", "Citizenship status",
                "Trinidad & Tobago", "National Insurance No.", "12345678901"]
        return [[None, row, 1.0] for row in rows], None

    monkeypatch.setattr(validator, "_reader", lambda: read)
    result = validate_document_bytes(synthetic_image(), "national_id")
    assert result.missing_elements == ["registration number"]
    assert not result.is_acceptable
    assert "found the back" in result.actionable_feedback[0]
    assert "use the back" not in result.actionable_feedback[0]


@pytest.mark.parametrize("entry,complete", [
    ("Date of Birth 02/06/2002", False),
    ("Signature of Medical Officer", False),
    ("Medical Officer Signature", False),
    ("Date 2 June 2026", True),
    ("Medical Board Number 12345", True),
])
def test_medical_prompts_need_a_readable_entry(entry, complete):
    rows = ["chiefmedicalofficer", "disabilitycertificate", "signature", "date", validator._normalise(entry)]
    _, missing, _ = validator._check_rows(rows, "medical_certificate", [])
    assert missing == ([] if complete else ["completed medical report or certificate"])


@pytest.mark.parametrize("kind,rows", [
    ("birth_certificate", ["application forcomputerized birth certificate", "name", "date of birth"]),
    ("bank_passbook", ["directdepositform", "bank", "account", "client name"]),
    ("medical_certificate", ["to be eligible for a disability assistance grant", "medical officer",
                             "permanent", "date 2 june 2026"]),
])
def test_application_labels_are_not_supporting_documents(kind, rows):
    _, missing, match = validator._check_rows(rows, kind, ["name"])
    assert missing and match is None
    assert set(missing) <= set(validator.document_field_labels(kind))


def test_birth_name_check_preserves_child_surname_and_excludes_parent():
    text = "surname river given names rain place of birth mother s name rose river"
    assert validator._name_found(text, "birth_certificate", ["rain", "river"])
    assert not validator._name_found(text, "birth_certificate", ["rose", "river"])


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
