# Technical Note

**Status: Phase 2 Python prototype.** Deterministic pre-assessment, an attributed policy corpus and local citation retrieval are implemented. This note describes the code and its remaining limits for AIIC Hackathon 2026–2027, Track 01: Inclusion.

## Implemented components

| Component | Current behavior | Remaining work |
| --- | --- | --- |
| `src/engine/rules.py` | Strict Pydantic profiles and four deterministic programme decisions, with reasons and review triggers. | Domain validation, richer evidence fields, versioned policy updates and officer workflow integration. |
| `data/policy_corpus.json` | Eight project-authored summaries with official URLs, sections, supporting sources, check dates and source notes. | Maintain freshness and review changes before real use. |
| `src/rag/pipeline.py` | Haystack in-memory indexing, cached CPU MiniLM embeddings, lexical fallback and attributed extractive explanations. | Broader retrieval evaluation and reviewed source expansion. |
| `src/ocr/validator.py` | Documented placeholder. | Extraction, field schemas, confidence handling and correction workflows. |
| `src/caseworker/dashboard.py` | Documented placeholder. | Officer review states, access controls and audit records. |
| `src/ui/app.py` | Documented placeholder. | Accessible intake and interface implementation. |
| `data/synthetic_generator.py` | Documented placeholder. | Reproducible fictional records and evaluation datasets. |

`docs/solution-brief.pdf` is the Phase 1 concept draft. It has not been regenerated for Phase 2 and makes no accessibility-conformance claim.

## Rule engine contract

`evaluate_eligibility(ApplicantProfile) -> EligibilityReport` is a pure function without file, network or language-model calls. Models reject unknown fields, coercion of strict input types, negative quantities and non-finite numbers. Every report contains DAGA, DAGM, PAG and TATT decisions.

`ELIGIBLE` means all modeled checks pass; `CONDITIONALLY_ELIGIBLE` identifies missing modeled requirements; `INELIGIBLE` identifies a failed modeled condition. These are pre-assessment labels, not official decisions. Amounts are indicative published values: adult DAG TT$2,000 monthly; minor DAG TT$1,500 monthly; Public Assistance household rates; and TATT up to TT$900 once per qualifying redemption.

The engine applies the adult webpage's 18+/3-year criteria, checks income at or below TT$12,000 and the six-month absence rule, and recognizes the declared medical-treatment exception. It raises review alerts for adults affected by the published 40+/20-year form discrepancy. A Local Board must still assess the application.

Minor checks use age under 18 and the declared permanent/severe condition. Public Assistance uses declared household inadequacy plus an adult disability or caregiver route; an official Means Test and qualifying-category review remain required. A child applicant needs an adult custodian's application.

TATT Option 1 recognizes a declared existing disability grant or creates a preliminary referral for a profile passing DAGA/DAGM checks. It does not ask for a duplicate medical report. New eligibility does not prove grant receipt: TATT must confirm receipt before approval. Option 2 requires visual/hearing impairment and a named qualifying existing grant, with medical evidence. The modeled cooldown is four years; `years_since_last_tatt_device=None` means no previous redemption.

## Input and decision limits

- The shared medical flag cannot distinguish a GMO report from a paediatric report or establish inability to earn.
- The combined permanent/severe flag is a prototype declaration; it is not a clinical assessment or a separate measurement of each programme's criteria.
- The profile lacks guardian age/legal status, confirmation of permanent residence, and amounts paid under similar child benefits. These published requirements need caseworker verification.
- The citizenship/residency flag does not independently establish current physical residence for TATT.
- `household_income_inadequate` is a declaration, not a completed official Means Test.
- `existing_grants` records names supplied by the caller. Accepted aliases do not establish actual receipt, payment amounts or continued entitlement.

Review triggers expose these gaps. The limited model must be extended and reviewed before consequential use with applicants.

## Corpus provenance and corrections

The corpus contains eight summaries: adult DAG, the adult form discrepancy, minor DAG, Public Assistance, TATT, and three themes from the 2019 National Policy on Persons with Disabilities. Every record has `id`, `title`, `agency`, `section`, `url`, `content`, `supporting_urls`, `checked_at` and `source_notes`. Checks are dated 2026-12-15, not a guarantee that the sources remain current.

