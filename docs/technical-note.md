# Humanova technical note

**AIIC Open-Source AI Hackathon 2026–2027 · Track 01 · INCLUDE-TT**

Documentation under [CC BY 4.0](LICENSE-DOCS) · Code under [Apache 2.0](../LICENSE)

**Five steps turn an applicant’s answers into a personal action plan.** Humanova checks four programmes in Trinidad and Tobago, explains each result and groups the paperwork by next step. Applicants can check a document photo before travelling and choose whether to request a human review.

The checks cover adult and child Disability Assistance, Public Assistance and the assistive mobile device subsidy from the Telecommunications Authority of Trinidad and Tobago (TATT). Applicants submit directly to the Local Board or TATT for a decision.

[Explore Humanova on Render](https://humanova-z8h7.onrender.com) or [run the submission locally](#reproduce-a-case-locally) to reproduce the [audited results](audit-report.md). The [source code](https://github.com/aiic-org/humanova) lets a partner trace a result from a published criterion through the rule, citation and reviewer response.

Read the [solution brief](solution-brief.pdf), [implemented components](#implemented-components), [policy sources](#corpus-provenance-and-corrections), [verification notes](#verification-and-next-phases), [real-world data plan](#real-world-data-collection-and-access-plan) or [deployment plan](#deployment-beyond-the-demo).

## Reproduce a case locally

From the repository root, use Python 3.11 and a single server process. The example data ships with the project. Leave the [staff review keys](user-guide.md#configure-staff-review) unset for this walkthrough.

```sh
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-demo.txt
python -m uvicorn src.ui.app:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log
```

1. Open [Caseworker review](http://127.0.0.1:8000/caseworker) and select `SYNTH-CASE-001` in Princes Town. The fictional applicant is 25, has lived locally for four years and reports no existing grants. The adult grant matches. TATT would still need proof of grant receipt.
2. Compare `SYNTH-CASE-010` under **High priority only**. A simulated passbook check needs attention. The household still has a possible Public Assistance route subject to a Means Test.
3. In the [citizen app](http://127.0.0.1:8000/), choose **Check a document**. Compare the [clear](../examples/synthetic_docs/synthetic_medical_cert_valid.png) and [blurry](../examples/synthetic_docs/synthetic_medical_cert_blurry.png) medical certificates. Neither check creates a case. The [end-to-end tests](../tests/test_e2e_flow.py) cover a separate citizen submission, referral and override.

## Implemented components

The demo installation runs the four programme checks, keyword retrieval, local OCR and human review. [Optional dependencies](../README.md#optional-semantic-search) enable semantic search with a trusted local MiniLM snapshot. See the [Python examples](../examples/python.md) and [dependency inventory](attribution.md).

| Component | What it does |
| --- | --- |
| [Rules engine](../src/engine/rules.py) | Validates profiles with Pydantic and explains four deterministic outcomes, including any evidence to review. |
| [Policy corpus](../data/policy_corpus.json) | Connects seven project-authored summaries to official publications, sections, supporting sources, check dates and source notes. |
| [Retrieval](../src/rag/pipeline.py) | Indexes the corpus in memory with Haystack and ranks passages using CPU MiniLM embeddings or lexical search. |
| [Citation selection](../src/rag/programmes.py) | Pairs each programme with a fixed public query and source ID so an applicant and reviewer see the same guidance. |
| [Document validator](../src/ocr/validator.py) | Checks photo quality, required wording and optional name agreement in memory for four document types. |
| [Caseworker queue](../src/caseworker/dashboard.py) | Prioritises requests and records each reviewer action separately from the original result. |
| [Review access](../src/ui/review.py) | Isolates local browser sessions or protects a shared staff queue with reviewer keys. |
| [FastAPI service](../src/ui/app.py) | Serves the interface, validates requests and applies privacy controls. |
| [Browser interface](../src/ui/static/) | Supports keyboard navigation, text sizing, high contrast, pictures, optional speech and an offline form. |
| [Example generator](../data/synthetic_generator.py) | Reproduces ten fictional profiles and four watermarked sample PNGs. |

The [pilot plan](#real-world-data-collection-and-access-plan) covers agency validation, source updates, device testing and document accuracy. The [deployment plan](#deployment-beyond-the-demo) covers staff accounts, retention and load testing.

## AI components and decision boundaries

Humanova uses machine learning to find policy guidance and read printed text. Explicit Python rules keep every programme result reproducible.

- **Policy search runs locally.** Haystack ranks passages by semantic similarity using the cached `sentence-transformers/all-MiniLM-L6-v2` model on CPU. Lexical search keeps citations available on a clean installation. The app returns the designated summary and official links for each matching programme.
- **Document checks return actionable feedback.** RapidOCR’s PP-OCR models locate and read text on the Humanova server. The validator compares the text with expected fields, checks blur, dimensions and layout, then returns fixed labels and advice. The recognised text stays out of the response.
- **The same rules apply to spoken and typed answers.** Each result includes the reasons, missing requirements and review triggers. A document warning can raise review priority while leaving the programme result unchanged.
- **The app displays Humanova’s policy summaries unchanged.** The [Python interface](#retrieval-and-explanation-contract) also supports a caller-supplied local model for a separately labelled draft.

## Rule engine contract

`evaluate_eligibility(profile, *, as_of=None)` takes a validated `ApplicantProfile` and returns an `EligibilityReport` with four `ProgrammeDecision` objects. Pydantic rejects unknown fields, incorrectly typed declarations, negative quantities and non-finite numbers. The rules make no file, network or model calls.

The server applies the two disability grant rates in force on the assessment date in Trinidad and Tobago (UTC−4). A review request triggers a fresh assessment at that day’s rates. **Saved cases retain their original amounts.** Python callers can pass a `datetime.date` as `as_of` to reproduce the rate change. This Python-only parameter selects between two payment schedules while keeping eligibility criteria fixed.

The engine returns `INELIGIBLE` with a zero indicative amount if a modelled condition fails, `CONDITIONALLY_ELIGIBLE` if only missing requirements remain and `ELIGIBLE` if the supplied answers pass the modelled checks. The responsible authority verifies the evidence and decides whether to award the benefit.

| Programme | Indicative amount | How Humanova screens declarations |
| --- | --- | --- |
| Adult Disability Assistance (DAGA) | TT$2,000 monthly through 31 December 2026, TT$2,250 from 1 January 2027 | Age 18+, citizen or legal resident, three years living in T&T immediately before applying, at most six months away unless for medical treatment, annual income up to TT$12,000, permanent/severe disability and medical certification. |
| Minor Disability Assistance (DAGM) | TT$1,500 monthly through 31 December 2026, TT$1,750 from 1 January 2027 | Age under 18, citizenship or legal residence, permanent/severe disability and medical certification. A reviewer must verify the child’s residence, guardian eligibility and similar benefits. |
| Public Assistance (PAG) | TT$1,300 / 1,550 / 1,750 / 1,900 monthly for one / two / three / four or more people | Declared inadequate household income, with an adult disability, caregiver or child route. The Local Board must verify the category, any adult custodian and the official Means Test. |
| TATT assistive mobile device | Up to TT$900 per qualifying redemption | Residence, at least four years since a previous redemption and one of the two routes below. `years_since_last_tatt_device=None` means no previous redemption. |

TATT **Option 1** lets Disability Assistance recipients use proof of their grant without a second medical report. For a new DAGA or DAGM match, Humanova puts the grant application first. TATT verifies receipt before approving the subsidy. For applicants outside Option 1, the engine checks **Option 2** for a visual or hearing impairment, a qualifying benefit and medical evidence.

## What reviewers verify

Review triggers tell the officer which evidence to verify. Applicants can request a review after any result, including when `requires_caseworker_review` is false.

| What the applicant declares | What the reviewer checks |
| --- | --- |
| Medical certification and a combined permanent/severe disability flag | The programme’s clinical criteria, ability to earn and whether a Government Medical Officer (GMO) or paediatric report is required. |
| A child’s circumstances | Guardian age and legal status, permanent residence and amounts paid under similar child benefits. |
| Citizenship or legal residence | Current physical residence for TATT. |
| A single disability category | Additional sight or hearing loss that could open a TATT Option 2 route. |
| `household_income_inadequate` | The official Means Test for Public Assistance. |
| Grant names or aliases in `existing_grants` | Actual receipt, payment amounts and continued entitlement. |

## Corpus provenance and corrections

The [seven policy summaries](../data/policy_corpus.json) cover four programmes checked on 31 December 2026 and three themes from the 2019 National Policy on Persons with Disabilities checked on 15 December 2026. Every record has `id`, `title`, `agency`, `section`, `url`, `content`, `supporting_urls`, `checked_at` and `source_notes`. The dates record when the project checked sources. The effective date of a rule can differ.

- The [adult programme webpage](https://www.social.gov.tt/disability-assistance-grant-adults/) and [2023 Ministry guide, page 6](https://social.gov.tt/wp-content/uploads/2023/09/Guide-for-Social-Services-PART-1-2023.pdf#page=6) give age 18 and three years of residence. The guide also supports the medical-treatment exception. Page 2 of the [linked adult form](https://www.social.gov.tt/wp-content/uploads/2020/10/Disability-Assistance-Grant-Application-Form-Adults-v2.pdf#page=2) still gives age 40 and 20 years. Humanova uses the webpage criteria. The form wording neither excludes a younger applicant nor raises review priority. Check which form to bring with the Local Board.
- The Finance (No. 2) Act, 2026 changes both disability grant amounts in [section 7](https://printery.gov.tt/e-gazette/2026/Acts/Act%20No.%2028%20%20of%202026%20-%20The%20Finance%20%28No.%202%29%20Act%2C%202026.pdf#page=7). [Section 21(1)](https://printery.gov.tt/e-gazette/2026/Acts/Act%20No.%2028%20%20of%202026%20-%20The%20Finance%20%28No.%202%29%20Act%2C%202026.pdf#page=46) sets 1 January 2027 as the start date.
- Humanova labels the 90-day estimate in the [social-assistance brochure](https://www.social.gov.tt/wp-content/uploads/2020/10/Social-Assistance-Grants.pdf#page=1) as historical guidance.
- The [minor programme page](https://www.social.gov.tt/disability-assistance-grant-minors/) specifies a separate threshold for similar benefits exceeding TT$1,500 a month for the child. The engine prompts the reviewer to confirm this threshold with the Ministry independently of the grant increase.
- The [Public Assistance page](https://www.social.gov.tt/public-assistance-grant/) supplies categories and rates. The [2023 guide, page 17](https://social.gov.tt/wp-content/uploads/2023/09/Guide-for-Social-Services-PART-1-2023.pdf#page=17) confirms means testing.
- The [TATT initiative page](https://tatt.org.tt/universal-service/persons-with-disabilities-initiative/) confirmed the email address and all four WhatsApp numbers in a browser on 31 December 2026. The [2025 implementation plan, pages 12–15](https://tatt.org.tt/wp-content/uploads/2025/10/Universal-Service-Initiative-for-PwDs-Implementation-Plan-Jan-2025.pdf#page=12) specifies the disability grant for Option 1, evidence for Option 2 and reapplication after four years. Device collection may still involve a retailer.
- In the [2019 National Policy](https://www.social.gov.tt/wp-content/uploads/2020/10/National-Policy-of-Persons-with-Disabailities-April-25-2019-1.pdf), technical aids appear on printed page 20/PDF page 30. Information and communication starts on printed page 19. Social protection appears on printed pages 10 and 41.

Humanova reproduces the project’s own summaries unchanged, with links to the original publications. The agencies retain the rights to those publications.

## Retrieval and explanation contract

`PolicyCitationRetriever(corpus_path=None, *, offline=True, local_llm=None, model_name='sentence-transformers/all-MiniLM-L6-v2')` validates and indexes the local corpus independently of the current working directory.

The embedding path uses Haystack `SentenceTransformersDocumentEmbedder`, `SentenceTransformersTextEmbedder`, `InMemoryEmbeddingRetriever` and `InMemoryDocumentStore`, with CPU execution and safetensors. The default offline mode only reads a configured local model or cache. Missing or incompatible weights and query-time embedding failures activate deterministic lexical ranking. This fallback weights matches by field and term rarity, giving numbers extra weight.

Set `offline=False` explicitly to permit a public model download. No paid inference endpoint or API key is configured. The default Hugging Face cache is project-local `.cache/huggingface/` unless overridden by existing cache settings. The MiniLM [model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) declares Apache-2.0. The locally validated snapshot is `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`. The API’s default model name leaves the revision unpinned.

`retrieve_citations(query, top_k=3)` returns original corpus records with a ranking `score`. Metadata, supporting URLs and source notes are preserved. The score measures relevance only. `indexed_count`, `retrieval_mode` and `embedding_error` expose indexing and fallback state.

For the browser, [programme citations](../src/rag/programmes.py) use fixed public queries. The server searches up to the full index size, selects the expected record by ID and caches that public result. If the designated source is missing, the API returns HTTP 503. This prevents a similar programme’s instructions from sending an applicant to the wrong office.

The separate Python method `explain(query, top_k=3)` assembles titles, agencies, sections, unchanged summaries and source links. An optional caller-supplied `local_llm(query, citations)` may add a labeled draft alongside the original citations. Empty or failing hooks return the extractive response and set `llm_error`. The web app uses no generative model. Anyone adding a hook must keep it local and review the output.

## Browser and API

FastAPI serves the citizen page at `/`, the portal at `/caseworker`, assets at `/static` and a root-scoped service worker at `/sw.js`. The worker caches the public citizen interface, including the two camera modules. Both citizen tabs can open offline after the first successful installation. Checks and case review require a connection to the server. The worker ignores queries, API calls and submissions. API responses carry `Cache-Control: no-store`.

Both pages always use plain language. They share text size and contrast through `localStorage` and ignore older reading preferences. The eligibility form saves raw answers and the current step in `sessionStorage` for this tab. Reloads and history navigation restore the draft and check earlier steps for missing or invalid answers. Before submission, returning from results opens the last step without repeating the request. The draft excludes results, review details, reviewer keys, document checks, photos and names.

After a check, `action-plan.js` uses the returned decisions and the submitted answers to group shared paperwork, flag missing evidence and skip new applications for grants already received. It uses the programme pages linked above for document guidance and the [Ministry directory](https://www.social.gov.tt/contact-us/) for Local Board contacts. These details were checked on 2026-12-31. The phone links use TATT’s published channels from the report. Contact links carry no answers or attachments.

Checklist progress stays on the results page and in the applicant’s printed copy, alongside the plan, summary and public contacts. A reopened review shows the reviewer’s next steps and the original programme results, independent of any later draft.

After submission, `/#review-CASE-…` opens **My review**. The tab saves only the case reference under the separate key `humanova.review.v1`. Direct return links work without tab storage if the session cookie is available. The page loads the original report once and checks for updates on request, when the tab becomes visible and when connectivity returns. It never resubmits answers to check for updates. **Listen** reads the status, message, guidance and changes aloud without the reference.

- `POST /api/evaluate` accepts an `ApplicantProfile` as JSON. The response contains the eligibility `report`, `citations` keyed by programme code and `review_mode` to explain who can see a submitted summary. The request does not create a case. The service uses fixed public queries and checks source IDs for possible and conditional matches. Adult grant matches cite the Ministry’s programme page.
- `POST /api/validate-document` accepts multipart fields `file`, `document_type` and an optional `expected_applicant_name` of up to 160 characters. The response is a `DocumentValidationResult` with quality measurements, fixed field labels, optional name agreement and advice. It contains no recognized text, original filename or submitted name.

The upload route uses a bounded in-memory buffer in place of Starlette’s default spooled file. It counts streamed bytes even without a content length, allowing up to 10 MiB for the image and 16 KiB more for the other fields and multipart structure. It rejects duplicate fields and incomplete uploads. FastAPI, Starlette and python-multipart versions are pinned because the route uses parser internals. Recheck the no-spooling test before upgrading them.

### Speech and camera

Activating a microphone button immediately starts a single en-TT recognition attempt. Pressing the button again or Escape stops it. An inline hint explains that the browser may process speech remotely. Browser and operating system permission controls apply. The app parses the transcript in the browser and puts the recognized answer into the form. It has no audio upload endpoint.

**Start voice check** uses `voice-check.js` to alternate spoken prompts with single recognition attempts. The guide repeats the parsed answer, uses the form’s validation and follows its enabled questions. It can repeat a prompt, explain it or go back across steps. After three missed or unclear replies it returns to the form. A spoken confirmation at the final prompt runs the same eligibility request as **See my results**. The microphone stays off while the request runs and the results play. A failed request needs a fresh confirmation. Leaving the page or switching tabs ends the conversation.

The separate **Listen** control builds narration from question labels, hints, options and review guidance. It leaves out form values, filenames and disclosure controls. Speech-only formatting expands local terms, currency and age thresholds. The app sends one sentence at a time to the [browser’s speech queue](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/speak). After each sentence finishes, it waits 250 ms before the next sentence, 450 ms after a question and 650 ms between sections. Only the longest applicable pause is used. Manually changing steps or stopping playback cancels both speech and any pending pause.

Each reading or camera direction uses Samantha (en-US) when available. The fallback prefers an installed English voice, then other English voices the browser offers. Within each group, US English comes first and the device default breaks ties. When the browser lists no English voice, the app requests its [default voice for en-US](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/voice). If a voice or language becomes unavailable or the network fails, playback can retry the affected sentence once with a replacement. The remaining sentences keep that voice. All voices use a rate of 0.7. Microphone input still uses en-TT.

Each citizen programme heading contains the programme name and decision. If a submission fails while the user is still waiting, focus returns to the control needed to retry. The error is part of that control’s accessible description. The document form clears the file and optional name on failure and announces how to try again.

The optional guided camera samples a small preview in memory every 300 milliseconds. It estimates a bright rectangle against a dark surface and gives spoken or screen-reader directions. Automatic capture needs about 1.8 seconds of stable page bounds. A manual shutter is also available. The camera stops after capture, cancellation, leaving the view, hiding the page or a two-minute timeout. The selected JPEG follows the same validation and explicit submission path as a file upload. Glare, a patterned background or a low-contrast document can lead to poor framing. The server still checks photo quality.

## Document screening

The reader accepts one still JPEG, PNG or WebP of at most 16 million pixels. Pillow decodes it in memory. National IDs need a long side of at least 500 pixels and a short side of at least 400 pixels, in either orientation. All other document types require 500 pixels on both sides. The guided camera applies the same limits to the final frame. An undersized image or grayscale Laplacian variance below 85 triggers photo advice and skips OCR.

RapidOCR runs the bundled standard PP-OCR models locally. The validator checks birth registration and name/date labels, medical practitioner and disability wording, ID card details or passbook account, institution and holder wording. It flags the tested birth request, grant application and direct deposit form even when they list all the expected words. The [public document checks](../examples/README.md) record the source pages and results.

The medical check looks beyond a printed signature label. It requires sign-off wording and a readable entry such as a date, clinician name or board number.

For a sideways or upside-down national ID, RapidOCR can read individual words while returning the columns in the wrong order. The checker uses the positions of the text boxes and familiar labels to read the rows in card order. It keeps the original order if it cannot determine the orientation. The expiry and citizenship labels identify the back of the T&T card. The reader then looks for a 6–15 digit candidate near the registration label, allowing for the adjacent date of birth.

If small headings are unreadable, the checker can recognize the layout from three valid dates and the country. It expects the issue and expiry dates side by side, the birth date below the issue date and the country below the birth date. In this layout it looks directly below the expiry date for 11 digits beginning with the birth date in YYYYMMDD format. This pattern comes from the cards tested. It helps distinguish the registration number from an insurance number farther down the card. Other layouts or a misread date may still need manual review.

The optional name check looks for all normalized tokens or the joined name. On IDs it also compares consecutive whole OCR words with spaces removed, allowing a surname of one or more words to come first or last. This covers given names or surnames that OCR combines into one word. When it finds the given-name field on a birth certificate, it limits the search to the name section before the birthplace or parent details. On other layouts it can match words anywhere on the page. A null result means the comparison did not run.

The app wipes its mutable upload and pixel buffers during cleanup and releases references. Python, third-party libraries and the operating system manage other copies in memory. See [document privacy](responsible-ai.md#privacy-and-synthetic-data).

## Caseworker review

Run one server process. Each process has its own queues, which clear on restart. Each case starts in `PENDING_REVIEW` with a creation event. A lock protects reference assignment, reads, updates and history. The API returns independent copies.

With no reviewer keys configured, local review starts with [ten fictional examples](../data/README.md) beginning at `SYNTH-CASE-001`. The first submission or decision creates a private queue for that browser and sets the `humanova_review` session cookie. It has path `/api/cases`, `HttpOnly`, `SameSite=Strict` and, over HTTPS, `Secure`. Other sessions cannot open the submitted cases or see decisions on examples. Roles are selected in the portal. Clear the session explicitly on shared devices. Closing a tab does not delete server data.

Setting either reviewer key at startup enables [staff review](user-guide.md#configure-staff-review) with a single empty queue. Reading the queue, opening a full case or recording a decision requires `Authorization: Bearer <key>`. The portal keeps the key in page memory. The server sends the assigned role in `X-Reviewer-Role` on successful reads and decisions. Missing or invalid credentials return HTTP 401. Using a different role returns HTTP 403. Staff members with a valid key can access all submissions.

The applicant page submits with `X-Applicant-Updates: 1`. In staff mode the response sets a random `humanova_update` session cookie scoped to `/api/cases/{case_id}/update` with `HttpOnly`, `SameSite=Strict` and, over HTTPS, `Secure`. The server checks the cookie against that case’s token in memory. Local mode uses the existing local session. The reference alone grants no access.

Only bundled examples receive synthetic labels and references. New submissions get a random `CASE-` reference and generic label. The server ignores caller-supplied labels and synthetic flags for these cases. The summary omits the submitted profile and disability category. The document check is excluded by default. If selected, only fixed check flags and missing field labels enter the case, never photos or recognized text.

| Request | Behavior |
| --- | --- |
| `GET /api/review-mode` | Returns the current `mode` (`local` or `staff`) without exposing keys or cases. |
| `POST /api/cases` | Accepts an eligibility profile and optional district, document check summaries and visit accommodations. Pass the evaluation’s `review_mode` in `X-Review-Mode`. Omission defaults to local. A mode mismatch returns HTTP 409. The server recomputes the report and returns the created packet with HTTP 201. No staff key is needed to submit. |
| `DELETE /api/cases` | Removes the current local session and expires its cookie. Returns HTTP 204 in local mode or HTTP 403 in staff mode. |
| `GET /api/cases` | Returns prioritized cases. Filters `status`, `district` and `has_contradiction` can be combined. |
| `GET /api/cases/queue` | Returns the same ordering and requires the same review access. Each row includes case reference, example flag, applicant label, district, creation time, priority, status, policy alert flag, failed document types and rule triggers. Reports, citations, visit requests and audit notes stay out of the list. |
| `GET /api/cases/{case_id}` | Returns evidence, triggers, citations, current review state, programme overrides and the audit log. |
| `GET /api/cases/{case_id}/update` | Returns the applicant’s reference, mode, status, update time, latest applicant message, current overrides, original report and citations. Use `?summary=true` to omit the report and citations. Missing cases, examples and invalid sessions return HTTP 404. |
| `DELETE /api/cases/{case_id}/update` | Revokes the current staff-mode applicant’s access to that update and expires its cookie. Returns HTTP 204 on success or HTTP 404 without a valid token. Staff retain the case. |
| `POST /api/cases/{case_id}/decision` | Records a referral, information request, deferral or override. A stale `expected_event_id` returns HTTP 409. Missing cases return HTTP 404. Invalid requests return HTTP 422 without echoing the submitted values. |

The store assigns high priority to failed document checks or policy alerts, medium priority to other cases flagged for human review, and standard priority to the rest. Within each group the newest case appears first. Sharing a failed document check adds a review trigger while preserving the eligibility report. The conflicting adult grant form has no effect on priority.

The local examples include one high, eight medium and one standard. **High priority only** shows the failed passbook check in `SYNTH-CASE-010`. The Princes Town example, `SYNTH-CASE-001`, has medium priority. **Pending review** counts cases awaiting a first decision. Deferred cases and information requests remain open under **Follow-up**. The portal groups referrals and overrides under **Resolved**.

The portal searches references and applies status, district and priority filters in page memory. After a save it checks the current queue for the first pending match of the same type (submitted or example). The reviewer chooses whether to open it. Returning to the list restores focus to the previous reference when it still matches.

The portal sends the latest audit event’s ID as `expected_event_id`. The store checks the ID while holding the same lock used to append a decision. A mismatch leaves the case unchanged. The reviewer can reload the current history, check the draft still in the form and submit again. Older API clients can omit this field, in which case the server appends each valid decision without checking for intervening changes.

The citizen view and the portal use the same public queries in `src/rag/programmes.py`. The portal includes all four programme sources, even for negative outcomes. The rules, citations and officer assessment stay separate.

Each decision requires a role and at least five characters of rationale after trimming. Overrides require a programme and outcome. The current officer outcomes live in `programme_overrides`. The audit log retains the previous and new states, UTC time, role, rationale, optional visit arrangements, applicant message and the programme change for each override. Keep identifiers out of notes and messages. The original report stays unchanged. See [human review and accountability](responsible-ai.md#human-review-and-accountability).

The portal requires a message when requesting more information on a submitted case. The API accepts an optional `applicant_message` of up to 500 characters for compatibility. The reviewer preview and **My review** share the same status text and result comparisons. Only the latest event’s message appears in the applicant response. Local reviewers can choose **Return to applicant** to open that case’s update directly.

## Verification and next phases

`pytest -v` covers the rule personas and boundaries, retrieval and fallback, environment imports, real CPU OCR on synthetic watermarked images and FastAPI requests. OCR tests compare repository files before and after execution and reject temporary-file creation. API tests include the 25-year-old applicant with 4 years of residence, an upload over 1 MiB with spooling disabled, chunked input and error redaction. Use `env -u LC_ALL pytest -v` on the affected macOS/Anaconda runner.

The [release audit](audit-report.md#verification-results) records **250 passing Python tests and 71 passing JavaScript tests**. The Python tests cover the Princes Town referral and override flow, session isolation, reviewer roles, conflicting decisions and applicant access to updates. Run `node --test tests/test_*.mjs` for queue navigation, applicant updates, numeric answers, T&T terminology, speech simulations, offline routes, cache exclusions and framing cues. The [optional checks with published documents](../examples/README.md) use a separate local test set.

### Earlier browser checks

Earlier builds covered the following overlapping browser states. The [release walkthrough](audit-report.md#what-the-browser-demonstrated) covers the submitted build.

Headless Chrome completed the 13- and 15-question voice checks with simulated speech and synthetic answers. The tests checked the submitted profiles, spoken confirmation, automatic result playback, permission denial, silence, correction, retry and stopping during a pending request. Axe found no violations in four tested states, including 200% text with high contrast at 320 CSS pixels. The pilot should test live microphone accuracy and pacing on participants’ devices.

Headless Chrome walkthroughs used synthetic answers to follow a local handoff and a separate staff review through to the applicant’s reply. They checked the message preview, return from document checking, original results, exclusion of case notes and removal of access across tabs. A separate browser with only the reference could not retrieve the staff reply. Axe found no automated WCAG A/AA violations in seven local review states, including 200% text at a 320 CSS pixel viewport.

Headless Chrome checks exercised the one-press microphone with simulated input and denial, real OCR on synthetic documents, both review modes, staff sign-out, and session clearing across local portal tabs. The browser sent document check flags only when selected. Axe reported no violations across 41 citizen states and six portal scans under the tested accessibility rules.

In Phase 4, headless Chrome and axe-core reported zero automated WCAG A/AA violations across 23 states. The walkthrough took a synthetic OCR result and large-print request into the queue, filtered by conflict, district and status, opened the case by keyboard and confirmed a second audit entry after referral. All 37 sampled Tab stops had visible 3 px outlines. Reflow checks included 200% browser zoom and a 320 CSS pixel viewport at 200% text. The worker cache contained only the nine public shell files. This walkthrough predates saved preferences and drafts.

Four follow-up scans passed after refining the smallest layout. With 200% text at 320 CSS pixels, the skip link moved focus to the main content and both Enter and Space cleared filters and restored the full queue. Long native selections can truncate internally, so the page repeats the full selection underneath. Closing the accessibility menu allowed axe to verify the controls behind it.

Earlier citizen checks covered offline reloads and the artwork that prevented automatic contrast readings. The lowest measured hero ratios were 6.51:1 in standard mode and 21:1 in high contrast.

The [Orca and Firefox walkthrough](screen-reader-walkthrough.md) documents the citizen and caseworker flows, including keyboard recovery from errors and the speech output recorded during testing. The following tasks cover the same flows with other screen readers.

1. Complete the five steps, then navigate by heading. Each programme heading should identify the outcome once. Check that the pictures add no extra words to the spoken labels.
2. Submit an unreadable image. Confirm that the file chooser receives focus with the error and that a replacement file works. When a connection fails on the last eligibility step, retry from **See my results**. Leaving the task while waiting should preserve focus in the new view.
3. Start the guided camera with **Speak directions aloud** turned off. Follow the screen reader’s directions from an off-centre position, hold still and confirm the camera stops before upload. Repeat with the built-in voice. Also check permission denial, manual capture and cancellation.
4. Choose **Ask for a review**, prepare a local review and open it for the reviewer. Ask for more information, enter separate case notes and applicant instructions, then save and choose **Return to applicant**. Check that focus lands on the new status, the instructions are announced and the case notes stay out of the reply.

The [inclusion statement](responsible-ai.md#inclusion-and-accessibility) connects this testing with feedback from six blind and visually impaired people who used Humanova independently.

## Real-world data collection and access plan

The [generator](../data/synthetic_generator.py) fixes the scenarios and uses seed 42 for incidental variation. Run `python data/synthetic_generator.py` with the project environment active to regenerate [ten fictional profiles](../data/synthetic_personas.json) and [four stamped PNGs](../examples/synthetic_docs/). These exercise age, income, residence, medical absence, caregiver and device routes, plus clear, blurred and incomplete documents. The test set is independent of respondent-level Digital Inclusion Survey data and private agency files.

The proposed pilot asks agency and community partners four questions.

1. **Which rules and forms should applicants follow?** Ask the Ministry and TATT to designate policy owners. Have them verify the form version, effective dates, exceptions, evidence and contact channels. Record the source URL, access terms, review date and named owner in a change log. Test boundary cases and obtain sign-off before changing the public summaries, rules or plain-language instructions.
2. **Where do people lose time?** Request aggregate counts from participating Local Boards and TATT, grouped by reporting period and reason for follow-up. Compare cases needing another visit for missing paperwork with all comparable applications before and during a pilot. Keep the definitions and periods consistent, suppress small groups and publish limitations. This comparison needs no applicant-level files.
3. **Who can complete the journey independently?** Work with disability organisations in Trinidad and Tobago to recruit and compensate volunteers. Offer accessible consent, a choice of input method and an assisted route. Use fictional profiles. Observe whether each person can identify the next action, correct a voice error and retrieve a reply. Invite people using different devices, accents and assistive technologies. Collect audio only with separate opt-in permission and an agreed deletion date.
4. **When does the document check mislead?** Ask offices for approved blank layouts and create fictional completed copies with legible and missing fields. Have two reviewers label the expected result and resolve disagreements. Count missed problems and unnecessary retakes by document type and camera condition. Start with these examples before considering any consented, de-identified agency samples under a written access and retention agreement.

## Deployment beyond the demo

The [demo deployment instructions](../README.md#deploy-the-demo) specify the Python environment, build command, single-process server and verification endpoints. Cases and session permissions live in process memory, so replicas would each have separate queues.

**Start at a help desk.** Humanova runs independently of agency benefits systems, so applicants can choose whether to take the plan to an officer. Train staff, establish a correction channel and offer assistance to people without internet access. Agree who can receive each type of review request and how quickly to respond.

Use an agency-approved host and complete a privacy and security review before processing live records. Configure HTTPS, limit upload size and request rates, exclude sensitive bodies and credentials from logs, and test proxy buffering, backup and deletion behaviour. Replace role keys with individual accounts and restrict access by assignment. Moving beyond a single process requires shared, encrypted storage for authorised case summaries and protected audit events, with agreed retention and correction rules. Keep raw uploads out of that store.

Measure first-request model loading time, peak memory and concurrent OCR latency on the intended CPU host. Verify recovery from a restart and any period of lost connectivity. Recheck the actual wheel and model licences for the deployment platform before packaging a container.

See [responsible-ai.md](responsible-ai.md) for safeguards and [README.md](../README.md) for examples, setup and attribution.
