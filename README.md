# Social Protection and Assistive-Device Navigation Co-Pilot for Trinidad and Tobago

## Project Title & Overview

An open-source project scaffold for **AIIC Hackathon 2026–2027, Track 01: Inclusion**. The planned co-pilot will help people and caseworkers navigate T&T social assistance information and TATT assistive-device pathways through accessible guidance and source-backed document support.

The repository currently provides module placeholders, dependencies, environment smoke tests, and draft planning documents. Policy rules, retrieval-augmented generation (RAG), optical character recognition (OCR), caseworker workflows, the user interface, and the synthetic-data generator are planned; no application service is implemented yet.

Start with the [technical note](docs/technical-note.md), [responsible AI draft](docs/responsible-ai.md), and [draft solution brief](docs/solution-brief.pdf). The Markdown documents provide the design context; no accessibility conformance is claimed for the PDF.

Project code is available under the [Apache License 2.0](LICENSE). Third-party packages and source documents retain their respective licenses and rights.

## W3C WAI Accessibility Standards

The planned interface targets [Web Content Accessibility Guidelines (WCAG) 2.2 Level AA](https://www.w3.org/TR/WCAG22/), following [W3C Web Accessibility Initiative (WAI) guidance](https://www.w3.org/WAI/standards-guidelines/wcag/). This scaffold has no implemented interface and makes no accessibility-conformance claim.

Development and review should address:

- Semantic headings, associated form labels, and text alternatives.
- Full keyboard operation, visible focus, and focus that remains unobscured.
- Adequate contrast, text resizing, and layouts that reflow on small screens.
- Clear instructions, accessible errors and status messages, and understandable language.
- Manual keyboard and screen-reader testing, alongside automated checks and feedback from people with disabilities.

Level AA conformance requires satisfying all applicable Level A and Level AA success criteria; this list is a starting point for implementation.

## Installation & Local Setup Instructions

Python **3.11** is the tested interpreter. From the repository root:

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
pytest
```

On Windows PowerShell, replace the activation command with:

```powershell
.venv\Scripts\Activate.ps1
```

Activate the environment in each new terminal session. Use `deactivate` to exit it. The test suite verifies that the declared runtime dependencies import successfully and disables Haystack telemetry during these checks; it does not validate application behavior or accessibility.

If pytest crashes while importing `readline` on macOS with Anaconda, run `env -u LC_ALL pytest`. This avoids the [runner locale issue](https://github.com/openai/codex/issues/14723) observed during initial setup.

Dependencies in `requirements.txt` are intentionally unpinned for this initial scaffold. Review resolved versions and licenses when updating dependencies, and introduce a reviewed lock file before a reproducible release. No API keys or `.env` file are required for the scaffold checks.

## Directory Structure

```text
.
├── .agents/
│   └── mcp_config.json
├── .gitignore
├── LICENSE
├── README.md
├── requirements.txt
├── assets/
│   └── .gitkeep
├── data/
│   ├── .gitkeep
│   └── synthetic_generator.py
├── docs/
│   ├── .gitkeep
│   ├── solution-brief.pdf
│   ├── technical-note.md
│   └── responsible-ai.md
├── src/
│   ├── engine/
│   │   ├── __init__.py
│   │   └── rules.py
│   ├── rag/
│   │   ├── __init__.py
│   │   └── pipeline.py
│   ├── ocr/
│   │   ├── __init__.py
│   │   └── validator.py
│   ├── caseworker/
│   │   ├── __init__.py
│   │   └── dashboard.py
│   └── ui/
│       ├── __init__.py
│       └── app.py
└── tests/
    ├── test_environment.py
    ├── test_rules.py
    └── test_ocr.py
```

The empty `__init__.py` files define the source packages. The other Python modules and domain test files are documented placeholders. The MCP configuration has an empty server map; it does not enable any connections. The `.gitkeep` files preserve shared directories in Git. The local `.venv/` directory and caches are ignored.

## Third-Party License Attribution Table

The versions below record the initial dependency snapshot; unpinned future installations can resolve differently. Package links provide upstream release metadata and license attribution.

| Package | Version | License |
| --- | --- | --- |
| [haystack-ai](https://pypi.org/project/haystack-ai/3.6.0/) | 3.6.0 | Apache-2.0 |
| [fastapi](https://pypi.org/project/fastapi/0.168.0/) | 0.168.0 | MIT |
| [uvicorn](https://pypi.org/project/uvicorn/0.56.0/) | 0.56.0 | BSD-3-Clause |
| [pydantic](https://pypi.org/project/pydantic/2.14.4/) | 2.14.4 | MIT |
| [pytest](https://pypi.org/project/pytest/9.2.0/) | 9.2.0 | MIT |
| [python-multipart](https://pypi.org/project/python-multipart/0.0.34/) | 0.0.34 | Apache-2.0 |
| [pillow](https://pypi.org/project/pillow/13.0.0/) | 13.0.0 | MIT-CMU |

Preserve upstream copyright, license, and NOTICE files when redistributing packages. This table covers direct dependencies; it is not a complete inventory of transitive dependencies or libraries bundled in binary wheels. Pillow's [upstream license](https://raw.githubusercontent.com/python-pillow/Pillow/main/LICENSE) identifies MIT-CMU.

## Disclaimers & Responsible AI Statement

This is an independent hackathon project, with no claimed government or TATT affiliation or endorsement. Planned guidance supports navigation and does not determine eligibility, approve applications, guarantee benefits or devices, or replace professional advice or a caseworker's judgment.

Before use with applicants, verify program requirements against current official sources, record source dates, make uncertainty clear, and route consequential decisions to a qualified human reviewer. Future AI and OCR outputs can be incomplete or incorrect; users and caseworkers must be able to inspect sources and correct extracted information.

Use synthetic or appropriately de-identified examples during development. Do not commit real applicant records, identification documents, medical information, credentials, or secrets. Obtain informed consent and establish appropriate access controls, retention rules, and human oversight before handling personal data. Evaluate future workflows for bias, exclusion, and accessibility with the communities they serve.

`.env`, local caches, and source PDFs matching `docs/*.pdf` are excluded by `.gitignore`, with an exception for the project-authored `docs/solution-brief.pdf`. An ignore rule does not grant permission to use or publish a document; confirm its rights and attribution requirements before adding source material.
