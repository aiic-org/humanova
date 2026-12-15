# SPDX-License-Identifier: Apache-2.0
"""Retrieve attributed policy summaries using local CPU embeddings or lexical search.

The corpus contains project-authored summaries, not verbatim government quotations.
Offline operation never downloads a model. An optional caller-provided local model
may add a draft explanation, but the original source summaries are always included.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Callable
from copy import deepcopy
import json
import math
import os
from pathlib import Path
import re
from typing import Any
from urllib.parse import urlparse


_PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CORPUS_PATH = _PROJECT_ROOT / "data" / "policy_corpus.json"
DEFAULT_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"

# Configure local caches before Haystack or its optional neural backends import.
os.environ["HAYSTACK_TELEMETRY_ENABLED"] = "false"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"
os.environ.setdefault("HF_HOME", str(_PROJECT_ROOT / ".cache" / "huggingface"))

from haystack import Document  # noqa: E402
from haystack.document_stores.in_memory import InMemoryDocumentStore  # noqa: E402


LocalLLMHook = Callable[[str, list[dict[str, Any]]], str]
_REQUIRED_FIELDS = {"id", "title", "agency", "section", "url", "content"}
_STOP_WORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "can", "do", "does",
    "for", "from", "how", "i", "in", "is", "it", "me", "my", "of", "on",
    "or", "please", "s", "the", "this", "to", "what", "when", "where",
    "which", "who", "with", "would",
}


def _tokens(text: str) -> set[str]:
    """Normalize search terms without changing the source text returned to callers."""
    text = re.sub(r"(?<=\d),(?=\d)", "", text.casefold())
    text = re.sub(r"(?<=[a-z])(?=\d)|(?<=\d)(?=[a-z])", " ", text)
    return set(re.findall(r"[a-z0-9]+", text)) - _STOP_WORDS


def _valid_url(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


class PolicyCitationRetriever:
    """Index local policy records and return their unchanged text and metadata.

    ``offline=True`` uses an already cached MiniLM model on the CPU when available.
    Otherwise it uses deterministic lexical retrieval without importing neural
    libraries or contacting a service. Set ``offline=False`` explicitly to permit
    a public model download into the configured Hugging Face cache.

    ``local_llm`` is an optional local callable accepting ``(query, citations)``.
    It must perform local inference; this module supplies no remote LLM client.
    """

    def __init__(
        self,
        corpus_path: str | Path | None = None,
        *,
        offline: bool = True,
        local_llm: LocalLLMHook | None = None,
        model_name: str = DEFAULT_MODEL_NAME,
    ) -> None:
        if not isinstance(offline, bool):
            raise TypeError("offline must be a boolean")
        if not isinstance(model_name, str) or not model_name.strip():
            raise ValueError("model_name must be a non-empty string")
        if local_llm is not None and not callable(local_llm):
            raise TypeError("local_llm must be a callable or None")

        self.corpus_path = Path(corpus_path or DEFAULT_CORPUS_PATH).resolve()
        self.offline = offline
        self.model_name = model_name
        self.local_llm = local_llm
        self.retrieval_mode = "lexical"
        self.embedding_error: str | None = None
        self.llm_error: str | None = None
        self._text_embedder: Any = None
        self._embedding_retriever: Any = None
        self._records = self._load_records(self.corpus_path)
        self._records_by_id = {record["id"]: record for record in self._records}
        self.document_store = InMemoryDocumentStore(
            embedding_similarity_function="cosine"
        )

        documents = self._make_documents()
        if not self.offline or self._model_is_cached():
            try:
                documents = self._initialize_embeddings(documents)
                self.retrieval_mode = "embedding"
            except Exception as error:
                # A missing or incompatible optional model must not block citations.
                self.embedding_error = f"{type(error).__name__}: {error}"
                self._text_embedder = None
                self._embedding_retriever = None
                documents = self._make_documents()
        else:
            self.embedding_error = "Model is not cached; offline lexical retrieval is active."

        self.document_store.write_documents(documents)
        self._search_terms: dict[str, list[set[str]]] = {}
        self._document_frequencies: Counter[str] = Counter()
        for record in self._records:
            groups = [
                _tokens(record["title"]),
                _tokens(record["section"]),
                _tokens(record["content"]),
                _tokens(record["agency"] + " " + record.get("source_notes", "")),
            ]
            self._search_terms[record["id"]] = groups
            self._document_frequencies.update(set().union(*groups))

    @property
    def indexed_count(self) -> int:
        """Return the number of policy passages held in the Haystack store."""
        return self.document_store.count_documents()

    @staticmethod
    def _load_records(path: Path) -> list[dict[str, Any]]:
        try:
            records = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            raise ValueError(f"Invalid policy corpus JSON in {path}: {error.msg}") from error
        if not isinstance(records, list) or not records:
            raise ValueError("Policy corpus must be a non-empty JSON list")
        ids: set[str] = set()
        for index, record in enumerate(records):
            if not isinstance(record, dict):
                raise ValueError(f"Policy record {index} must be an object")
            missing = _REQUIRED_FIELDS - record.keys()
            if missing:
                raise ValueError(f"Policy record {index} is missing: {', '.join(sorted(missing))}")
            for field in _REQUIRED_FIELDS:
                if not isinstance(record[field], str) or not record[field].strip():
                    raise ValueError(f"Policy record {index} field {field} must be a non-empty string")
            if record["id"] in ids:
                raise ValueError(f"Duplicate policy id: {record['id']}")
            if not _valid_url(record["url"]):
                raise ValueError(f"Policy record {index} has an invalid source URL")
            if "supporting_urls" in record:
                supporting = record["supporting_urls"]
                if not isinstance(supporting, list) or not all(_valid_url(url) for url in supporting):
                    raise ValueError(f"Policy record {index} has invalid supporting_urls")
            for field in ("checked_at", "source_notes"):
                if field in record and not isinstance(record[field], str):
                    raise ValueError(f"Policy record {index} field {field} must be a string")
            ids.add(record["id"])
        return deepcopy(records)

    def _make_documents(self) -> list[Document]:
        return [
            Document(
                id=record["id"],
                content=record["content"],
                meta=deepcopy({key: value for key, value in record.items() if key not in {"id", "content"}}),
            )
            for record in self._records
        ]

    def _model_is_cached(self) -> bool:
        if Path(self.model_name).expanduser().is_dir():
            return True
        cache = Path(
            os.environ.get("HF_HUB_CACHE")
            or os.environ.get("HUGGINGFACE_HUB_CACHE")
            or str(Path(os.environ["HF_HOME"]) / "hub")
        ).expanduser()
        snapshots = cache / ("models--" + self.model_name.replace("/", "--")) / "snapshots"
        return snapshots.is_dir() and any(
            snapshot.is_dir() and (snapshot / "config.json").is_file()
            for snapshot in snapshots.iterdir()
        )

    def _initialize_embeddings(self, documents: list[Document]) -> list[Document]:
        # Imports are intentionally lazy so the ordinary offline path stays small.
        from haystack.components.embedders import (
            SentenceTransformersDocumentEmbedder,
            SentenceTransformersTextEmbedder,
        )
        from haystack.components.retrievers.in_memory import InMemoryEmbeddingRetriever
        from haystack.utils import ComponentDevice

        options = {
            "model": self.model_name,
            "device": ComponentDevice.from_str("cpu"),
            "token": None,
            "progress_bar": False,
            "normalize_embeddings": True,
            "trust_remote_code": False,
            "local_files_only": self.offline,
            "model_kwargs": {"use_safetensors": True},
        }
        document_embedder = SentenceTransformersDocumentEmbedder(
            **options, meta_fields_to_embed=["title", "section"]
        )
        document_embedder.warm_up()
        embedded_documents = document_embedder.run(documents=documents)["documents"]
        self._text_embedder = SentenceTransformersTextEmbedder(**options)
        self._text_embedder.warm_up()
        self._embedding_retriever = InMemoryEmbeddingRetriever(
            document_store=self.document_store, top_k=3
        )
        return embedded_documents

    @staticmethod
    def _validate_query(query: str, top_k: int) -> str:
        if not isinstance(query, str) or not query.strip():
            raise ValueError("query must be a non-empty string")
        if type(top_k) is not int or top_k <= 0:
            raise ValueError("top_k must be a positive integer")
        return query.strip()

    def _citation(self, record_id: str, score: float) -> dict[str, Any]:
        # Return the corpus record, never a paraphrase produced by an embedder/model.
        citation = deepcopy(self._records_by_id[record_id])
        citation["score"] = round(float(score), 6)
        return citation

    def _lexical_citations(self, query: str, top_k: int) -> list[dict[str, Any]]:
        terms = sorted(_tokens(query))
        scored: list[tuple[float, int, str]] = []
        for index, record in enumerate(self._records):
            groups = self._search_terms[record["id"]]
            score = 0.0
            for term in terms:
                frequency = self._document_frequencies[term]
                if not frequency:
                    continue
                rarity = math.log(1 + (len(self._records) + 0.5) / (frequency + 0.5))
                numeric_weight = 3.0 if term.isdigit() else 1.0
                field_weight = sum(
                    weight for group, weight in zip(groups, (2.5, 1.5, 1.0, 0.5)) if term in group
                )
                score += rarity * numeric_weight * field_weight
            if score > 0:
                scored.append((score, index, record["id"]))
        scored.sort(key=lambda item: (-item[0], item[1]))
        return [self._citation(record_id, score) for score, _, record_id in scored[:top_k]]

    def retrieve_citations(self, query: str, top_k: int = 3) -> list[dict[str, Any]]:
        """Return up to ``top_k`` relevant original corpus records with source URLs."""
        query = self._validate_query(query, top_k)
        if self.retrieval_mode == "embedding":
            try:
                embedding = self._text_embedder.run(text=query)["embedding"]
                documents = self._embedding_retriever.run(
                    query_embedding=embedding, top_k=min(top_k, self.indexed_count)
                )["documents"]
                return [self._citation(document.id, document.score or 0.0) for document in documents]
            except Exception as error:
                self.embedding_error = f"{type(error).__name__}: {error}"
                self.retrieval_mode = "lexical"
        return self._lexical_citations(query, top_k)

    def explain(self, query: str, top_k: int = 3) -> str:
        """Build a sourced plain-language response, with an optional local draft."""
        citations = self.retrieve_citations(query, top_k=top_k)
        if not citations:
            return "No matching policy passage was found in the local corpus. Ask a caseworker to verify the relevant policy."

        sections = ["Project-authored policy summaries (not verbatim government quotations):"]
        for index, citation in enumerate(citations, start=1):
            lines = [
                f"[{index}] {citation['title']}",
                f"Agency: {citation['agency']} | Section: {citation['section']}",
                citation["content"],
                f"Source: {citation['url']}",
            ]
            lines.extend(f"Supporting source: {url}" for url in citation.get("supporting_urls", []))
            if citation.get("checked_at"):
                lines.append(f"Source checked: {citation['checked_at']}")
            if citation.get("source_notes"):
                lines.append(f"Source notes: {citation['source_notes']}")
            sections.append("\n".join(lines))
        extractive = "\n\n".join(sections)
        self.llm_error = None
        if self.local_llm is not None:
            try:
                draft = self.local_llm(query, deepcopy(citations))
                if not isinstance(draft, str) or not draft.strip():
                    raise ValueError("Local model returned no text")
                return f"Optional local-model draft:\n{draft.strip()}\n\n{extractive}"
            except Exception as error:
                self.llm_error = f"{type(error).__name__}: {error}"
        return extractive
