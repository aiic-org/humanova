# SPDX-License-Identifier: Apache-2.0
"""Process-local human review of pre-assessments and demonstration cases."""

from datetime import datetime, timezone
import json
from pathlib import Path
import re
import secrets
from threading import Lock
from typing import Any, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from src.engine.rules import ApplicantProfile, EligibilityReport, evaluate_eligibility
from src.ocr.validator import DocumentType, document_field_labels
from src.rag.programmes import programme_citations

PERSONAS = Path(__file__).resolve().parents[2] / "data" / "synthetic_personas.json"
ReviewMode = Literal["local", "staff"]
ReviewStatus = Literal[
    "PENDING_REVIEW", "NEEDS_INFO", "APPROVED_FOR_REFERRAL", "DEFERRED", "OVERRIDDEN_BY_OFFICER"
]
ProgrammeStatus = Literal["ELIGIBLE", "CONDITIONALLY_ELIGIBLE", "INELIGIBLE"]
Priority = Literal["HIGH", "MEDIUM", "STANDARD"]
Actor = Literal["system", "applicant_intake", "caseworker", "ngo_advocate"]
_ACTIONS: dict[str, ReviewStatus] = {
    "APPROVE_FOR_REFERRAL": "APPROVED_FOR_REFERRAL",
    "REQUEST_MORE_INFO": "NEEDS_INFO",
    "OVERRIDE_RULE_OUTCOME": "OVERRIDDEN_BY_OFFICER",
    "DEFER": "DEFERRED",
}
_PRIORITY_ORDER = {"HIGH": 0, "MEDIUM": 1, "STANDARD": 2}

# Locations and visit preferences come from fixed lists.
DISTRICTS = (
    "Arima", "Chaguanas", "Couva", "Diego Martin", "Mayaro", "Penal", "Point Fortin",
    "Port of Spain", "Princes Town", "San Fernando", "Sangre Grande", "Scarborough",
    "Siparia", "Tunapuna", "Other", "Not specified",
)
ACCOMMODATIONS = (
    "Large print", "Sign language interpreter", "Step-free access", "Wheelchair access",
    "Quiet waiting area", "Plain-language guidance", "Screen reader", "Reading assistance",
)


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


