# Social Protection and Assistive-Device Navigation Co-Pilot for Trinidad and Tobago

## Project Title & Overview

An open-source project for **AIIC Hackathon 2026–2027, Track 01: Inclusion**, supporting navigation of T&T social assistance information and TATT assistive-device pathways.

Phase 2 implements a deterministic Python pre-assessment engine for DAGA, DAGM, Public Assistance and TATT, an eight-record policy corpus with source notes, and local Haystack citation retrieval. No API keys or paid services are required. The frontend, OCR validator, caseworker dashboard and synthetic-data generator remain documented placeholders.

`ELIGIBLE` means that supplied declarations pass the prototype's modeled checks. It is a preliminary navigation result; the Local Board or TATT verifies evidence and makes the official decision. Read each result's reasons, missing requirements and review triggers.

See the [technical note](docs/technical-note.md) and [responsible AI statement](docs/responsible-ai.md). The [solution brief PDF](docs/solution-brief.pdf) remains the Phase 1 concept draft and does not describe the full Phase 2 implementation.

Project-authored code and documentation use the [Apache License 2.0](LICENSE). Upstream software, model weights and cited government publications retain their respective rights.

## W3C WAI Accessibility Standards

The planned interface targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/) using [W3C WAI guidance](https://www.w3.org/WAI/standards-guidelines/wcag/). No implemented interface or accessibility-conformance assessment exists yet.

Implementation and review should include semantic headings and labels, keyboard operation, visible focus, sufficient contrast, text resizing and reflow, understandable errors, and manual screen-reader testing with people with disabilities. Level AA requires all applicable Level A and AA success criteria.

## Installation & Local Setup Instructions

Python **3.11** is the tested interpreter. From the repository root:

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
pytest -v
```

On this macOS/Anaconda runner, unset its incompatible locale when invoking pytest:

```sh
env -u LC_ALL pytest -v
```

This addresses the documented [runner/readline locale issue](https://github.com/openai/codex/issues/14723). On Windows PowerShell, activate with `.venv\Scripts\Activate.ps1` and use `pytest -v`. Activate the environment in each terminal; use `deactivate` to exit.

Phase 2 verification: **126 tests passed**, with no failures or skips; `pip check` found no broken requirements. A separate integration check retrieved the form-discrepancy and TATT passages using the cached CPU MiniLM model with network connections blocked. These checks validate the tested implementation, not official eligibility decisions or complete test coverage.

The pinned Haystack, Sentence Transformers, Transformers and PyTorch versions retain CPU support for the workspace's Intel Mac. NumPy stays below 2 for compatibility with that stack. The additional official PyTorch index supplies CPU wheels on Linux/Windows; macOS uses its platform wheel. Other base dependencies remain unpinned. Review the full resolved environment before a release.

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
│   └── synthetic_generator.py
├── docs/
│   ├── .gitkeep
│   ├── solution-brief.pdf
│   ├── technical-note.md
│   └── responsible-ai.md
├── src/
│   ├── engine/{__init__.py,rules.py}
│   ├── rag/{__init__.py,pipeline.py}
│   ├── ocr/{__init__.py,validator.py}
│   ├── caseworker/{__init__.py,dashboard.py}
│   └── ui/{__init__.py,app.py}
└── tests/
    ├── test_environment.py
    ├── test_rules.py
    ├── test_rag.py
    └── test_ocr.py
```

`test_rules.py` covers pre-assessment personas and boundary cases; `test_rag.py` covers indexing, citations and fallback behavior. `test_ocr.py` reserves future OCR tests. The MCP file defines an optional filesystem-server launch command and agent preferences; saving it does not launch the server or establish host support for those preferences.

## Third-Party License Attribution Table

Versions below are the installed Phase 2 snapshot. Preserve upstream license, copyright and NOTICE files when redistributing software; direct dependencies are not a complete inventory of transitive or wheel-bundled components.

| Package | Version | License |
| --- | --- | --- |
| [haystack-ai](https://pypi.org/project/haystack-ai/2.14.0/) | 2.14.0 | Apache-2.0 |
| [sentence-transformers](https://pypi.org/project/sentence-transformers/3.4.1/) | 3.4.1 | Apache-2.0 |
| [transformers](https://pypi.org/project/transformers/4.48.3/) | 4.48.3 | Apache-2.0 |
| [torch](https://pypi.org/project/torch/2.2.2/) | 2.2.2 | BSD-3-Clause |
| [numpy](https://pypi.org/project/numpy/1.26.4/) | 1.26.4 | BSD-3-Clause |
| [fastapi](https://pypi.org/project/fastapi/0.168.0/) | 0.168.0 | MIT |
| [uvicorn](https://pypi.org/project/uvicorn/0.56.0/) | 0.56.0 | BSD-3-Clause |
| [pydantic](https://pypi.org/project/pydantic/2.14.4/) | 2.14.4 | MIT |
| [pytest](https://pypi.org/project/pytest/9.2.0/) | 9.2.0 | MIT |
| [python-multipart](https://pypi.org/project/python-multipart/0.0.34/) | 0.0.34 | Apache-2.0 |
| [pillow](https://pypi.org/project/pillow/13.0.0/) | 13.0.0 | MIT-CMU |

The optional MiniLM weights have a separate Apache-2.0 model license. Corpus passages are project-authored factual summaries with official-source links; citing an original publication does not relicense it under Apache-2.0.

## Disclaimers & Responsible AI Statement

This independent hackathon project claims no government or TATT affiliation or endorsement. The prototype cannot award grants, guarantee payment or device availability, or replace professional and caseworker judgment.

The corpus records source checks on **2026-12-15**, with supporting URLs and source notes. The adult webpage's 18+/3-year criteria conflict with the linked form's 40+/20-year criteria; the prototype flags that discrepancy for review. No verified official declaration establishes that the form is erroneous. The 90-day processing statement comes from historical Ministry guidance and is not a guaranteed deadline. See the technical note for source and pagination corrections.

The profile cannot verify guardian eligibility, another child's similar-benefit amount, programme-specific certification, inability to earn, an official household Means Test, or receipt of a newly identified grant. Review triggers and explanatory notes keep these limitations visible. Outputs must remain preliminary until the responsible authority checks the evidence.

Use fictional development examples. Do not commit applicant records, identification or medical documents, credentials, or secrets. Define consent, access, retention, deletion and correction processes before processing real personal data. Haystack and Hugging Face telemetry are disabled by the retrieval module.

`.venv/`, local caches, `.env` and source PDFs are ignored; the authored `docs/solution-brief.pdf` is an exception. An ignore rule does not establish permission to use or publish a document.
