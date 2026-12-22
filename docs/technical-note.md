# Technical Note

**Phase 4 prototype for AIIC Hackathon 2026–2027, Track 01, Inclusion.** Humanova processes eligibility answers and document photos in memory. People can submit a limited summary for human review. Development, test and demonstration records are synthetic.

## Implemented components

| Component | Current behavior | Remaining work |
| --- | --- | --- |
| `src/engine/rules.py` | Strict Pydantic profiles and four deterministic programme decisions, with reasons and review triggers. | Domain validation, richer evidence fields, versioned policy updates and officer workflow integration. |
| `data/policy_corpus.json` | Eight project-authored summaries with official URLs, sections, supporting sources, check dates and source notes. | Maintain freshness and review changes before real use. |
| `src/rag/pipeline.py` | Haystack in-memory indexing, cached CPU MiniLM embeddings, lexical fallback and attributed extractive explanations. | Broader retrieval evaluation and reviewed source expansion. |
| `src/ocr/validator.py` | In-memory photo quality, required wording and optional name checks for four document types. | Evaluate error rates and provide officer correction workflows. |
| `src/caseworker/dashboard.py` | In-memory priority queue, officer review states, separate programme overrides and frozen audit entries. | Protected audit retention and correction procedures. |
| `src/ui/review.py` | Separate browser sessions for local use or a shared queue protected by reviewer keys. | Individual staff accounts and access by case assignment. |
| `src/ui/app.py` | FastAPI endpoints, privacy controls and static assets. | Deployment review and load testing. |
| `src/ui/static/` | Eligibility and document flows with keyboard navigation, text sizing, high contrast, Easy Read, optional speech and an offline form. | Test with screen readers and people using assistive technology. |
| `data/synthetic_generator.py` | Ten reproducible fictitious profiles and four stamped sample PNGs. | Broaden evaluation across document layouts and supported scenarios. |

`docs/solution-brief.pdf` remains the Phase 1 concept draft.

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

## Browser and API

FastAPI serves the citizen page at `/`, the portal at `/caseworker`, assets at `/static` and a root-scoped service worker at `/sw.js`. The worker caches the public citizen interface, including the two camera modules. Both citizen tabs can open offline after the first successful installation. A reload clears form data. Checks and case review require a connection to the server. The worker ignores queries, API calls and submissions. API responses carry `Cache-Control: no-store`.

- `POST /api/evaluate` accepts an `ApplicantProfile` as JSON. The response contains the eligibility `report`, `citations` keyed by programme code and `review_mode` to explain who can see a submitted summary. The request does not create a case. The service uses fixed public queries and checks source IDs for possible and conditional matches. An adult-form alert adds both the programme page and the conflicting form, even if another condition rules out the grant.
- `POST /api/validate-document` accepts multipart fields `file`, `document_type` and an optional `expected_applicant_name` of up to 160 characters. The response is a `DocumentValidationResult` with quality measurements, fixed field labels, optional name agreement and advice. It contains no recognized text, original filename or submitted name.

The upload route uses a bounded in-memory buffer in place of Starlette’s default spooled file. It counts streamed bytes even without a content length, allowing up to 10 MiB for the image and 16 KiB more for the other fields and multipart structure. It rejects duplicate fields and incomplete uploads. FastAPI, Starlette and python-multipart versions are pinned because the route uses parser internals. Recheck the no-spooling test before upgrading them.

### Speech and camera

Activating a microphone button immediately starts a single en-TT recognition attempt. Pressing the button again or Escape stops it. An inline hint explains that the browser may process speech remotely. Browser and operating system permission controls apply. The app parses the transcript in the browser and puts the recognized answer into the form. It has no audio upload endpoint.

The citizen interface builds narration from question labels, hints, options and review guidance. It leaves out form values, filenames and disclosure controls. Speech-only formatting expands local terms, currency and age thresholds. The app sends one sentence at a time to the [browser’s speech queue](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/speak). After each sentence finishes, it waits 250 ms before the next sentence, 450 ms after a question and 650 ms between sections. Only the longest applicable pause is used. Changing steps or stopping playback cancels both speech and any pending pause.

