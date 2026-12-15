# Responsible AI

**Status: Phase 2 prototype safeguards and remaining requirements.** The rule engine and local citation retriever are implemented. Applicant-facing interfaces, OCR, caseworker review and data-management controls still need implementation and evaluation.

## Purpose and accountable decisions

Support access to social-assistance information and assistive-device navigation in Trinidad and Tobago. This independent project claims no government or TATT affiliation or endorsement.

The deterministic engine's `ELIGIBLE`, `CONDITIONALLY_ELIGIBLE` and `INELIGIBLE` labels describe modeled pre-assessment outcomes. They do not award or refuse benefits, replace a Local Board decision, or prove an applicant's legal entitlement. Display the reasons, missing requirements and review triggers whenever results are presented.

A newly identified DAGA/DAGM route can produce a preliminary TATT referral without a duplicate medical report. TATT must still establish actual receipt of a qualifying disability grant and approve the subsidy. Unknown facts must remain visible for review.

## Evidence, conflict and uncertainty

The policy corpus contains eight project-authored factual summaries with official URLs, supporting sources, source notes and checks dated 2026-12-15. Retrieval preserves those summaries verbatim; it does not present them as verbatim government quotations. Underlying publications retain their own rights.

The adult webpage and linked application form publish conflicting age/residency criteria. The engine raises that conflict for caseworker review; no verified official declaration establishes that the form is erroneous. The 90-day processing figure is historical Ministry service guidance, not a promised deadline.

Review sources for changes before consequential use. Keep programme interpretations versioned and distinguish current guidance, historical information, prototype assumptions and official decisions. A retrieval score is a relevance ranking, not evidence that an answer or eligibility result is correct.

The shared profile does not establish programme-specific medical certification, inability to earn, guardian eligibility, permanent residence, another child's similar-benefit amount, an official Means Test or actual grant receipt. These limits must be resolved through suitable evidence and human review before an award or referral is acted on.

## Local processing and optional models

The engine makes no file, network or model calls. Citation retrieval disables Haystack/Hugging Face telemetry and defaults to cache-only CPU embeddings, falling back to lexical search without a model download. Explicit `offline=False` permits a public model download; no proprietary key or paid inference service is configured.

An optional local-model callable can add a labeled draft explanation. The original corpus summaries and source links remain included, and failures fall back to the extractive response. Such a draft can still contain unsupported statements; inspect it against the source block. The caller must keep that optional hook local and review any model's license and data handling.

Treat retrieved text, uploaded documents and model output as untrusted data. They must not authorize actions or override application instructions.

## Privacy and synthetic data

Use fictional examples during development. `data/synthetic_generator.py` remains a placeholder; current tests use synthetic profile fixtures. Do not copy applicant records into demonstrations or tests.

Before handling real information, define the minimum fields, consent, access roles, secure handling, retention/deletion rules, correction mechanisms and incident response. Do not expose identification documents, medical information, applicant records or credentials in source control, logs, telemetry, model caches or demonstrations.

The in-memory document store holds the policy corpus; this does not prove that a future document-upload pipeline is transient or that an optional model retains no data. OCR retention controls and applicant-data workflows remain to be built and evaluated.

## Inclusion and accessibility

The planned interface targets WCAG 2.2 AA. Implement clear language, semantic structure, labeled controls, accessible errors, keyboard operation, visible focus, text alternatives, and layouts that support resizing and reflow. Add manual keyboard and screen-reader testing alongside automated checks.

Include people with disabilities and relevant community representatives in evaluation. Check whether limited connectivity, missing documents, language differences, communication needs or uncertain data create avoidable barriers. Provide human assistance and a correction path.

No accessibility conformance has been established for the prototype or its Phase 1 draft PDF.

## Evaluation before applicant use

Review the rule personas and boundaries with qualified domain reviewers, including source conflicts and missing evidence. Test whether citations support the guidance, stale sources are identified, unsupported answers are withheld, and review triggers reach an accountable person.

Complete OCR-error correction, privacy controls, connector permissions, access restrictions and caseworker sign-off before expanding to real cases. Passing unit tests does not establish effectiveness, fairness, legal compliance or accessibility.

See [technical-note.md](technical-note.md) for contracts and limitations, and [README.md](../README.md) for setup, examples and attribution.
