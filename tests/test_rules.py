# SPDX-License-Identifier: Apache-2.0
"""Pre-assessment examples and boundaries from the reviewed policy summaries."""

from copy import deepcopy
from datetime import date

import pytest
from pydantic import ValidationError

from src.engine.rules import (
    ApplicantProfile,
    EligibilityReport,
    ProgrammeDecision,
    evaluate_eligibility,
)


BASE_PROFILE = {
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


def applicant(**changes: object) -> ApplicantProfile:
    return ApplicantProfile(**(deepcopy(BASE_PROFILE) | changes))


def decisions(report: EligibilityReport) -> dict[str, ProgrammeDecision]:
    return {item.programme_code: item for item in report.decisions}


def test_young_adult_gets_preliminary_daga_and_tatt_without_form_warnings() -> None:
    report = evaluate_eligibility(applicant(), as_of=date(2026, 12, 31))
    result = decisions(report)
    assert result["DAGA"].status == "ELIGIBLE"
    assert result["DAGA"].monthly_or_one_time_benefit_ttd == 2000
    assert result["DAGA"].policy_contradiction_alerts == []
    assert report.requires_caseworker_review
    assert any("GMO" in trigger for trigger in report.review_triggers)
    assert result["TATT"].status == "ELIGIBLE"
    assert result["TATT"].monthly_or_one_time_benefit_ttd == 900
    assert not result["TATT"].missing_requirements
    assert any("Option 1" in reason for reason in result["TATT"].reasons)
    assert any("actual grant receipt" in reason for reason in result["TATT"].reasons)


def test_short_residence_alone_does_not_trigger_manual_review() -> None:
    report = evaluate_eligibility(applicant(years_residing_in_tt=2.99))
    assert decisions(report)["DAGA"].status == "INELIGIBLE"
    assert not report.requires_caseworker_review
    assert report.review_triggers == []


def test_child_gets_minor_rate_and_tatt_referral_with_guardian_review() -> None:
    report = evaluate_eligibility(applicant(age=10, years_residing_in_tt=10, annual_income_ttd=0),
                                  as_of=date(2026, 12, 31))
    result = decisions(report)
    assert result["DAGA"].status == "INELIGIBLE"
    assert result["DAGM"].status == "ELIGIBLE"
    assert result["DAGM"].monthly_or_one_time_benefit_ttd == 1500
    assert result["TATT"].status == "ELIGIBLE"
    assert not result["TATT"].missing_requirements
    assert report.requires_caseworker_review
    assert any("guardian" in trigger.lower() for trigger in report.review_triggers)


@pytest.mark.parametrize("age,code,old,new", [(18, "DAGA", 2000, 2250), (17, "DAGM", 1500, 1750)])
def test_rate_change_preserves_eligibility_and_other_programmes(age, code, old, new):
    profile = applicant(age=age, household_income_inadequate=True)
    before = evaluate_eligibility(profile, as_of=date(2026, 12, 31))
    after = evaluate_eligibility(profile, as_of=date(2027, 1, 1))
    assert decisions(before)[code].monthly_or_one_time_benefit_ttd == old
    assert decisions(after)[code].monthly_or_one_time_benefit_ttd == new
    decisions(before)[code].monthly_or_one_time_benefit_ttd = new
    assert before == after


def test_visual_public_assistance_recipient_uses_tatt_option_two() -> None:
    result = decisions(evaluate_eligibility(applicant(
        annual_income_ttd=20000, existing_grants=["Public Assistance Grant"]
    )))
    assert result["DAGA"].status == "INELIGIBLE"
    assert result["TATT"].status == "ELIGIBLE"
    assert any("Option 2" in reason for reason in result["TATT"].reasons)


def test_device_redeemed_two_years_ago_blocks_an_otherwise_eligible_route() -> None:
    tatt = decisions(evaluate_eligibility(applicant(years_since_last_tatt_device=2)))["TATT"]
    assert tatt.status == "INELIGIBLE"
    assert tatt.monthly_or_one_time_benefit_ttd == 0
    assert any("4 years" in reason for reason in tatt.reasons)


def test_eight_months_nonmedical_absence_blocks_adult_grant() -> None:
    adult = decisions(evaluate_eligibility(applicant(months_abroad_last_3_years=8)))["DAGA"]
    assert adult.status == "INELIGIBLE"
    assert any("6 months" in reason for reason in adult.reasons)


def test_three_person_caregiver_household_requires_official_means_review() -> None:
    report = evaluate_eligibility(applicant(
        household_size=3,
        household_income_inadequate=True,
        is_caregiver_for_disabled_child=True,
        is_permanent_and_severe=False,
        has_gmo_or_paediatric_certification=False,
    ))
    public = decisions(report)["PAG"]
    assert public.status == "ELIGIBLE"
    assert public.monthly_or_one_time_benefit_ttd == 1750
    assert public.missing_requirements == []
    assert report.requires_caseworker_review
    assert any("Means Test" in trigger for trigger in report.review_triggers)


@pytest.mark.parametrize(
    "changes, expected",
    [
        ({"age": 18, "years_residing_in_tt": 3, "annual_income_ttd": 12000,
          "months_abroad_last_3_years": 6}, "ELIGIBLE"),
        ({"age": 17}, "INELIGIBLE"),
        ({"years_residing_in_tt": 2.99}, "INELIGIBLE"),
        ({"months_abroad_last_3_years": 6.01}, "INELIGIBLE"),
        ({"annual_income_ttd": 12000.01}, "INELIGIBLE"),
        ({"is_tt_citizen_or_resident": False}, "INELIGIBLE"),
        ({"is_permanent_and_severe": False}, "INELIGIBLE"),
        ({"has_gmo_or_paediatric_certification": False}, "CONDITIONALLY_ELIGIBLE"),
        ({"months_abroad_last_3_years": 8, "medical_absence_exception": True}, "ELIGIBLE"),
        ({"years_residing_in_tt": 2, "medical_absence_exception": True}, "INELIGIBLE"),
    ],
)
def test_adult_boundaries(changes: dict, expected: str) -> None:
    adult = decisions(evaluate_eligibility(applicant(**changes)))["DAGA"]
    assert adult.status == expected
    assert adult.policy_contradiction_alerts == []


@pytest.mark.parametrize("age, years", [(18, 3), (39, 22), (40, 19.99), (45, 22)])
def test_adult_age_and_residence_guidance_and_review(age: int, years: float) -> None:
    report = evaluate_eligibility(applicant(age=age, years_residing_in_tt=years))
    adult = decisions(report)["DAGA"]
    assert adult.status == "ELIGIBLE"
    assert "18 or older" in adult.reasons[0] and "3 years" in adult.reasons[0]
    assert adult.policy_contradiction_alerts == []
    assert len(report.review_triggers) == 2
    assert any("GMO" in trigger for trigger in report.review_triggers)
    assert any("TATT Option 1" in trigger for trigger in report.review_triggers)


@pytest.mark.parametrize("age, status", [(0, "ELIGIBLE"), (17, "ELIGIBLE"), (18, "INELIGIBLE")])
def test_minor_age_boundary(age: int, status: str) -> None:
    minor = decisions(evaluate_eligibility(applicant(age=age, years_residing_in_tt=age)))["DAGM"]
    assert minor.status == status


@pytest.mark.parametrize("size, rate", [(1, 1300), (2, 1550), (3, 1750), (4, 1900), (12, 1900)])
def test_public_assistance_household_rates(size: int, rate: int) -> None:
    report = evaluate_eligibility(applicant(household_income_inadequate=True, household_size=size))
    public = decisions(report)["PAG"]
    assert public.status == "ELIGIBLE"
    assert public.monthly_or_one_time_benefit_ttd == rate
    assert report.requires_caseworker_review


def test_household_income_is_not_inferred_from_personal_income() -> None:
    public = decisions(evaluate_eligibility(applicant(annual_income_ttd=0)))["PAG"]
    assert public.status == "INELIGIBLE"


def test_public_assistance_does_not_inherit_adult_dag_residency_requirements() -> None:
    public = decisions(evaluate_eligibility(applicant(
        is_tt_citizen_or_resident=False, years_residing_in_tt=0,
        household_income_inadequate=True, is_caregiver_for_disabled_child=True,
    )))["PAG"]
    assert public.status == "ELIGIBLE"


def test_minor_public_assistance_requires_an_adult_custodian() -> None:
    report = evaluate_eligibility(applicant(age=10, household_income_inadequate=True))
    public = decisions(report)["PAG"]
    assert public.status == "CONDITIONALLY_ELIGIBLE"
    assert any("custodian" in requirement for requirement in public.missing_requirements)


def test_existing_disability_grant_requires_no_duplicate_tatt_medical_report() -> None:
    report = evaluate_eligibility(applicant(
        annual_income_ttd=20000, has_gmo_or_paediatric_certification=False,
        existing_grants=["  msdfs disability assistance grant (adults)  "],
    ))
    tatt = decisions(report)["TATT"]
    assert tatt.status == "ELIGIBLE"
    assert tatt.missing_requirements == []
    assert report.requires_caseworker_review


def test_missing_certificate_does_not_cross_qualify_a_conditional_disability_grant() -> None:
    result = decisions(evaluate_eligibility(applicant(has_gmo_or_paediatric_certification=False)))
    assert result["DAGA"].status == "CONDITIONALLY_ELIGIBLE"
    assert result["TATT"].status == "INELIGIBLE"


@pytest.mark.parametrize("years, status", [(None, "ELIGIBLE"), (0, "INELIGIBLE"), (3, "INELIGIBLE"), (4, "ELIGIBLE"), (8, "ELIGIBLE")])
def test_tatt_cooldown_boundary(years: int | None, status: str) -> None:
    assert decisions(evaluate_eligibility(applicant(years_since_last_tatt_device=years)))["TATT"].status == status


@pytest.mark.parametrize("grant", ["Public Assistance Grant", "NIB Invalidity Grant", "Food Support Card", "Senior Citizens' Pension"])
@pytest.mark.parametrize("disability", ["visual", "hearing"])
def test_all_published_tatt_option_two_grants(grant: str, disability: str) -> None:
    tatt = decisions(evaluate_eligibility(applicant(
        annual_income_ttd=20000, disability_type=disability, existing_grants=[grant],
    )))["TATT"]
    assert tatt.status == "ELIGIBLE"
    assert any("Option 2" in reason for reason in tatt.reasons)


def test_option_two_requires_its_own_medical_evidence() -> None:
    report = evaluate_eligibility(applicant(
        annual_income_ttd=20000, existing_grants=["Public Assistance Grant"],
        has_gmo_or_paediatric_certification=False,
    ))
    tatt = decisions(report)["TATT"]
    assert tatt.status == "CONDITIONALLY_ELIGIBLE"
    assert any("Medical certificate" in requirement for requirement in tatt.missing_requirements)
    assert report.requires_caseworker_review


@pytest.mark.parametrize("grant", ["MSDFS", "NIB", "not Public Assistance Grant", "unknown grant"])
def test_unrecognized_grant_names_do_not_establish_a_tatt_route(grant: str) -> None:
    tatt = decisions(evaluate_eligibility(applicant(annual_income_ttd=20000, existing_grants=[grant])))["TATT"]
    assert tatt.status == "INELIGIBLE"


def test_option_two_does_not_cover_other_disability_types() -> None:
    tatt = decisions(evaluate_eligibility(applicant(
        annual_income_ttd=20000, disability_type="physical", existing_grants=["Public Assistance Grant"],
    )))["TATT"]
    assert tatt.status == "INELIGIBLE"


def test_new_public_assistance_result_is_not_existing_grant_receipt() -> None:
    result = decisions(evaluate_eligibility(applicant(
        annual_income_ttd=20000, household_income_inadequate=True,
    )))
    assert result["PAG"].status == "ELIGIBLE"
    assert result["TATT"].status == "INELIGIBLE"


def test_evaluation_is_repeatable_and_does_not_mutate_input() -> None:
    profile = applicant(existing_grants=["Public Assistance Grant"])
    before = deepcopy(profile.model_dump())
    report = evaluate_eligibility(profile)
    assert report == evaluate_eligibility(profile)
    assert profile.model_dump() == before
    assert [item.programme_code for item in report.decisions] == ["DAGA", "DAGM", "PAG", "TATT"]
    assert any("PWDs@tatt.org.tt" in channel for channel in decisions(report)["TATT"].submission_channels)


@pytest.mark.parametrize(
    "field, value",
    [
        ("age", -1), ("age", True), ("age", "25"),
        ("years_residing_in_tt", -1), ("years_residing_in_tt", "4"),
        ("months_abroad_last_3_years", -1), ("months_abroad_last_3_years", 36.1),
        ("annual_income_ttd", -0.01), ("annual_income_ttd", float("nan")),
        ("annual_income_ttd", float("inf")), ("annual_income_ttd", "6000"),
        ("household_size", 0), ("household_size", 1.5),
        ("is_tt_citizen_or_resident", "yes"), ("household_income_inadequate", 1),
        ("disability_type", "none"), ("existing_grants", "DAGA"),
        ("existing_grants", [123]), ("years_since_last_tatt_device", -1),
        ("years_since_last_tatt_device", 3.5),
    ],
)
def test_profile_rejects_invalid_or_coerced_inputs(field: str, value: object) -> None:
    with pytest.raises(ValidationError):
        applicant(**{field: value})


def test_strict_models_reject_unmodeled_fields() -> None:
    with pytest.raises(ValidationError):
        applicant(assume_approved=True)
    with pytest.raises(ValidationError):
        ProgrammeDecision(programme_code="X", programme_name="X", status="APPROVED", monthly_or_one_time_benefit_ttd=900)
    with pytest.raises(ValidationError):
        EligibilityReport(decisions=[], requires_caseworker_review="yes")


def test_evaluator_requires_a_validated_profile() -> None:
    with pytest.raises(TypeError):
        evaluate_eligibility(deepcopy(BASE_PROFILE))
