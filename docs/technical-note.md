# Technical Note

**Status: design scaffold.** This document describes intended behavior for AIIC Hackathon 2026–2027, Track 01: Inclusion. The module files are placeholders; there is no working eligibility engine, retrieval pipeline, OCR service, caseworker dashboard, or application interface.

## Intended scope

The planned co-pilot supports navigation of Trinidad and Tobago social assistance information and TATT assistive-device pathways. It should help people understand relevant information and prepare questions for a caseworker. It must not approve or reject applications or present generated guidance as an official decision.

## Module responsibilities

| File | Intended responsibility | Work still required |
| --- | --- | --- |
| `src/engine/rules.py` | Evaluate explicit, reviewed navigation rules. | Obtain authoritative rules, record effective dates, define inputs and outcomes, and validate boundary cases with domain reviewers. |
| `src/rag/pipeline.py` | Retrieve source passages and attach citations to draft guidance. | Select permitted sources, implement ingestion and retrieval, track source versions, and define evidence and abstention behavior. |
| `src/ocr/validator.py` | Validate and flag extracted document fields. | Define field schemas, confidence handling, correction workflows, and the boundary between extraction and validation. |
| `src/caseworker/dashboard.py` | Present a draft case summary for human review. | Design review states, corrections, audit records, and access controls before processing personal information. |
| `src/ui/app.py` | Provide the accessible application entry point. | Implement the interface and service routes, then test them with keyboard users and assistive technologies. |
| `data/synthetic_generator.py` | Produce artificial development examples. | Define a synthetic schema and generator, label all examples, and avoid copying applicant records. |

`tests/test_rules.py` and `tests/test_ocr.py` reserve space for domain tests. They do not yet validate policy or OCR behavior. `tests/test_environment.py` checks dependency imports only.

## Proposed data flow

1. Collect a minimal user question or explicitly consented document input.
2. If a document is involved, extract candidate fields with an OCR component that is still to be selected. Validation must preserve uncertainty and never silently treat extracted text as verified fact.
3. Retrieve relevant passages from a reviewed, versioned source collection. Retain source URLs, retrieval dates, and any known effective dates.
4. Apply only approved navigation rules to confirmed inputs. Missing or conflicting evidence should lead to clarification or referral.
5. Prepare a draft response with citations, uncertainty, and clear next steps.
6. Let the user and caseworker inspect evidence, correct fields, and review consequential guidance before acting.

This flow is a design proposal. No ingestion, external model connection, upload handling, or persistent case store is configured by this scaffold.

## Source and rule controls to implement

- Maintain a source register with provenance, permissions, owner, review date, and freshness checks.
- Separate official source text from project interpretations and AI-generated summaries.
- Require domain review before introducing eligibility conditions, thresholds, document requirements, or deadlines.
- Version rule changes and test missing inputs, conflicting sources, and dates at policy boundaries.
- Treat retrieved content and uploaded documents as untrusted input; they must not override application instructions or authorize actions.
- Establish when guidance must be withheld and routed to a qualified human reviewer.

## Development and evaluation plan

Start with synthetic records and a small reviewed source set. Implement deterministic rule tests and OCR validation tests before integrating a model or real case information. Evaluate citation support, unsupported claims, source freshness, extraction mistakes, correction paths, and referral behavior.

The intended interface targets WCAG 2.2 Level AA. Include keyboard, screen-reader, contrast, reflow, focus, and understandable-error checks, with feedback from people with disabilities. No accessibility conformance is claimed for this scaffold or draft PDF.

The empty `.agents/mcp_config.json` configuration contains no active servers. Any future connector needs explicit configuration, appropriate permissions, and a defined data-handling purpose.

See [responsible-ai.md](responsible-ai.md) for the proposed safeguards and [README.md](../README.md) for local setup and dependency attribution.