class _Strict(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid", allow_inf_nan=False, str_strip_whitespace=True)


class AuditEvent(_Strict, frozen=True):
    event_id: str
    timestamp_utc: str
    case_id: str
    actor_role: Actor
    action: str
    previous_status: str | None = None
    new_status: str
    notes: str
    applicant_message: str | None = None


class ApplicantSummary(_Strict):
    """Only the current decision and the message written for the applicant."""

    case_id: str
    review_mode: ReviewMode
    review_status: ReviewStatus
    updated_at_utc: str
    applicant_message: str | None
    programme_overrides: dict[str, ProgrammeStatus]


class ApplicantUpdate(ApplicantSummary):
    report: EligibilityReport
    citations: dict[str, list[dict[str, Any]]]


class _CaseHeader(_Strict):
    case_id: str
    is_synthetic: bool
    created_at_utc: str
    applicant_label: str
    district: str
    review_status: ReviewStatus
    priority_level: Priority
    has_policy_contradiction: bool


class CaseSummary(_CaseHeader):
    """Only the fields used for triage, without the evidence or decision history."""

    failed_documents: list[DocumentType]
    rule_triggers: list[str]


class StaleDecision(Exception):
    """The reviewed audit event no longer matches the case history."""


class CasePacket(_CaseHeader):
    disability_type: str | None
    eligibility_report: EligibilityReport
    ocr_checks: list[dict]
    policy_citations: list[dict]
    review_triggers: list[str]
    accommodations_requested: list[str]
    officer_override_notes: str | None = None
    programme_overrides: dict[str, ProgrammeStatus] = Field(default_factory=dict)
    audit_log: list[AuditEvent]

    def require_current(self, expected_event_id: str | None) -> None:
        if expected_event_id is not None and expected_event_id != self.audit_log[-1].event_id:
            raise StaleDecision


def _sort_for_review(cases: list[CasePacket] | list[CaseSummary]) -> None:
    # Stable sorting keeps the newest submission first within each priority.
    cases.sort(key=lambda item: item.created_at_utc, reverse=True)
    cases.sort(key=lambda item: _PRIORITY_ORDER[item.priority_level])


class _CheckSummary(_Strict):
    """Project the OCR result to flags and fixed labels, omitting all free text."""

    document_type: DocumentType
    is_acceptable: bool
    is_blurry: bool | None = None
    resolution_ok: bool | None = None
    name_matches_applicant: bool | None = None
    missing_elements: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_labels(self) -> Self:
        labels = document_field_labels(self.document_type)
        if any(label not in labels for label in self.missing_elements):
            raise ValueError("Use the field labels returned by the document check.")
        if self.is_acceptable and (self.missing_elements or self.is_blurry
                                   or self.resolution_ok is False or self.name_matches_applicant is False):
            raise ValueError("The document flags conflict with the result.")
        return self


def _choice(value: str, choices: tuple[str, ...]) -> str:
    for choice in choices:
        if value.casefold() == choice.casefold():
            return choice
    raise ValueError("Choose a listed option.")


class CreateCaseRequest(_Strict):
    # Labels and provenance are trusted only when loading bundled examples.
    applicant_label: str = Field(default="Applicant", min_length=1, max_length=80)
    district: str = "Not specified"
    profile: ApplicantProfile
    ocr_checks: list[dict] = Field(default_factory=list, max_length=4)
    accommodations_requested: list[str] = Field(default_factory=list, max_length=8)
    is_synthetic: bool = False

    @field_validator("district")
    @classmethod
    def district_name(cls, value: str) -> str:
        return _choice(value, DISTRICTS)

    @field_validator("accommodations_requested")
    @classmethod
    def visit_options(cls, values: list[str]) -> list[str]:
        return list(dict.fromkeys(_choice(value, ACCOMMODATIONS) for value in values))

    @field_validator("ocr_checks")
    @classmethod
    def summaries(cls, checks: list[dict]) -> list[dict]:
        result = []
        for check in checks:
            flags = {key: check[key] for key in _CheckSummary.model_fields if key in check}
            result.append(_CheckSummary.model_validate(flags).model_dump(exclude_none=True))
        return result


class OfficerDecisionRequest(_Strict):
    action: Literal["APPROVE_FOR_REFERRAL", "REQUEST_MORE_INFO", "OVERRIDE_RULE_OUTCOME", "DEFER"]
    actor_role: Literal["caseworker", "ngo_advocate"]
    officer_note: str = Field(min_length=5, max_length=1000)
    expected_event_id: str | None = Field(default=None, min_length=1, max_length=80)
    override_programme_code: Literal["DAGA", "DAGM", "PAG", "TATT"] | None = None
    override_status: ProgrammeStatus | None = None
    accommodation_notes: str | None = Field(default=None, max_length=500)
    applicant_message: str | None = Field(default=None, max_length=500)

    @field_validator("officer_note", "accommodation_notes", "applicant_message")
    @classmethod
    def no_contact_details(cls, value: str | None) -> str | None:
        if value and re.search(r"@|https?://|(?:\d[\s().+-]*){6,}", value, flags=re.I):
            raise ValueError("Omit identifiers and contact details from notes.")
        return value

    @model_validator(mode="after")
    def validate_override(self) -> Self:
        if self.action == "OVERRIDE_RULE_OUTCOME":
            if not self.override_programme_code or not self.override_status:
                raise ValueError("Select a programme and officer outcome for an override.")
        elif self.override_programme_code or self.override_status:
            raise ValueError("Only an override can specify a programme outcome.")
        return self


class CaseworkerQueueStore:
    """Append-only history inside the store. Callers receive isolated snapshots."""

    def __init__(self, *, seed: bool = True):
        self._lock = Lock()
        self._packets: dict[str, CasePacket] = {}
        if seed:
            for index, row in enumerate(json.loads(PERSONAS.read_text(encoding="utf-8")), 1):
                if row.pop("id") != f"SYNTH-TT-{index:03}" or row.get("is_synthetic") is not True:
                    raise ValueError("Invalid synthetic persona seed.")
                self._create(CreateCaseRequest.model_validate(row), seeded=True)

    def create_case(self, req: CreateCaseRequest) -> CasePacket:
        return self._create(req, seeded=False)

    def _create(self, req: CreateCaseRequest, *, seeded: bool) -> CasePacket:
        # Derive the report server-side. Never store the profile or accept a caller's verdict.
        report = evaluate_eligibility(req.profile)
        sources = programme_citations(report, include_ineligible=True)
        conflict = any(d.policy_contradiction_alerts for d in report.decisions)
        triggers = report.review_triggers.copy()
        for check in req.ocr_checks:
            if not check["is_acceptable"]:
                document = check["document_type"].replace("_", " ")
                triggers.append(f"Check the {document} with the applicant. The photo pre-check failed.")
        priority: Priority = "STANDARD"
        if conflict or any(not check["is_acceptable"] for check in req.ocr_checks):
            priority = "HIGH"
        elif report.requires_caseworker_review:
            priority = "MEDIUM"

        with self._lock:
            if seeded:
                case_id = f"SYNTH-CASE-{len(self._packets) + 1:03}"
            else:
                case_id = "CASE-" + secrets.token_hex(4).upper()
                while case_id in self._packets:
                    case_id = "CASE-" + secrets.token_hex(4).upper()
            now = _utc_now()
            event = AuditEvent(
                event_id=f"{case_id}-001", timestamp_utc=now, case_id=case_id,
                actor_role="system" if seeded else "applicant_intake", action="CASE_CREATED",
                new_status="PENDING_REVIEW", notes="Pre-assessment queued for human review.",
            )
            packet = CasePacket(
                case_id=case_id, is_synthetic=seeded, created_at_utc=now,
                applicant_label=req.applicant_label if seeded else "Applicant",
                district=req.district, disability_type=req.profile.disability_type if seeded else None,
                eligibility_report=report, ocr_checks=req.ocr_checks,
                policy_citations=[record for group in sources.values() for record in group],
                review_status="PENDING_REVIEW", priority_level=priority,
                review_triggers=triggers, has_policy_contradiction=conflict,
                accommodations_requested=req.accommodations_requested, audit_log=[event],
            )
            self._packets[case_id] = packet.model_copy(deep=True)
            return packet

    def list_cases(
        self, status: str | None = None, has_contradiction: bool | None = None,
        district: str | None = None,
    ) -> list[CasePacket]:
        with self._lock:
            packets = [
                item.model_copy(deep=True) for item in self._packets.values()
                if (status is None or item.review_status == status)
                and (has_contradiction is None or item.has_policy_contradiction == has_contradiction)
                and (district is None or item.district.casefold() == district.strip().casefold())
            ]
        _sort_for_review(packets)
        return packets

    def list_summaries(self) -> list[CaseSummary]:
        with self._lock:
            summaries = [
                CaseSummary(
                    case_id=item.case_id, is_synthetic=item.is_synthetic,
                    created_at_utc=item.created_at_utc, applicant_label=item.applicant_label,
                    district=item.district, review_status=item.review_status,
                    priority_level=item.priority_level,
                    has_policy_contradiction=item.has_policy_contradiction,
                    failed_documents=[check["document_type"] for check in item.ocr_checks
                                      if not check["is_acceptable"]],
                    rule_triggers=item.eligibility_report.review_triggers,
                )
                for item in self._packets.values()
            ]
        _sort_for_review(summaries)
        return summaries

    def get_case(self, case_id: str) -> CasePacket:
        with self._lock:
            return self._packets[case_id].model_copy(deep=True)

    def applicant_update(self, case_id: str, *, mode: ReviewMode,
                         summary: bool = False) -> ApplicantUpdate | ApplicantSummary:
        # Build an allowlisted snapshot. Never copy the audit log into an applicant response.
        with self._lock:
            packet = self._packets[case_id]
            if packet.is_synthetic:
                raise KeyError(case_id)
            latest = packet.audit_log[-1]
            current = ApplicantSummary(
                case_id=case_id, review_mode=mode, review_status=packet.review_status,
                updated_at_utc=latest.timestamp_utc, applicant_message=latest.applicant_message,
                programme_overrides=packet.programme_overrides,
            )
            if summary:
                return current
            report = packet.eligibility_report.model_copy(deep=True)
        return ApplicantUpdate(**current.model_dump(), report=report, citations=programme_citations(report))

    def record_decision(self, case_id: str, req: OfficerDecisionRequest) -> CasePacket:
        with self._lock:
            packet = self._packets[case_id]
            packet.require_current(req.expected_event_id)
            status = _ACTIONS[req.action]
            notes = req.officer_note
            if req.override_programme_code and req.override_status:
                code = req.override_programme_code
                original = next(d.status for d in packet.eligibility_report.decisions
                                if d.programme_code == code)
                previous = packet.programme_overrides.get(code, original)
                notes = f"{code} {previous} → {req.override_status}. {notes}"
                packet.programme_overrides[code] = req.override_status
                packet.officer_override_notes = req.officer_note
            if req.accommodation_notes:
                notes += f" Visit arrangements: {req.accommodation_notes}"
            packet.audit_log.append(AuditEvent(
                event_id=f"{case_id}-{len(packet.audit_log) + 1:03}", timestamp_utc=_utc_now(),
                case_id=case_id, actor_role=req.actor_role, action=req.action,
                previous_status=packet.review_status, new_status=status, notes=notes,
                applicant_message=req.applicant_message or None,
            ))
            packet.review_status = status
            return packet.model_copy(deep=True)
