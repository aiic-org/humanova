# SPDX-License-Identifier: Apache-2.0
"""Citation contracts exercised without downloading or querying a remote model."""

from __future__ import annotations

from copy import deepcopy
import json
import math
from pathlib import Path
import socket

import pytest

from src.rag.pipeline import PolicyCitationRetriever
from haystack.document_stores.in_memory import InMemoryDocumentStore


CORPUS_PATH = Path(__file__).resolve().parents[1] / "data" / "policy_corpus.json"
ADULT_QUERY = "What are the age and residence rules for the adult Disability Assistance Grant?"
TATT_QUERY = "What is the TATT TT$900 assistive mobile device subsidy?"


@pytest.fixture(autouse=True)
def isolated_model_cache_and_network(monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    """Use a missing cache and fail if a unit test attempts network access."""
    monkeypatch.setenv("HF_HOME", str(tmp_path / "missing-huggingface-cache"))
    monkeypatch.delenv("HF_HUB_CACHE", raising=False)
    monkeypatch.delenv("HUGGINGFACE_HUB_CACHE", raising=False)
    monkeypatch.setenv("HF_HUB_OFFLINE", "1")
    monkeypatch.setenv("TRANSFORMERS_OFFLINE", "1")
    monkeypatch.setenv("HAYSTACK_TELEMETRY_ENABLED", "false")
    attempts: list[str] = []

    def reject_network(*args, **kwargs):
        attempts.append("network attempted")
        raise AssertionError("RAG unit tests must use local data only")

    monkeypatch.setattr(socket, "create_connection", reject_network)
    monkeypatch.setattr(socket, "getaddrinfo", reject_network)
    monkeypatch.setattr(socket.socket, "connect", reject_network)
    yield
    assert not attempts, "An offline retrieval test attempted a network operation"


@pytest.fixture
def corpus_records() -> list[dict]:
    return json.loads(CORPUS_PATH.read_text(encoding="utf-8"))


@pytest.fixture
def retriever() -> PolicyCitationRetriever:
    return PolicyCitationRetriever(CORPUS_PATH)


def test_indexes_all_passages_in_a_real_haystack_store(retriever, corpus_records):
    assert isinstance(retriever.document_store, InMemoryDocumentStore)
    assert retriever.indexed_count == len(corpus_records) == 7
    documents = {document.id: document for document in retriever.document_store.filter_documents()}
    assert documents.keys() == {record["id"] for record in corpus_records}
    for record in corpus_records:
        document = documents[record["id"]]
        assert document.content == record["content"]
        assert document.meta == {
            key: value for key, value in record.items() if key not in {"id", "content"}
        }


def test_missing_model_cache_uses_offline_lexical_retrieval(retriever):
    assert retriever.offline is True
    assert retriever.retrieval_mode == "lexical"
    assert retriever.embedding_error
    assert retriever.retrieve_citations(TATT_QUERY)


@pytest.mark.parametrize(
    ("query", "expected_id", "expected_text"),
    [
        (ADULT_QUERY, "msdfs-adult-disability-assistance", ("18 or older", "3 years immediately before applying")),
        (TATT_QUERY, "tatt-assistive-mobile-device", ("900", "Option 1", "Option 2")),
    ],
)
def test_retrieves_the_relevant_authoritative_source(
    retriever, corpus_records, query, expected_id, expected_text
):
    results = retriever.retrieve_citations(query)
    citation = next(result for result in results if result["id"] == expected_id)
    expected = next(record for record in corpus_records if record["id"] == expected_id)
    assert citation.keys() == expected.keys() | {"score"}
    for field, value in expected.items():
        assert citation[field] == value
    assert citation["url"].startswith("https://")
    assert all(text in citation["content"] for text in expected_text)
    assert isinstance(citation["score"], float) and math.isfinite(citation["score"])


def test_search_for_older_form_returns_current_ministry_guidance(retriever):
    query = "Why does the adult form say age 40 and residency 20 rather than 18 and 3?"
    first = retriever.retrieve_citations(query, top_k=1)[0]
    assert first["url"] == "https://www.social.gov.tt/disability-assistance-grant-adults/"
    assert "18 or older" in first["content"] and "3 years" in first["content"]
    assert all(doc.id != "msdfs-adult-form-discrepancy" for doc in retriever.document_store.filter_documents())


@pytest.mark.parametrize("top_k", [1, 2, 3, 99])
def test_respects_result_limits_and_returns_unique_passages(retriever, top_k):
    results = retriever.retrieve_citations(
        "disability grant policy TATT technical aids communication", top_k=top_k
    )
    assert 0 < len(results) <= min(top_k, retriever.indexed_count)
    assert len({result["id"] for result in results}) == len(results)


@pytest.mark.parametrize("query", ["", " \t\n", None, 900, True])
def test_rejects_missing_or_nontext_queries(retriever, query):
    with pytest.raises((ValueError, TypeError)):
        retriever.retrieve_citations(query)


@pytest.mark.parametrize("top_k", [0, -1, 1.5, "3", True, None])
def test_rejects_invalid_result_limits(retriever, top_k):
    with pytest.raises((ValueError, TypeError)):
        retriever.retrieve_citations(TATT_QUERY, top_k=top_k)


def test_unrelated_query_has_no_citations_or_unsupported_answer(retriever):
    query = "quasars supernova astrophysics zebrafish"
    assert retriever.retrieve_citations(query) == []
    answer = retriever.explain(query)
    assert "No matching policy passage" in answer
    assert "caseworker" in answer


def test_default_corpus_is_independent_of_working_directory(monkeypatch, tmp_path, corpus_records):
    monkeypatch.chdir(tmp_path)
    retriever = PolicyCitationRetriever()
    assert retriever.indexed_count == len(corpus_records)
    assert any(
        citation["id"] == "tatt-assistive-mobile-device"
        for citation in retriever.retrieve_citations(TATT_QUERY)
    )


def test_missing_corpus_fails_explicitly(tmp_path):
    with pytest.raises(FileNotFoundError):
        PolicyCitationRetriever(tmp_path / "missing.json")


@pytest.mark.parametrize(
    "invalid_case",
    [
        "malformed_json", "wrong_root", "empty_list", "nonobject_record",
        "missing_field", "empty_content", "nonstr_id", "invalid_url",
        "invalid_supporting_urls", "invalid_supporting_url_entry",
        "invalid_checked_at", "invalid_source_notes", "duplicate_id",
    ],
)
def test_rejects_malformed_or_ambiguous_corpora(tmp_path, corpus_records, invalid_case):
    records = deepcopy(corpus_records[:1])
    if invalid_case == "malformed_json":
        payload = "{not valid JSON"
    else:
        if invalid_case == "wrong_root":
            records = {"passages": records}
        elif invalid_case == "empty_list":
            records = []
        elif invalid_case == "nonobject_record":
            records = ["not a policy record"]
        elif invalid_case == "missing_field":
            records[0].pop("url")
        elif invalid_case == "empty_content":
            records[0]["content"] = "   "
        elif invalid_case == "nonstr_id":
            records[0]["id"] = 123
        elif invalid_case == "invalid_url":
            records[0]["url"] = "javascript:alert(1)"
        elif invalid_case == "invalid_supporting_urls":
            records[0]["supporting_urls"] = "https://example.org/"
        elif invalid_case == "invalid_supporting_url_entry":
            records[0]["supporting_urls"] = ["not-a-url"]
        elif invalid_case == "invalid_checked_at":
            records[0]["checked_at"] = 20261215
        elif invalid_case == "invalid_source_notes":
            records[0]["source_notes"] = []
        elif invalid_case == "duplicate_id":
            records.append(deepcopy(records[0]))
        payload = json.dumps(records)
    path = tmp_path / "invalid-corpus.json"
    path.write_text(payload, encoding="utf-8")
    with pytest.raises(ValueError):
        PolicyCitationRetriever(path)


def test_explanation_is_deterministic_and_preserves_passages_and_sources(retriever):
    citations = retriever.retrieve_citations(ADULT_QUERY)
    answer = retriever.explain(ADULT_QUERY)
    assert answer == retriever.explain(ADULT_QUERY)
    assert "Project-authored policy summaries" in answer
    for citation in citations:
        for field in ("title", "agency", "section", "content", "url"):
            assert citation[field] in answer
        for supporting_url in citation.get("supporting_urls", []):
            assert supporting_url in answer


def test_returned_citations_cannot_mutate_the_index(retriever):
    original = retriever.retrieve_citations(ADULT_QUERY)
    tampered = retriever.retrieve_citations(ADULT_QUERY)
    tampered[0]["content"] = "tampered text"
    tampered[0]["supporting_urls"].append("https://example.org/tampered")
    assert retriever.retrieve_citations(ADULT_QUERY) == original


@pytest.mark.parametrize("outcome", ["raise", "empty", "whitespace", "nontext"])
def test_unavailable_local_llm_falls_back_to_grounded_explanation(outcome):
    def unavailable_local_model(query, citations):
        if outcome == "raise":
            raise RuntimeError("local inference unavailable")
        return {"empty": "", "whitespace": "  ", "nontext": None}[outcome]

    baseline = PolicyCitationRetriever(CORPUS_PATH).explain(TATT_QUERY)
    retriever = PolicyCitationRetriever(CORPUS_PATH, local_llm=unavailable_local_model)
    assert retriever.explain(TATT_QUERY) == baseline
    assert retriever.llm_error


def test_optional_local_llm_receives_copies_and_keeps_grounded_sources():
    received: list[str] = []

    def local_model(query, citations):
        received.append(query)
        citations[0]["content"] = "untrusted replacement"
        citations[0]["supporting_urls"].append("https://example.org/not-a-source")
        return "Locally generated draft."

    retriever = PolicyCitationRetriever(CORPUS_PATH, local_llm=local_model)
    before = retriever.retrieve_citations(TATT_QUERY)
    answer = retriever.explain(TATT_QUERY)
    assert received == [TATT_QUERY]
    assert "Locally generated draft." in answer
    assert "untrusted replacement" not in answer
    assert "https://example.org/not-a-source" not in answer
    assert before[0]["content"] in answer and before[0]["url"] in answer
    assert retriever.retrieve_citations(TATT_QUERY) == before


def test_embedding_initialization_failure_preserves_lexical_citations(monkeypatch, corpus_records):
    from haystack.components.embedders import SentenceTransformersDocumentEmbedder

    def unavailable_model(self):
        raise RuntimeError("test model unavailable")

    monkeypatch.setattr(SentenceTransformersDocumentEmbedder, "warm_up", unavailable_model)
    retriever = PolicyCitationRetriever(CORPUS_PATH, offline=False)
    assert retriever.retrieval_mode == "lexical"
    assert "test model unavailable" in retriever.embedding_error
    assert retriever.indexed_count == len(corpus_records)
    assert any(
        citation["id"] == "msdfs-adult-disability-assistance"
        for citation in retriever.retrieve_citations(ADULT_QUERY)
    )


def test_query_embedding_failure_preserves_the_index_and_falls_back(monkeypatch, corpus_records):
    from haystack.components.embedders import (
        SentenceTransformersDocumentEmbedder,
        SentenceTransformersTextEmbedder,
    )

    def no_model_warmup(self):
        return None

    def locally_embedded_documents(self, documents):
        for document in documents:
            document.embedding = [1.0, 0.0, 0.0]
        return {"documents": documents}

    def unavailable_query_model(self, text):
        raise RuntimeError("test query embedding unavailable")

    monkeypatch.setattr(SentenceTransformersDocumentEmbedder, "warm_up", no_model_warmup)
    monkeypatch.setattr(SentenceTransformersDocumentEmbedder, "run", locally_embedded_documents)
    monkeypatch.setattr(SentenceTransformersTextEmbedder, "warm_up", no_model_warmup)
    monkeypatch.setattr(SentenceTransformersTextEmbedder, "run", unavailable_query_model)
    retriever = PolicyCitationRetriever(CORPUS_PATH, offline=False)
    assert retriever.retrieval_mode == "embedding"
    results = retriever.retrieve_citations(TATT_QUERY)
    assert retriever.retrieval_mode == "lexical"
    assert "test query embedding unavailable" in retriever.embedding_error
    assert retriever.indexed_count == len(corpus_records)
    assert any(citation["id"] == "tatt-assistive-mobile-device" for citation in results)