- The [adult programme webpage](https://www.social.gov.tt/disability-assistance-grant-adults/) provides the main criteria. The [2023 Ministry guide, page 6](https://social.gov.tt/wp-content/uploads/2023/09/Guide-for-Social-Services-PART-1-2023.pdf#page=6) supports the medical-treatment exception and TT$2,000 amount.
- The [currently linked adult form, PDF page 2](https://www.social.gov.tt/wp-content/uploads/2025/10/Disability-Assistance-Grant-Application-Form-AdultsV2-1.pdf#page=2) uses 40 years/20 years. Its filename differs from the supplied Adults-v2.pdf shorthand. The discrepancy is verified; a formal official finding of error has not been verified.
- The [older social-assistance brochure](https://www.social.gov.tt/wp-content/uploads/2020/10/Social-Assistance-Grants.pdf#page=1) supplies the historical 90-day service guidance. It does not establish a current guaranteed deadline.
- The [minor programme page](https://www.social.gov.tt/disability-assistance-grant-minors/) includes guardian and similar-benefit requirements beyond the prototype's input fields.
- The [Public Assistance page](https://www.social.gov.tt/public-assistance-grant/) supplies categories and rates; the [2023 guide, page 17](https://social.gov.tt/wp-content/uploads/2023/09/Guide-for-Social-Services-PART-1-2023.pdf#page=17) confirms means testing.
- The [TATT initiative page](https://tatt.org.tt/universal-service/persons-with-disabilities-initiative/) and its [2025 implementation plan](https://tatt.org.tt/wp-content/uploads/2025/10/Universal-Service-Initiative-for-PwDs-Implementation-Plan-Jan-2025.pdf) support the subsidy, application routes and four-year reapplication period. Remote application does not imply home delivery of the device.
- In the [2019 National Policy](https://www.social.gov.tt/wp-content/uploads/2020/10/National-Policy-of-Persons-with-Disabailities-April-25-2019-1.pdf), technical aids appear on printed page 20/PDF page 30. Information and communication starts on printed page 19; social protection appears on printed pages 10 and 41.

These are attributed factual summaries written by the project. Extractive output quotes the corpus unchanged; it does not quote the government text verbatim or relicense the underlying publications.

## Retrieval and explanation contract

`PolicyCitationRetriever(corpus_path=None, *, offline=True, local_llm=None, model_name='sentence-transformers/all-MiniLM-L6-v2')` validates and indexes the local corpus independently of the current working directory.

The embedding path uses Haystack `SentenceTransformersDocumentEmbedder`, `SentenceTransformersTextEmbedder`, `InMemoryEmbeddingRetriever` and `InMemoryDocumentStore`, with CPU execution and safetensors. The default offline mode only reads a configured local model or cache. Missing or incompatible weights activate deterministic lexical ranking; query-time embedding failures also fall back.

Set `offline=False` explicitly to permit a public model download. No paid inference endpoint or API key is configured. The default Hugging Face cache is project-local `.cache/huggingface/`; existing cache settings are respected. The MiniLM [model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) declares Apache-2.0. The locally validated snapshot is `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`; the API's model-name default is not a revision pin.

`retrieve_citations(query, top_k=3)` returns original corpus records with a ranking `score`. Metadata, supporting URLs and source notes are preserved. The score expresses ranking, not a calibrated eligibility or factual-confidence measure. `indexed_count`, `retrieval_mode` and `embedding_error` expose indexing and fallback state.

`explain(query, top_k=3)` assembles titles, agencies, sections, unchanged summaries and source links. An optional caller-supplied `local_llm(query, citations)` may add a labeled draft, but the original citation block remains present. Empty or failing hooks return the extractive response; `llm_error` records the failure. No local generative model is bundled, and the caller remains responsible for keeping its hook local and reviewing its output.

## Verification and next phases

`tests/test_rules.py` covers required personas and statutory boundary cases. `tests/test_rag.py` covers corpus indexing, source fidelity, retrieval and fallback behavior. `tests/test_environment.py` checks imports; `tests/test_ocr.py` remains a placeholder. Run `pytest -v`, or `env -u LC_ALL pytest -v` on the affected macOS/Anaconda runner. Passing tests establish the tested code behavior, not legal validation or 100% coverage.

The Phase 2 suite completed with **126 passed, zero failed and zero skipped** in 10.30 seconds. `pip check` reported no broken requirements. A separate real CPU integration check indexed all eight records and returned the expected adult-form and TATT citations while socket connections were blocked and Hugging Face/Transformers offline settings were enabled.

Next steps are domain review of modeled rules, expansion of missing evidence fields, a reviewed source-update process, transient OCR, accessible intake, and caseworker correction/sign-off. The interface target remains WCAG 2.2 AA, with manual assistive-technology testing still to be performed.

The MCP configuration defines an optional filesystem-server command and preferences. The project does not launch it, and configuration support depends on the agent host.

See [responsible-ai.md](responsible-ai.md) for safeguards and [README.md](../README.md) for examples, setup and attribution.
