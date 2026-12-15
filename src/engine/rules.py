# SPDX-License-Identifier: Apache-2.0
"""Pure, preliminary navigation checks against the reviewed policy corpus.

An ``ELIGIBLE`` result means the supplied profile passes the modeled checks. It
is not a grant award: the Local Board or TATT verifies evidence and decides the
application. The deliberately limited profile cannot establish a guardian's
eligibility, another child's benefit amount, programme-specific certification,
inability to earn a livelihood, or actual receipt of a newly identified grant.
These limitations remain visible in reasons and caseworker review triggers.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

__all__ = [
    "ApplicantProfile",
    "ProgrammeDecision",
    "EligibilityReport",
    "evaluate_eligibility",
]


class _StrictModel(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False)


class ApplicantProfile(_StrictModel):
    """Applicant declarations; medical and legal evidence still needs review.

    The combined medical flag declares that an appropriate certificate exists;
    it cannot distinguish a GMO certificate from a paediatric certificate.
    ``None`` for previous TATT redemption means no previous device redemption.
    """

    age: int = Field(ge=0)
    is_tt_citizen_or_resident: bool
    years_residing_in_tt: float = Field(ge=0)
    months_abroad_last_3_years: float = Field(ge=0, le=36)
    medical_absence_exception: bool
    annual_income_ttd: float = Field(ge=0)
    household_size: int = Field(ge=1)
    household_income_inadequate: bool
    disability_type: Literal[
        "visual", "hearing", "physical", "intellectual_developmental", "multiple", "other"
    ]
    is_permanent_and_severe: bool
    has_gmo_or_paediatric_certification: bool
    existing_grants: list[str] = Field(default_factory=list)
    years_since_last_tatt_device: int | None = Field(default=None, ge=0)
    is_caregiver_for_disabled_child: bool


class ProgrammeDecision(_StrictModel):
    """A preliminary outcome and published indicative benefit, in TTD."""

    programme_code: str
    programme_name: str
    status: Literal["ELIGIBLE", "CONDITIONALLY_ELIGIBLE", "INELIGIBLE"]
    monthly_or_one_time_benefit_ttd: int = Field(ge=0)
    reasons: list[str] = Field(default_factory=list)
    missing_requirements: list[str] = Field(default_factory=list)
    policy_contradiction_alerts: list[str] = Field(default_factory=list)
    submission_channels: list[str] = Field(default_factory=list)


class EligibilityReport(_StrictModel):
    decisions: list[ProgrammeDecision]
    requires_caseworker_review: bool
    review_triggers: list[str] = Field(default_factory=list)


def _normalise_grant(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", value.casefold()).strip()


_DISABILITY_GRANTS = frozenset(
    _normalise_grant(name)
    for name in (
        "DAG", "DAGA", "DAGM", "Adult DAG", "Minor DAG",
        "Disability Grant", "Disability Assistance Grant",
        "MSDFS Disability Grant", "MSDFS Disability Assistance Grant",
        "Adult Disability Assistance Grant", "Minor Disability Assistance Grant",
        "Adult Disability Assistance Grant (DAGA)",
        "Minor Disability Assistance Grant (DAGM)",
        "Disability Assistance Grant (Adults)",
        "Disability Assistance Grant (Minors)",
        "MSDFS Adult Disability Assistance Grant",
        "MSDFS Minor Disability Assistance Grant",
        "MSDFS Disability Assistance Grant (Adults)",
        "MSDFS Disability Assistance Grant (Minors)",
        "MSDFS Adult DAG", "MSDFS Minor DAG",
    )
)
_OPTION_TWO_GRANTS = frozenset(
    _normalise_grant(name)
    for name in (
        "PAG", "Public Assistance", "Public Assistance Grant",
        "MSDFS Public Assistance", "MSDFS Public Assistance Grant",
        "Invalidity Grant", "Invalidity Benefit", "NIB Invalidity Grant",
        "NIB Invalidity Benefit", "NIB Invalidity Pension",
        "Food Support", "Food Support Card", "Food Support Programme",
        "Food Support Program", "MSDFS Food Support", "MSDFS Food Support Card",
        "Senior Citizens' Pension", "Senior Citizen Pension",
        "Senior Citizens Pension", "MSDFS Senior Citizens' Pension",
    )
)
_LOCAL_BOARD = ("MSDFS Local Board Office",)
_TATT_CHANNELS = (
    "Email: PWDs@tatt.org.tt",
    "WhatsApp (Trinidad): 688-8363 / 688-8136",
    "WhatsApp (Tobago): 722-1274 / 722-1502",
    "https://tatt.org.tt/universal-service/persons-with-disabilities-initiative/",
)
_PUBLIC_ASSISTANCE_RATES = {1: 1300, 2: 1550, 3: 1750, 4: 1900}


def _decision(
    code: str,
    name: str,
    amount: int,
    blockers: list[str],
    missing: list[str],
    context: list[str],
    channels: tuple[str, ...],
    alerts: list[str] | None = None,
) -> ProgrammeDecision:
    if blockers:
        status = "INELIGIBLE"
    elif missing:
        status = "CONDITIONALLY_ELIGIBLE"
    else:
        status = "ELIGIBLE"
    return ProgrammeDecision(
        programme_code=code,
        programme_name=name,
        status=status,
        monthly_or_one_time_benefit_ttd=0 if blockers else amount,
        reasons=[*blockers, *context],
        missing_requirements=missing,
        policy_contradiction_alerts=alerts or [],
        submission_channels=list(channels),
    )


def evaluate_eligibility(profile: ApplicantProfile) -> EligibilityReport:
    """Evaluate four programmes without I/O, model calls, or profile mutation."""
    if not isinstance(profile, ApplicantProfile):
        raise TypeError("profile must be an ApplicantProfile")

    review: list[str] = []
    if not profile.has_gmo_or_paediatric_certification:
        review.append(
            "Medical certification is not recorded: review medical-dependent "
            "grant routes. An existing disability-grant recipient needs no "
            "duplicate medical report for TATT Option 1."
        )

    adult_alerts: list[str] = []
    if 18 <= profile.age < 40:
        adult_alerts.append(
            "High-priority MSDFS age contradiction: social.gov.tt adult-grant "
            "guidance states 18+ years, while the linked AdultsV2 form states "
            "40+ years. Obtain caseworker clarification of the conflicting sources."
        )
    if profile.age >= 18 and 3 <= profile.years_residing_in_tt < 20:
        adult_alerts.append(
            "High-priority MSDFS residency contradiction: social.gov.tt adult-grant "
            "guidance states 3 years residency, while the linked AdultsV2 form "
            "states 20 years. Obtain caseworker clarification of the conflicting sources."
        )
    review.extend(adult_alerts)

    adult_blockers: list[str] = []
    if profile.age < 18:
        adult_blockers.append("Adult Disability Assistance requires age 18 or older.")
    if not profile.is_tt_citizen_or_resident:
        adult_blockers.append("Adult grant citizenship or legal residency is not affirmed.")
    if profile.years_residing_in_tt < 3:
        adult_blockers.append("Adult grant requires at least 3 years of T&T residency.")
    if profile.months_abroad_last_3_years > 6 and not profile.medical_absence_exception:
        adult_blockers.append(
            "Absence exceeds 6 months in the last 3 years without the medical-treatment exception."
        )
    if profile.annual_income_ttd > 12000:
        adult_blockers.append("Annual income exceeds the adult grant ceiling of TT$12,000.")
    if not profile.is_permanent_and_severe:
        adult_blockers.append("The profile does not affirm the modeled permanent-disability condition.")
    adult_missing = [] if profile.has_gmo_or_paediatric_certification else [
        "Government Medical Officer certification of permanent disability and inability to earn a livelihood."
    ]
    adult_context = [
        "Preliminary navigation uses the adult webpage's 18+ / 3-year criteria; "
        "the Local Board assesses evidence and decides the application.",
        "The combined certification flag cannot prove GMO certification or "
        "inability to earn a livelihood; those programme-specific facts need verification.",
    ]
    adult = _decision(
        "DAGA", "MSDFS Disability Assistance Grant (Adults)", 2000,
        adult_blockers, adult_missing, adult_context, _LOCAL_BOARD, adult_alerts,
    )
    if adult.status != "INELIGIBLE":
        review.append("Verify adult GMO certification, inability to earn a livelihood, and Local Board assessment.")

    minor_blockers: list[str] = []
    if profile.age >= 18:
        minor_blockers.append("Minor Disability Assistance requires age under 18.")
    if not profile.is_tt_citizen_or_resident:
        minor_blockers.append("The child's citizenship or legal residency is not affirmed.")
    if not profile.is_permanent_and_severe:
        minor_blockers.append("The child must have a severe or complete disability that is permanent.")
    minor_missing = [] if profile.has_gmo_or_paediatric_certification else [
        "Paediatrician or CMO-authorized practitioner certification of the child's qualifying disability."
    ]
    minor_context = [
        "The fixed minor grant rate is TT$1,500 monthly; submit the application "
        "and qualifying medical report to a Local Board Office.",
        "The profile cannot establish permanent residence, an eligible parent/guardian "
        "aged 18+, or whether another similar child benefit exceeds TT$1,500; verify these before award.",
    ]
    minor = _decision(
        "DAGM", "MSDFS Disability Assistance Grant (Minors)", 1500,
        minor_blockers, minor_missing, minor_context, _LOCAL_BOARD,
    )
    if minor.status != "INELIGIBLE":
        review.append(
            "Verify the minor's permanent residence, parent/guardian age and legal status, "
            "programme-specific medical report, and any similar child benefit exceeding TT$1,500."
        )

    public_blockers: list[str] = []
    public_missing: list[str] = []
    public_context: list[str] = []
    if not profile.household_income_inadequate:
        public_blockers.append("Household income has not been declared inadequate under the means-test condition.")
    if profile.age < 18:
        public_missing.append("Confirmation of an adult parent, guardian or custodian applying for the child.")
        public_context.append("A child can be supported through an eligible adult custodian's application.")
    elif profile.is_caregiver_for_disabled_child:
        public_context.append(
            "Declared caregiver route: the Local Board must verify the qualifying "
            "parent/guardian/custodian relationship or inability to earn while caring for the child."
        )
    else:
        public_context.append(
            "Adult disability route requires GMO confirmation of disability-related "
            "inability to earn; the combined medical flag does not establish those details."
        )
        if not profile.has_gmo_or_paediatric_certification:
            public_missing.append("Government Medical Officer certification of disability-related inability to earn.")
    public_context.append("An official household Means Test and Local Board review are required.")
    public_assistance = _decision(
        "PAG", "MSDFS Public Assistance Grant",
        _PUBLIC_ASSISTANCE_RATES[min(profile.household_size, 4)],
        public_blockers, public_missing, public_context, _LOCAL_BOARD,
    )
    if public_assistance.status != "INELIGIBLE":
        review.append("Public Assistance requires an official household Means Test and qualifying-category review.")

    grants = {_normalise_grant(grant) for grant in profile.existing_grants}
    existing_disability_grant = bool(grants & _DISABILITY_GRANTS)
    new_disability_eligibility = adult.status == "ELIGIBLE" or minor.status == "ELIGIBLE"
    option_one = existing_disability_grant or new_disability_eligibility
    option_two = (
        profile.disability_type in ("visual", "hearing")
        and bool(grants & _OPTION_TWO_GRANTS)
    )
    tatt_blockers: list[str] = []
    tatt_missing: list[str] = []
    tatt_context = ["The one-time subsidy is up to TT$900; the applicant pays any remaining device cost."]
    if not profile.is_tt_citizen_or_resident:
        tatt_blockers.append("TATT requires residence in Trinidad and Tobago.")
    if profile.years_since_last_tatt_device is not None and profile.years_since_last_tatt_device < 4:
        tatt_blockers.append("TATT requires at least 4 years since a previous device subsidy redemption.")
    if option_one:
        tatt_context.append(
            "Option 1: an MSDFS disability-grant route covers any disability; "
            "no separate or duplicate medical report is required."
        )
        if not existing_disability_grant:
            tatt_context.append(
                "New DAGA/DAGM eligibility creates a preliminary Option 1 referral; "
                "actual grant receipt must be confirmed by TATT before approval."
            )
            if not tatt_blockers:
                review.append(
                    "TATT Option 1 cross-qualification is preliminary: confirm actual "
                    "MSDFS disability-grant receipt before TATT approves the subsidy."
                )
    elif option_two:
        tatt_context.append(
            "Option 2: visual/hearing impairment plus a declared qualifying existing grant; "
            "TATT must verify the grant and medical evidence."
        )
        if not profile.has_gmo_or_paediatric_certification:
            tatt_missing.append("Medical certificate supporting visual or hearing impairment for TATT Option 2.")
    else:
        tatt_blockers.append(
            "No modeled TATT route is established: Option 1 needs a disability grant; "
            "Option 2 needs visual/hearing impairment and an existing qualifying grant."
        )
    tatt_context.append("Applications may be submitted remotely by email or WhatsApp for TATT verification.")
    tatt = _decision(
        "TATT", "TATT Assistive Mobile Device Subsidy", 900,
        tatt_blockers, tatt_missing, tatt_context, _TATT_CHANNELS,
    )

    review = list(dict.fromkeys(review))
    return EligibilityReport(
        decisions=[adult, minor, public_assistance, tatt],
        requires_caseworker_review=bool(review),
        review_triggers=review,
    )