For each sentence or camera direction, the app looks for Samantha (en-US) in the browser’s current voice list and sets the speech rate to 0.7. If Samantha is unavailable, the app keeps the text on screen and skips audio playback. Microphone input still uses en-TT.

Each citizen programme heading contains the programme name and decision. If a submission fails while the user is still waiting, focus returns to the control needed to retry. The error is part of that control’s accessible description. The document form clears the file and optional name on failure and announces how to try again.

The optional guided camera samples a small preview in memory every 300 milliseconds. It estimates a bright rectangle against a dark surface and gives spoken or screen-reader directions. Automatic capture needs about 1.8 seconds of stable page bounds. A manual shutter is also available. The camera stops after capture, cancellation, leaving the view, hiding the page or a two-minute timeout. The selected JPEG follows the same validation and explicit submission path as a file upload. Glare, a patterned background or a low-contrast document can lead to poor framing. The server still checks photo quality.

## Document screening

The reader accepts one still JPEG, PNG or WebP of at most 16 million pixels. Pillow decodes it in memory. A side shorter than 500 pixels or grayscale Laplacian variance below 85 triggers photo advice and skips OCR. This avoids reporting missing paperwork based on an unreadable photo.

RapidOCR runs the bundled standard PP-OCR models locally. The validator looks for practitioner, disability and sign-off wording on a medical certificate, birth registration and name/date labels on a birth certificate, identification wording and a possible registration number on a national ID, or account, institution and holder wording on a bank passbook. A run of 6–15 digits is only a candidate number. The optional name check looks for all normalized tokens or the joined name. A null result means the comparison did not run.

