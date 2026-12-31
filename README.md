# Social Protection and Assistive-Device Navigation Co-Pilot for Trinidad and Tobago

## Project Title & Overview

An open-source project for **AIIC Hackathon 2026–2027, Track 01: Inclusion**, supporting navigation of T&T social assistance information and TATT assistive-device pathways.

Humanova guides people through five steps to check adult and minor Disability Assistance, Public Assistance and TATT device support. The check ends with a personal action plan and the reasons and sources for each result. A separate document check screens photos for clarity and required wording. You can request a human review of the results. The portal keeps the original rule outcomes alongside reviewer decisions and a chronological audit history.

You can check your own circumstances and documents. The server processes answers, photos and optional names in memory. Running either check creates no case. The server saves a limited summary in memory only when you send results for human review. See [review access](#human-review) for who can see it.

The prototype uses FastAPI, deterministic Python rules, seven attributed policy summaries, local Haystack retrieval and CPU-based RapidOCR.

`ELIGIBLE` means that supplied declarations pass the prototype's modeled checks. It is a preliminary navigation result; the Local Board or TATT verifies evidence and makes the official decision. Read each result's reasons, missing requirements and review triggers.

The [technical note](docs/technical-note.md) and [responsible AI statement](docs/responsible-ai.md) describe the implementation. The [solution brief PDF](docs/solution-brief.pdf) remains the Phase 1 concept draft.

Project-authored code and documentation use the [Apache License 2.0](LICENSE). Upstream software, model weights and cited government publications retain their respective rights.

## W3C WAI Accessibility Standards

The interface targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/) with additional high contrast and target size goals. It uses native form controls, keyboard navigation, visible focus, a skip link and live result announcements. **Accessibility** lets you turn on high contrast and choose 100%, 150% or 200% text. The browser remembers these settings across visits and shares them between the checks and **Caseworker review**.

Humanova uses simple words throughout the site. Both **Find help** and **Check a document** show pictures and hints with each question. Results show why a programme didn’t match or which details are missing. Open the question on a result card to see the programme’s requirements and official name. Possible matches and results that need more details also have **Rules and sources** with the complete Humanova policy summary, the date the source was checked and links to the official documents. The phone results include email and WhatsApp links for applying. You choose what to send.

