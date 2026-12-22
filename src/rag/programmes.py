# SPDX-License-Identifier: Apache-2.0
"""Shared policy sources for the citizen result and officer review."""

from copy import deepcopy
from functools import lru_cache
from threading import Lock
from typing import Any

from src.engine.rules import EligibilityReport
from src.rag.pipeline import PolicyCitationRetriever


class SourceUnavailable(RuntimeError):
    """A required record could not be located in the reviewed corpus."""


# Send only public programme terms to the retriever, never applicant details.
_SOURCES = {
    "DAGA": ("msdfs-adult-disability-assistance", "Adult Disability Assistance Grant eligibility"),
    "DAGM": ("msdfs-minor-disability-assistance", "Minor Disability Assistance Grant for children"),
    "PAG": ("msdfs-public-assistance", "Public Assistance Grant household means test"),
    "TATT": ("tatt-assistive-mobile-device", "TATT assistive mobile device TT$900 subsidy"),
    "FORM": ("msdfs-adult-form-discrepancy", "Adult form discrepancy 18+ vs 40+ residency 3 vs 20"),
}
_retrieval_lock = Lock()


@lru_cache(maxsize=1)
def _retriever() -> PolicyCitationRetriever:
    return PolicyCitationRetriever(offline=True)


@lru_cache(maxsize=len(_SOURCES))
def _source(code: str) -> dict[str, Any]:
    record_id, query = _SOURCES[code]
    with _retrieval_lock:
        retriever = _retriever()
        results = retriever.retrieve_citations(query, top_k=retriever.indexed_count)
    for record in results:
        if record["id"] == record_id:
            return record
    raise SourceUnavailable("A programme source is unavailable. Please try again later.")


def programme_citations(
    report: EligibilityReport, *, include_ineligible: bool = False
) -> dict[str, list[dict[str, Any]]]:
    """Return independent copies so a caller cannot alter the public source cache."""
    citations = {}
    for decision in report.decisions:
        code = decision.programme_code
        sources = []
        if include_ineligible or decision.status != "INELIGIBLE" or decision.policy_contradiction_alerts:
            sources.append(_source(code))
        if decision.policy_contradiction_alerts:
            sources.append(_source("FORM"))
        citations[code] = deepcopy(sources)
    return citations