The app wipes its mutable upload and pixel buffers during cleanup and releases references. Python strings, third-party libraries and operating-system memory are outside that erasure guarantee. See [privacy limits](responsible-ai.md#privacy-and-synthetic-data).

## Caseworker review

Run one server process. Each process has its own queues, which clear on restart. Each case starts in `PENDING_REVIEW` with a creation event. A lock protects reference assignment, reads, updates and history. The API returns independent copies.

With no reviewer keys configured, local review starts with [ten fictional examples](../data/README.md) beginning at `SYNTH-CASE-001`. The first submission or decision creates a private queue for that browser and sets the `humanova_review` session cookie. It has path `/api/cases`, `HttpOnly`, `SameSite=Strict` and, over HTTPS, `Secure`. Other sessions cannot open the submitted cases or see decisions on examples. Roles are selected in the portal. Clear the session explicitly on shared devices. Closing a tab does not delete server data.

Setting either reviewer key at startup enables [staff review](../README.md#human-review) with a single empty queue. Reading cases or recording a decision requires `Authorization: Bearer <key>`. The portal keeps the key in page memory. The server sends the assigned role in `X-Reviewer-Role` on successful reads and decisions. Missing or invalid credentials return HTTP 401. Using a different role returns HTTP 403. Staff members with a valid key can access all submissions.

Only bundled examples receive synthetic labels and references. New submissions get a random `CASE-` reference and generic label. The server ignores caller-supplied labels and synthetic flags for these cases. The summary omits the submitted profile and disability category. The document check is excluded by default. If selected, only fixed check flags and missing field labels enter the case, never photos or recognized text.

| Request | Behavior |
| --- | --- |
| `GET /api/review-mode` | Returns the current `mode` (`local` or `staff`) without exposing keys or cases. |
| `POST /api/cases` | Accepts an eligibility profile and optional district, document check summaries and visit accommodations. Pass the evaluation’s `review_mode` in `X-Review-Mode`. Omission defaults to local. A mode mismatch returns HTTP 409. The server recomputes the report and returns the created packet with HTTP 201. No staff key is needed to submit. |
| `DELETE /api/cases` | Removes the current local session and expires its cookie. Returns HTTP 204 in local mode or HTTP 403 in staff mode. |
| `GET /api/cases` | Returns prioritized cases. Filters `status`, `district` and `has_contradiction` can be combined. |
| `GET /api/cases/{case_id}` | Returns evidence, triggers, citations, current review state, programme overrides and the audit log. |
| `POST /api/cases/{case_id}/decision` | Records a referral, information request, deferral or override. Missing cases return HTTP 404. Invalid requests return HTTP 422 without echoing the submitted values. |

The store assigns high priority to form conflicts and failed document checks, medium priority to other cases flagged for human review, and standard priority to the rest. Within each group the newest case appears first. The local examples include four high, five medium and one standard. A failed pre-check adds a review trigger without changing the eligibility report. The portal counts referrals and overrides as resolved. Deferred cases and information requests remain pending.

The citizen view and the portal use the same public queries in `src/rag/programmes.py`. The portal includes all four programme sources, even for negative outcomes, plus the disputed form when relevant. The rules, citations and officer assessment stay separate.

Each decision requires a role and at least five characters of rationale after trimming. Overrides require a programme and outcome. The current officer outcomes live in `programme_overrides`. The audit log retains the previous and new states, UTC time, role, rationale, optional visit arrangements and the programme change for each override. Keep identifiers out of both notes. The original report stays unchanged. See [human review and accountability](responsible-ai.md#human-review-and-accountability).

## Verification and next phases

`pytest -v` covers the rule personas and boundaries, retrieval and fallback, environment imports, real CPU OCR on synthetic watermarked images and FastAPI requests. OCR tests compare repository files before and after execution and reject temporary-file creation. API tests include the 25-year-old applicant with conflicting guidance, an upload over 1 MiB with spooling disabled, chunked input and error redaction. Use `env -u LC_ALL pytest -v` on the affected macOS/Anaconda runner.

The 21 December 2026 run passed **193 Python tests** and **22 JavaScript tests**. These cover the Princes Town referral and override flow, rejection of untrusted labels, browser session isolation and deletion, reviewer keys, role enforcement and changes to review access between evaluation and submission. Run `node --test tests/test_*.mjs` for numeric answers, T&T terminology, speech recognition and playback simulations, unsupported speech APIs, offline routes, cache exclusions and framing cues on synthetic pixels.

Headless Chrome checks exercised the one-press microphone with simulated input and denial, real OCR on synthetic documents, both review modes, staff sign-out, and session clearing across local portal tabs. The browser sent document check flags only when selected. Axe reported no violations across 41 citizen states and six portal scans under the tested accessibility rules. These checks did not exercise a live microphone or a physical phone.

In Phase 4, headless Chrome and axe-core reported zero automated WCAG A/AA violations across 23 states. The walkthrough took a synthetic OCR result and large-print request into the queue, filtered by conflict, district and status, opened the case by keyboard and confirmed a second audit entry after referral. All 37 sampled Tab stops had visible 3 px outlines. Reflow checks included 200% browser zoom and a 320 CSS pixel viewport at 200% text. The worker cache contained only the nine public shell files. Local and session storage were empty.

Four follow-up scans passed after refining the smallest layout. With 200% text at 320 CSS pixels, the skip link moved focus to the main content and both Enter and Space cleared filters and restored the full queue. Long native selections can truncate internally, so the page repeats the full selection underneath. Closing the accessibility menu allowed axe to verify the controls behind it.

Earlier citizen checks covered offline reloads and the artwork that prevented automatic contrast readings. The lowest measured hero ratios were 6.51:1 in standard mode and 21:1 in high contrast.

The [Orca and Firefox walkthrough](screen-reader-walkthrough.md) documents the citizen and caseworker flows, including keyboard recovery from errors and the speech output recorded during testing. For follow-up testing with other screen readers, use fictional data and check these tasks.

1. Complete the five steps, then navigate by heading. Each programme heading should identify the outcome once in both standard and Easy Read modes.
2. Submit an unreadable image. Confirm that the file chooser receives focus with the error and that a replacement file works. When a connection fails on the last eligibility step, retry from **See my results**. Leaving the task while waiting should preserve focus in the new view.
3. Start the guided camera with **Speak directions aloud** turned off. Follow the screen reader’s directions from an off-centre position, hold still and confirm the camera stops before upload. Repeat with the built-in voice. Also check permission denial, manual capture and cancellation.

Next steps include screen-reader and live speech testing, domain review of the rules, expanded evidence fields, a reviewed source-update process and individual staff accounts. Automated checks alone cannot establish WCAG conformance.

The MCP configuration defines an optional filesystem-server command and preferences. The project does not launch it, and configuration support depends on the agent host.

See [responsible-ai.md](responsible-ai.md) for safeguards and [README.md](../README.md) for examples, setup and attribution.