Your eligibility answers and current step stay in the same tab when you reload or visit the portal. Before requesting a review, you can run the check again with **See my results** on step 5. After submitting, you return to **My review**. Use **Clear answers** during the check or **Start again** on the results page. For a submitted case, follow the [shared device instructions](#human-review). Your accessibility settings stay in place.

Use **Listen** for questions and **Read results aloud** for the summary, action plan and programme results. Open a section in your results before pressing **Read results aloud** to hear those details too. Press the same button again to stop, even during a pause. Humanova uses Samantha (US English) when available and automatically chooses another English voice otherwise. It prefers voices installed on your device. Some browser voices need an internet connection. All voices, including spoken camera directions, use 0.7× speed with short pauses between sentences and longer pauses between questions and results.

### Use your personal action plan

Choose **See my results** on step 5. Your checklist shows what to bring, who to contact and what to check first. If nothing matches, you can check your answers and ask for help. Choose **See all 4 results** for the full explanations.

Tick tasks as you go. You can switch to **Check a document** and come back without losing your ticks. Choose **Print or save as PDF** before reloading, editing your answers or sending a review request. Your ticks stay on the results page and go into your printed copy only. Keep that copy private. Ticking a box or opening a contact link sends no application.

### Check eligibility by voice

1. In **Find help**, choose **Start voice check** and allow microphone access if asked. This option appears in browsers that support both speech input and reading aloud. Your browser may [process speech remotely](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Choose a private place because you’ll hear your answers and results aloud.
2. Wait for each question to finish, then answer. You can say “I’m thirty-five”, “Yes”, “No”, “Hearing” or “There are three of us”. For current benefits, name each one you get or say “None”. Humanova repeats what it heard and moves to the next question automatically.
3. Say **“repeat”** to hear the question again, **“help”** for an explanation, or **“go back”** to change the previous answer. Say **“stop”** while listening, choose **Stop voice check** or press Escape to return to the form. Your answers stay in the tab.
4. At the final prompt, say **“check my results”**. Humanova checks your answers and reads the results aloud. The microphone stays off during playback. A human review is a separate choice.

For a single spoken answer, choose the microphone beside a question, speak and check the answer before choosing **Continue**. Press the microphone again or use Escape to stop. You can also type or select answers. The [Orca and Firefox walkthrough](docs/screen-reader-walkthrough.md) records earlier screen reader checks and suggested follow-up tasks.

Jump between the programme headings to hear each result with its programme name. If a request fails, the form returns focus to the retry control and links it to the error. A rejected upload clears the file and optional name, so choose the photo again and re-enter the name if needed.

### Take a photo with spoken guidance

1. Open **Check a document**, choose the document type and select **Use guided camera**. If you prefer your screen reader, turn off **Speak directions aloud**.
2. Lay the document on a plain dark surface in good light. Feel for its centre. Hold the phone flat above it with the top pointing away from you.
3. Select **Start camera** and allow access. Follow the directions and hold still for about two seconds, or select **Take photo now**. **Cancel** or Escape stops the camera.
4. Choose **Check document** to send the photo for checking. You can retake it before sending. Camera previews stay in your browser.

The guide estimates page edges from contrast. Shadows, glare or a busy background can mislead it. You can always choose a saved image in the file picker.

## Installation & Local Setup Instructions

Python **3.11** is the tested interpreter. From the repository root:

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn src.ui.app:app --host 127.0.0.1 --port 8000 --no-access-log
```

Open [Humanova on localhost](http://127.0.0.1:8000/). No API key or paid service is needed. After the first online load, the service worker can reopen the form offline. Both checks require a connection to the running server. Press Ctrl+C to stop the server.

For **Check a document**, choose a single JPEG, PNG or WebP up to 10 MiB and 16 megapixels. A national ID photo needs at least 500 pixels on the long side and 400 on the short side. Other documents need at least 500 pixels on both sides. Enter the printed name only if you want to check whether the reader can find it. The server returns checks and feedback without raw text. A signature label does not authenticate a signature.

### Human review

Choose **Ask for a review** on your results. You can select a district and request help for an office visit. Select **Include my latest document check** to share its result and missing field labels. The photo, name and extracted text stay out of the review. When you submit, the server recomputes your results and keeps a summary without the original form. No application goes to an agency.

**Local review is the default.** Choose **Prepare my review on this device**. Pass the device to a caseworker or someone you trust. They choose **Open for reviewer**, review the case with you, save their decision and choose **Return to applicant**. This brings you straight back to **My review**. Anyone using this browser session can open case history and record decisions.

**With staff review enabled**, choose **Send my results for a person to check**. Keep the tab open or save the page address. Return in the same browser session and choose **Check for updates**. The reference alone cannot open your reply. Humanova sends no email or text notification.

**My review** shows the latest message, next steps and any changes beside the original outcomes. Choose **Listen** to hear the update or **View my original results** to see the full report. If asked for information, show it to your reviewer. Checking another document here does not send it to them.

**On a shared device**, choose **Clear this session** after local review to delete all cases and decisions for this browser session and reset the examples. For staff review, **Clear my access** stops this browser reopening the current review and leaves the case with staff. Both actions clear this tab’s answers. **Start a new check** clears this tab’s answers and saved reference while keeping review access. Save the page address first if you plan to return.

### Configure staff review

**Staff review is optional.** To let reviewers work from another browser, set `HUMANOVA_CASEWORKER_KEY`, `HUMANOVA_ADVOCATE_KEY` or both in the server environment before startup. Generate a separate random secret for each enabled role with a password manager. Each key needs at least 32 printable ASCII characters without spaces. Keep keys out of the repository. Share each key securely only with its intended reviewers. Use HTTPS outside localhost.

With either key configured, the queue starts empty. Applicants can submit without a key and receive a reference. Reviewers open `/caseworker` on the same service and sign in with their role’s key. Both roles can see all submitted summaries and make decisions. Sign out when finished. Role keys do not identify individual staff members.

Run one server process. Restarting it clears all submissions, decisions and session access. The [privacy guidance](docs/responsible-ai.md#human-review-and-accountability) explains the limits of these controls.

### Work through the case list

Search by all or part of a case reference. Combine this with district, status and **High priority only**. The status buttons show totals across the queue. **Pending review** shows cases awaiting their first decision. **Follow-up** shows cases on hold or waiting for information. **Resolved** shows referrals and cases where an officer changed a result.

Select a reference or choose **Review next pending case**. Check the evidence, visit requests and case history. To revise a programme result, expand it and choose **Change this result**. This fills in the programme and shows its current result. Select the new result and give your reason before recording the decision.

For a submitted case, use **Message to the applicant** to explain what to do next. The portal requires a message when you ask for more information. Say what is missing and how to provide it. Check **What the applicant will see**, then choose **Record decision and share update**. Your rationale and visit notes stay in the case history. Only the latest decision’s message appears on **My review**.

After saving, **Next pending case** opens the highest-priority pending case matching your filters. It keeps examples and submitted cases separate. **Back to case list** keeps your filters. If someone else records a decision while you work, choose **Load latest decision** and read the new history entry. Your draft stays on the page for you to reconsider. Leaving the case clears the draft.

### Try the local examples

1. Open the [review portal](http://127.0.0.1:8000/caseworker). Set **District** to **Princes Town** and open `SYNTH-CASE-001`. Expand the adult grant outcome and its Ministry citation.
2. Choose a role and an action, then give a reason of at least five characters. If you choose **Change a result**, select a programme and a new result. **Case history** records the change. You can still see the first result under **Programme results**.

For **Check a document**, use the [published document examples and results](examples/README.md). Start with the UWI birth certificate or the back of the Elections and Boundaries Commission ID specimen. The guide includes the source links, the PNG preparation command and the expected outcomes for all four document types.

The [example data guide](data/README.md) covers the separate offline fixtures and the ten review cases.

### Run the tests

Run `pytest -v` for Python checks. With Node.js 24, run `node --test tests/test_*.mjs` for applicant updates, review queue filters and navigation, plain-language guidance, numeric answers, saved settings and drafts, speech, camera framing, automatic capture timing and offline caching.

On this macOS/Anaconda runner, unset its incompatible locale when invoking pytest:

```sh
env -u LC_ALL pytest -v
```

This addresses the documented [runner/readline locale issue](https://github.com/openai/codex/issues/14723). On Windows PowerShell, activate with `.venv\Scripts\Activate.ps1` and use `pytest -v`. Activate the environment in each terminal; use `deactivate` to exit.

See [verification notes](docs/technical-note.md#verification-and-next-phases) for the scope of the tests.

The pinned Haystack, Sentence Transformers, Transformers and PyTorch versions retain CPU support for the workspace's Intel Mac. NumPy stays below 2 for compatibility with that stack. The additional official PyTorch index supplies CPU wheels on Linux/Windows. macOS uses its platform wheel. RapidOCR is pinned to the tested model bundle. FastAPI, Starlette and python-multipart are pinned to the versions tested for in-memory uploads. Review the full resolved environment before a release.

### Deterministic pre-assessment

```python
from src.engine.rules import ApplicantProfile, evaluate_eligibility

profile = ApplicantProfile(
    age=25,
    is_tt_citizen_or_resident=True,
    years_residing_in_tt=4.0,
    months_abroad_last_3_years=0.0,
    medical_absence_exception=False,
    annual_income_ttd=6000.0,
    household_size=1,
    household_income_inadequate=False,
    disability_type='visual',
    is_permanent_and_severe=True,
    has_gmo_or_paediatric_certification=True,
    existing_grants=[],
    years_since_last_tatt_device=None,
    is_caregiver_for_disabled_child=False,
)
report = evaluate_eligibility(profile)
print(report.model_dump_json(indent=2))
```

The evaluator performs no network, file or model calls. This example passes the modeled adult-grant checks and produces a preliminary TATT Option 1 referral. TATT still needs to confirm actual disability-grant receipt.

### Local citations and explanations

```python
from src.rag.pipeline import PolicyCitationRetriever

retriever = PolicyCitationRetriever(offline=True)
citations = retriever.retrieve_citations('What are the age and residence rules for the adult disability grant?', top_k=3)
print(retriever.retrieval_mode)  # embedding or lexical
print(retriever.explain('How does the TATT TT$900 subsidy work?'))
```

The default `offline=True` uses CPU embeddings only when `sentence-transformers/all-MiniLM-L6-v2` is already available locally. Otherwise it falls back to deterministic lexical retrieval. It never downloads a model by default. The default cache is `.cache/huggingface/`; existing Hugging Face cache settings are respected.

To explicitly permit downloading the public model, use `PolicyCitationRetriever(offline=False)`. The [MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) declares Apache-2.0. Retrieval uses Haystack's in-memory document store, document/text embedders and embedding retriever; model failures also fall back to lexical search. `embedding_error` records the fallback reason.

`retrieve_citations()` preserves the corpus text and metadata, adding a ranking score. `explain()` returns those project-authored summaries with attribution. They are **not verbatim government quotations**. An optional `local_llm(query, citations)` callable can add a labeled draft; failures return the extractive explanation and the original citations remain included.

## Directory Structure

```text
.
├── .agents/mcp_config.json
├── .gitignore
├── LICENSE
├── README.md
├── requirements.txt
├── pytest.ini
├── assets/.gitkeep
├── data/
│   ├── .gitkeep
│   ├── policy_corpus.json
│   ├── README.md
│   ├── synthetic_personas.json
│   └── synthetic_generator.py
├── examples/
│   ├── README.md
│   ├── prepare_public_documents.py
│   ├── test_public_documents.py
│   └── synthetic_docs/  (four offline test fixtures)
├── docs/
│   ├── .gitkeep
│   ├── solution-brief.pdf
│   ├── technical-note.md
│   └── responsible-ai.md
├── src/
│   ├── engine/{__init__.py,rules.py}
│   ├── rag/{__init__.py,pipeline.py,programmes.py}
│   ├── ocr/{__init__.py,validator.py}
│   ├── caseworker/{__init__.py,dashboard.py}
│   └── ui/
│       ├── __init__.py
│       ├── app.py
│       ├── review.py
│       └── static/  (HTML, CSS, JavaScript, manifest, service worker and SVGs)
└── tests/
    ├── test_api.py
    ├── test_caseworker.py
    ├── test_applicant_review.mjs
    ├── test_action_plan.mjs
    ├── test_review_queue.mjs
    ├── test_e2e_flow.py
    ├── test_environment.py
    ├── test_rules.py
    ├── test_rag.py
    ├── test_ocr.py
    ├── test_answers.mjs
    ├── test_persistence.mjs
    ├── test_sw.mjs
    ├── test_synthetic_data.py
    ├── test_voice.mjs
    ├── test_voice_check.mjs
    └── test_framing.mjs
```

The MCP file defines an optional filesystem-server launch command and agent preferences. Starting the application does not start an MCP server.

## Third-Party License Attribution Table

The table lists the direct dependencies in the tested environment. Preserve upstream license, copyright and NOTICE files when redistributing software. Binary wheels and transitive dependencies can carry additional notices.

| Package | Version | License |
| --- | --- | --- |
| [haystack-ai](https://pypi.org/project/haystack-ai/2.14.0/) | 2.14.0 | Apache-2.0 |
| [sentence-transformers](https://pypi.org/project/sentence-transformers/3.4.1/) | 3.4.1 | Apache-2.0 |
| [transformers](https://pypi.org/project/transformers/4.48.3/) | 4.48.3 | Apache-2.0 |
| [torch](https://pypi.org/project/torch/2.2.2/) | 2.2.2 | BSD-3-Clause |
| [numpy](https://pypi.org/project/numpy/1.26.4/) | 1.26.4 | BSD-3-Clause |
| [rapidocr-onnxruntime](https://pypi.org/project/rapidocr-onnxruntime/1.4.4/) | 1.4.4 | Apache-2.0 |
| [httpx2](https://pypi.org/project/httpx2/2.18.1/) | 2.18.1 | BSD-3-Clause |
| [fastapi](https://pypi.org/project/fastapi/0.168.0/) | 0.168.0 | MIT |
| [starlette](https://pypi.org/project/starlette/1.10.0/) | 1.10.0 | BSD-3-Clause |
| [uvicorn](https://pypi.org/project/uvicorn/0.56.0/) | 0.56.0 | BSD-3-Clause |
| [pydantic](https://pypi.org/project/pydantic/2.14.4/) | 2.14.4 | MIT |
| [pytest](https://pypi.org/project/pytest/9.2.0/) | 9.2.0 | MIT |
| [python-multipart](https://pypi.org/project/python-multipart/0.0.34/) | 0.0.34 | Apache-2.0 |
| [pillow](https://pypi.org/project/pillow/13.0.0/) | 13.0.0 | MIT-CMU |

The optional MiniLM weights have a separate Apache-2.0 model license. Corpus passages are project-authored factual summaries with official-source links; citing an original publication does not relicense it under Apache-2.0.

RapidOCR uses the standard PP-OCRv4 detector and recognizer and the mobile v2.0 orientation classifier supplied with its wheel. Their hashes match the [RapidOCR model registry](https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/default_models.yaml). The [model license and attribution statement](https://github.com/RapidAI/RapidOCR/blob/main/python/MODEL_LICENSES.md) credits PaddleOCR and covers these weights under Apache-2.0. The service uses local ONNX Runtime inference and loads no OpenRAIL-M lite weights.

### OCR runtime dependencies

The tested RapidOCR installation also resolves the following packages in addition to NumPy and Pillow above. The repository distributes source code and dependency references. The Python environment, binary wheels and weights are excluded.

| Package | Version | License |
| --- | --- | --- |
| onnxruntime | 1.16.3 | MIT, with `ThirdPartyNotices.txt` |
| [opencv-python](https://pypi.org/project/opencv-python/4.9.0.80/) | 4.9.0.80 | MIT wrapper, Apache-2.0 OpenCV, bundled FFmpeg under LGPL-2.1 |
| Shapely | 2.2.0 | BSD-3-Clause, bundled [GEOS](https://libgeos.org/) under LGPL-2.1 |
| pyclipper | 1.4.0 | MIT |
| PyYAML | 6.0.4 | MIT |
| six | 1.17.0 | MIT |
| [tqdm](https://github.com/tqdm/tqdm/blob/master/LICENCE) | 4.70.1 | MPL-2.0 and MIT |

Before packaging a binary or container, review its actual libraries and license files, including OpenCV’s `LICENSE-3RD-PARTY.txt` and Shapely’s `LICENSE_GEOS`. Bundled libraries can differ by platform.

## Disclaimers & Responsible AI Statement

This independent hackathon project claims no government or TATT affiliation or endorsement. The prototype cannot award grants, guarantee payment or device availability, or replace professional and caseworker judgment.

The [Ministry’s adult grant guidance](https://www.social.gov.tt/disability-assistance-grant-adults/) requires applicants to be 18 or older and to have lived in T&T for the 3 years immediately before applying. We rechecked this guidance on **2026-12-30**. The other policy summaries record checks on **2026-12-15**. The historical 90-day processing estimate carries no guarantee. See the [technical note](docs/technical-note.md#corpus-provenance-and-corrections) for sources.

The profile cannot verify guardian eligibility, another child's similar-benefit amount, programme-specific certification, inability to earn, an official household Means Test, or receipt of a newly identified grant. Review triggers and explanatory notes keep these limitations visible. Outputs must remain preliminary until the responsible authority checks the evidence.

Keep real applicant records, identification and medical documents, credentials and secrets out of the repository. Check hosting, logs, access, retention, deletion and correction procedures before wider deployment. Haystack and Hugging Face telemetry are disabled by the retrieval module.

`.venv/`, local caches, `.env` and source PDFs are ignored; the authored `docs/solution-brief.pdf` is an exception. An ignore rule does not establish permission to use or publish a document.
