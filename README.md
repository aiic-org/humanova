# Social Protection and Assistive-Device Navigation Co-Pilot for Trinidad and Tobago

## Project Title & Overview

An open-source project for **AIIC Hackathon 2026–2027, Track 01: Inclusion**, supporting navigation of T&T social assistance information and TATT assistive-device pathways.

Humanova guides people through five steps to check adult and minor Disability Assistance, Public Assistance and TATT device support. Results show possible matches, reasons, sources and conflicting guidance. A separate document check screens photos for clarity and required wording. You can request a human review of the results. The portal keeps the original rule outcomes alongside reviewer decisions and a chronological audit history.

You can check your own circumstances and documents. The server processes answers, photos and optional names in memory. Running either check creates no case. Only **Send Pre-Assessment for Human Review** saves a limited summary in server memory. See [review access](#human-review) for who can see it. Use synthetic data for repository examples, testing, recordings and public demonstrations.

The prototype uses FastAPI, deterministic Python rules, eight attributed policy summaries, local Haystack retrieval and CPU-based RapidOCR.

`ELIGIBLE` means that supplied declarations pass the prototype's modeled checks. It is a preliminary navigation result; the Local Board or TATT verifies evidence and makes the official decision. Read each result's reasons, missing requirements and review triggers.

The [technical note](docs/technical-note.md) and [responsible AI statement](docs/responsible-ai.md) describe the implementation. The [solution brief PDF](docs/solution-brief.pdf) remains the Phase 1 concept draft.

Project-authored code and documentation use the [Apache License 2.0](LICENSE). Upstream software, model weights and cited government publications retain their respective rights.

## W3C WAI Accessibility Standards

The interface targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/) with additional high contrast and target size goals. It uses native form controls, keyboard navigation, visible focus, a skip link and live result announcements. **Accessibility** offers high contrast, 100%, 150% or 200% text and Easy Read wording.

Use **Listen** for questions and **Read results aloud** for the summary, guidance and next steps. Press the same button again to stop, even during a pause. Samantha (US English) reads at 0.7× speed, with short pauses between sentences and longer pauses between questions and results. Spoken camera directions use the same voice and speed. If your browser doesn’t offer Samantha, you can still read the text on screen or use a screen reader.

Press the microphone once to speak a number or name your current benefits. Press it again or use Escape to stop. Your browser may ask for microphone permission and [process speech remotely](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Review the filled answer before continuing. All tasks also work with typed answers and selections. The [Orca and Firefox walkthrough](docs/screen-reader-walkthrough.md) records what the screen reader announced, the fixes verified during testing and suggested follow-up checks.

Jump between the programme headings to hear each result with its programme name. If a request fails, the form returns focus to the retry control and links it to the error. A rejected upload clears the file and optional name, so choose the photo again and re-enter the name if needed.

### Take a photo with spoken guidance

1. Open **Document check**, choose the document type and select **Use guided camera**. If you prefer your screen reader, turn off **Speak directions aloud**.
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

Open [Humanova on localhost](http://127.0.0.1:8000/). No API key or paid service is needed. After the first online load, the service worker can reopen the blank form offline. Both checks require a connection to the running server. Reloading clears answers. Press Ctrl+C to stop the server.

For **Document check**, choose a single JPEG, PNG or WebP up to 10 MiB and 16 megapixels. Each side must be at least 500 pixels. Enter the printed name only if you want to check whether the reader can find it. The server returns checks and feedback without raw text. A signature label does not authenticate a signature.

### Human review

After checking eligibility, optionally select a district and office visit accommodations. Select **Include my latest document check** to share its result and missing field labels. The photo, name and extracted text stay out of the review. Select **Send Pre-Assessment for Human Review** to submit. The server recomputes your results from your answers and keeps the summary without the original form. No application goes to an agency.

**Local review is the default.** Follow the case link to review the summary in person with someone you trust. A session cookie lets this browser open its own cases and record decisions under a selected role. Anyone using the same browser session has that access. Use **Clear this session** on the portal queue to delete those cases and reset the examples before handing the device to another person. **Start again** clears the citizen form only.

**Staff review is optional.** To let reviewers work from another browser, set `HUMANOVA_CASEWORKER_KEY`, `HUMANOVA_ADVOCATE_KEY` or both in the server environment before startup. Generate a separate random secret for each enabled role with a password manager. Each key needs at least 32 printable ASCII characters without spaces. Keep keys out of the repository. Share each key securely only with its intended reviewers. Use HTTPS outside localhost.

With either key configured, the queue starts empty. Applicants can submit without a key and receive a reference. Reviewers open `/caseworker` on the same service and sign in with their role’s key. Both roles can see all submitted summaries and make decisions. Sign out when finished. Role keys do not identify individual staff members.

Run one server process. Restarting it clears all submissions, decisions and session access. The [privacy guidance](docs/responsible-ai.md#human-review-and-accountability) explains the limits of these controls.

### Try the local examples

1. Open the [review portal](http://127.0.0.1:8000/caseworker). Choose **Contradiction alerts only** and open `SYNTH-CASE-001` for the Princes Town example. Expand the adult grant outcome and both policy sources.
2. Choose a role and an action, then give a reason of at least five characters. An override also requires a programme and a new status. Check the audit log for the transition. The original report remains available.
3. For a demonstration, use [a watermarked document](examples/synthetic_docs/) and [an example profile](data/synthetic_personas.json) to run through the citizen flow. Choose whether to include the document check when you send the results for review.

See [data/README.md](data/README.md) for the ten examples and regeneration command.

### Run the tests

Run `pytest -v` for Python checks. With Node.js 24, run `node --test tests/test_*.mjs` for numeric answers, speech, camera framing, automatic capture timing and offline caching.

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

The evaluator performs no network, file or model calls. This example passes the modeled adult-grant checks, flags the conflicting form criteria, and produces a preliminary TATT Option 1 referral. TATT still needs to confirm actual disability-grant receipt.

### Local citations and explanations

```python
from src.rag.pipeline import PolicyCitationRetriever

retriever = PolicyCitationRetriever(offline=True)
citations = retriever.retrieve_citations('Why does the adult form say 40+?', top_k=3)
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
├── examples/synthetic_docs/  (four watermarked PNGs)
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
    ├── test_e2e_flow.py
    ├── test_environment.py
    ├── test_rules.py
    ├── test_rag.py
    ├── test_ocr.py
    ├── test_answers.mjs
    ├── test_sw.mjs
    ├── test_synthetic_data.py
    ├── test_voice.mjs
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

The corpus records source checks on **2026-12-15**, with supporting URLs and source notes. The adult webpage's 18+/3-year criteria conflict with the linked form's 40+/20-year criteria; the prototype flags that discrepancy for review. No verified official declaration establishes that the form is erroneous. The 90-day processing statement comes from historical Ministry guidance and is not a guaranteed deadline. See the technical note for source and pagination corrections.

The profile cannot verify guardian eligibility, another child's similar-benefit amount, programme-specific certification, inability to earn, an official household Means Test, or receipt of a newly identified grant. Review triggers and explanatory notes keep these limitations visible. Outputs must remain preliminary until the responsible authority checks the evidence.

Keep real applicant records, identification and medical documents, credentials and secrets out of the repository. Check hosting, logs, access, retention, deletion and correction procedures before wider deployment. Haystack and Hugging Face telemetry are disabled by the retrieval module.

`.venv/`, local caches, `.env` and source PDFs are ignored; the authored `docs/solution-brief.pdf` is an exception. An ignore rule does not establish permission to use or publish a document.
