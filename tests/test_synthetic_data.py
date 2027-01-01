# SPDX-License-Identifier: Apache-2.0
"""Verify the generated demo against the real rules and local OCR, without real records."""

from datetime import date
import json
from pathlib import Path

from PIL import Image
import pytest

from data import synthetic_generator as generator
from src.engine.rules import ApplicantProfile, evaluate_eligibility
from src.ocr.validator import validate_document_bytes

ROOT = Path(__file__).resolve().parents[1]
DATA = Path("data/synthetic_personas.json")
IMAGES = Path("examples/synthetic_docs")
EXAMPLES = {
    "synthetic_medical_cert_valid.png": "pass",
    "synthetic_medical_cert_blurry.png": "blur",
    "synthetic_medical_cert_missing_sig.png": "signature",
    "synthetic_birth_cert_valid.png": "pass",
}


def test_regeneration_is_reproducible_and_limited_to_the_demo_files(tmp_path):
    def artifacts():
        generator.generate(tmp_path)
        return {file.relative_to(tmp_path): file.read_bytes()
                for file in tmp_path.rglob("*") if file.is_file()}

    first = artifacts()
    assert first.keys() == {DATA, *(IMAGES / name for name in EXAMPLES)}
    assert first[DATA] == (ROOT / DATA).read_bytes()
    assert first == artifacts()


def test_ten_synthetic_personas_exercise_the_required_programme_branches():
    rows = json.loads((ROOT / DATA).read_text(encoding="utf-8"))
    assert rows == generator.generate_personas()
    assert [row["id"] for row in rows] == [f"SYNTH-TT-{idx:03}" for idx in range(1, 11)]
    assert rows[0]["district"] == "Princes Town"
    assert rows[2]["district"] == "Scarborough"
    decisions = {}
    for i, row in enumerate(rows, 1):
        assert row["is_synthetic"] is True
        assert set(row) == {"id", "is_synthetic", "applicant_label", "district", "profile",
                            "ocr_checks", "accommodations_requested"}
        report = evaluate_eligibility(ApplicantProfile.model_validate(row["profile"]), as_of=date(2027, 1, 1))
        decisions[i] = {item.programme_code: item for item in report.decisions}
        assert decisions[i]["DAGA"].policy_contradiction_alerts == []
        if i in (7, 10):
            assert any("Means Test" in trigger for trigger in report.review_triggers)
        if i in (1, 3):
            assert any("Option 1" in line for line in decisions[i]["TATT"].reasons)
            assert decisions[i]["TATT"].status == "ELIGIBLE"

    for i in (1, 2, 9):
        assert decisions[i]["DAGA"].status == "ELIGIBLE"
    assert decisions[3]["DAGM"].status == "ELIGIBLE"
    assert decisions[3]["DAGM"].monthly_or_one_time_benefit_ttd == 1750
    assert decisions[4]["TATT"].status == "CONDITIONALLY_ELIGIBLE"
    assert any("Option 2" in line for line in decisions[4]["TATT"].missing_requirements)
    assert decisions[5]["TATT"].status == "INELIGIBLE"
    assert "4 years" in decisions[5]["TATT"].reasons[0]
    assert decisions[6]["DAGA"].status == "INELIGIBLE"
    assert "Absence" in decisions[6]["DAGA"].reasons[0]
    assert decisions[8]["DAGA"].status == "CONDITIONALLY_ELIGIBLE"
    assert decisions[8]["DAGA"].missing_requirements
    assert rows[8]["profile"]["medical_absence_exception"] is True
    for i, rate in ((7, 1750), (10, 1300)):
        assert decisions[i]["PAG"].status == "ELIGIBLE"
        assert decisions[i]["PAG"].monthly_or_one_time_benefit_ttd == rate


@pytest.mark.parametrize("filename,expected", EXAMPLES.items())
def test_watermarked_demo_images_pass_or_fail_for_the_right_reason(filename, expected):
    path = ROOT / IMAGES / filename
    with Image.open(path) as image:
        assert image.format == "PNG" and image.width >= 800 and image.height >= 600
        # Red ink and the light band behind it must survive even in the blurry copy.
        assert generator.WATERMARK == "SYNTHETIC TEST DOCUMENT - NOT VALID ID"
        red_min, red_max = image.crop((50, 690, 1150, 780)).getchannel("R").getextrema()
        assert red_min < 190 and red_max > 240

    birth = "birth" in filename
    result = validate_document_bytes(
        path.read_bytes(), "birth_certificate" if birth else "medical_certificate",
        "Sample Beta" if birth else "Sample Alpha",
    )
    assert result.resolution_ok
    assert result.is_acceptable == (expected == "pass")
    assert result.is_blurry == (expected == "blur")
    if expected == "signature":
        assert result.missing_elements == ["signature, stamp or date"]
    elif expected == "pass":
        assert result.name_matches_applicant is True
        assert not result.missing_elements
