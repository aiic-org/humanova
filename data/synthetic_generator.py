# SPDX-License-Identifier: Apache-2.0
"""Build the fictional review queue and four intentionally artificial OCR samples."""

import json
from pathlib import Path
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
WATERMARK = "SYNTHETIC TEST DOCUMENT - NOT VALID ID"


def generate_personas() -> list[dict]:
    """Fix scenario inputs and vary only incidental details with a repeatable seed."""
    random.seed(42)
    personas = []

    def add(label, district, age, years, income, disability, *, access=(), checks=(), **changes):
        number = len(personas) + 1
        profile = {
            "age": age,
            "is_tt_citizen_or_resident": True,
            "years_residing_in_tt": years,
            "months_abroad_last_3_years": 0,
            "medical_absence_exception": False,
            "annual_income_ttd": income,
            "household_size": random.choice([2, 3, 4]),
            "household_income_inadequate": False,
            "disability_type": disability,
            "is_permanent_and_severe": True,
            "has_gmo_or_paediatric_certification": True,
            "existing_grants": [],
            "years_since_last_tatt_device": None,
            "is_caregiver_for_disabled_child": False,
            **changes,
        }
        personas.append({
            "id": f"SYNTH-TT-{number:03}",
            "is_synthetic": True,
            "applicant_label": label,
            "district": district,
            "profile": profile,
            "ocr_checks": list(checks),
            "accommodations_requested": list(access),
        })

    add("Adult grant and device support", "Princes Town", 25, 4, 6000, "visual",
        access=["Large print"])
    add("Adult grant application", "San Fernando", 45, 22, 10000, "physical",
        access=["Step-free access"])
    add("Child and guardian in Tobago", "Scarborough", 10, 10, 0, "multiple",
        access=["Quiet waiting area"])
    add("Public Assistance recipient", "Arima", 58, 45, 9000, "visual",
        existing_grants=["Public Assistance Grant"], is_permanent_and_severe=False,
        has_gmo_or_paediatric_certification=False, access=["Large print"])
    add("Recent device recipient", "Chaguanas", 34, 30, 8000, "hearing",
        existing_grants=["DAGA"], years_since_last_tatt_device=2,
        access=["Sign language interpreter"])
    add("Travel for personal reasons", "Port of Spain", 42, 28, 5000, "physical",
        months_abroad_last_3_years=8)
    add("Single parent caring for a child", "Penal", 41, 25, 9000, "other",
        is_permanent_and_severe=False, has_gmo_or_paediatric_certification=False,
        household_size=3, household_income_inadequate=True,
        is_caregiver_for_disabled_child=True)
    add("Medical report outstanding", "San Fernando", 66, 55, 5000, "physical",
        has_gmo_or_paediatric_certification=False, access=["Step-free access"])
    add("Travel for medical treatment", "Arima", 21, 12, 4000, "intellectual_developmental",
        months_abroad_last_3_years=7, medical_absence_exception=True,
        access=["Plain-language guidance"])
    add("Single-person household", "Port of Spain", 30, 25, 5000, "physical",
        household_size=1, household_income_inadequate=True,
        checks=[{"document_type": "bank_passbook", "is_acceptable": False,
                 "missing_elements": ["holder name"]}])
    return personas


def _draw_document(title: str, lines: list[str]) -> Image.Image:
    image = Image.new("RGB", (1200, 850), "white")
    draw = ImageDraw.Draw(image)
    ink = "#172f46"
    draw.rounded_rectangle((30, 30, 1170, 820), radius=20, outline=ink, width=4)
    draw.text((75, 68), title, font=ImageFont.load_default(size=55), fill=ink)
    draw.line((75, 155, 1125, 155), fill=ink, width=4)
    for i, line in enumerate(lines):
        draw.text((75, 200 + i * 103), line, font=ImageFont.load_default(size=48), fill="black")
    draw.rectangle((33, 680, 1167, 795), fill="#fce9ec")
    draw.text((600, 738), WATERMARK, anchor="mm",
              font=ImageFont.load_default(size=42), fill="#a31530")
    return image


def generate_documents(directory: Path) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    medical = ["GOVERNMENT MEDICAL OFFICER", "Name: SAMPLE ALPHA", "Permanent disability"]
    signed = medical + ["Signature: SAMPLE MARK     Date: TEST"]
    with _draw_document("MEDICAL CERTIFICATE", signed) as image:
        image.save(directory / "synthetic_medical_cert_valid.png")
        # Keep the notice legible while blurring the entire evidence area.
        blurred = image.filter(ImageFilter.GaussianBlur(radius=16))
        notice = image.crop((33, 680, 1167, 795)).filter(ImageFilter.GaussianBlur(radius=1.4))
        blurred.paste(notice, (33, 680))
        blurred.save(directory / "synthetic_medical_cert_blurry.png")
    with _draw_document("MEDICAL CERTIFICATE", medical) as image:
        image.save(directory / "synthetic_medical_cert_missing_sig.png")
    with _draw_document("BIRTH CERTIFICATE", [
        "Register of Births", "Name: SAMPLE BETA", "Date of birth: TEST", "District: Scarborough",
    ]) as image:
        image.save(directory / "synthetic_birth_cert_valid.png")


def generate(root: Path = ROOT) -> None:
    (root / "data").mkdir(parents=True, exist_ok=True)
    (root / "data" / "synthetic_personas.json").write_text(
        json.dumps(generate_personas(), indent=2) + "\n", encoding="utf-8"
    )
    generate_documents(root / "examples" / "synthetic_docs")


if __name__ == "__main__":
    generate()
