# Humanova

**Social Protection and Assistive-Device Navigation Co-Pilot for Trinidad and Tobago**

Humanova helps people with disabilities and caregivers find grants and phone subsidies. In five steps, they get a personal plan that shows what to do first, what to bring and who to contact.

[Try Humanova live](https://humanova-z8h7.onrender.com) · [Watch the captioned YouTube demo (2:45)](https://youtu.be/diMDIoRcLII) · [Read the three-page brief](docs/solution-brief.pdf) · [Run locally](#run-locally)

[AIIC Open-Source AI Hackathon 2026–2027 · Track 01 · INCLUDE-TT](https://aiicentre.com/hackathon/briefs/include-tt.html) · [Source code](https://github.com/aiic-org/humanova)

## Would you apply at 25 if the form said 40?

Consider a 25-year-old in Princes Town who has lived in T&T for four years. The [Ministry’s adult disability grant page](https://www.social.gov.tt/disability-assistance-grant-adults/) sets the minimum age at **18** and requires **three years** of residence. The [form linked on that page](https://www.social.gov.tt/wp-content/uploads/2020/10/Disability-Assistance-Grant-Application-Form-Adults-v2.pdf#page=2) says **40** and **twenty years**. The form alone suggests a 15-year wait just to meet the age requirement.

Humanova follows the Ministry’s page and [social services guide](https://social.gov.tt/wp-content/uploads/2023/09/Guide-for-Social-Services-PART-1-2023.pdf#page=6). **This applicant meets both requirements today.** Their checklist explains what the doctor’s report must say and which records to take to the Local Board. Once they receive the grant, they can use proof of payment to apply for [up to TT$900 towards a phone](https://tatt.org.tt/wp-content/uploads/2025/10/Universal-Service-Initiative-for-PwDs-Implementation-Plan-Jan-2025.pdf#page=13).

## Community and mentor feedback

For someone facing two conflicting sets of rules, the real test is whether they can work out what to do next on their own.

We brought Humanova to all three AIIC mentor clinics during the 25-day build. That gave us expert feedback while we could still act on it, and our mentor could see the application evolve from one session to the next. **By the third clinic, our mentor had given Humanova their full approval.**

The strongest sign of Humanova’s value came from the people it was built for. Six blind and visually impaired people from the Trinidad and Tobago Blind Welfare Association (TTBWA) used Humanova independently. They singled out the voice check, high contrast and personal action plan.

Then they asked a question that went beyond the competition. **Could they keep using Humanova after the hackathon?**

That is our hope too. We want Humanova to continue after the hackathon and grow into a service that helps people with disabilities across Trinidad and Tobago—wherever they live—find clear guidance, prepare with confidence and take practical steps towards the support available to them. The live website and open-source code give government and community partners a foundation to build on, so this work can reach people nationwide.

[Hear Daniella Salvatore describe her experience (MP3)](docs/community-feedback/Feedback_From_Daniella_Salvatore.mp3).

## Review the submission

| Start here | What to look for |
| --- | --- |
| [YouTube demo · 2:45](https://youtu.be/diMDIoRcLII) · [Offline MP4](assets/humanova-captioned.mp4) · [Transcript](docs/demo-script.md) · [English captions](docs/demo.en.srt) | Follow one applicant from the conflicting form to a reviewer’s reply. The offline MP4 has on-screen captions and no audio. |
| [Project summary](docs/project-summary.md) · [Brief in plain text](docs/solution-brief.md) | See how a Local Board pilot would measure repeat visits for missing paperwork. |
| [Community feedback](docs/community-feedback.md) · [Screen-reader walkthrough](docs/screen-reader-walkthrough.md) | Read what local users valued and follow a keyboard user through a case. |
| [Technical note](docs/technical-note.md) · [Responsible AI and inclusion](docs/responsible-ai.md) | Trace a result to its rules and sources, then see what the applicant shares with a reviewer. |
| [Try the Princes Town case](#try-the-princes-town-case) · [User guide](docs/user-guide.md) · [Release audit](docs/audit-report.md) | Reproduce the workflow and verify the results of 250 Python and 71 JavaScript tests. |

Use the [local build](#run-locally) to reproduce the audited results. For testing, use the [ten fictional applicants and four watermarked documents](data/README.md) that come with Humanova.

## What Humanova does

One check covers the adult and child Disability Assistance Grants, Public Assistance and the assistive phone subsidy from the Telecommunications Authority of Trinidad and Tobago (TATT). When two grants require the same paperwork, Humanova lists it once. Applicants can tick off tasks, print their plan or save it as a PDF.

### How Humanova meets [AIIC’s six judging criteria](https://aiicentre.com/hackathon/guides/participant-guidance.html#section-13)

| Judging area | Evidence from Humanova |
| --- | --- |
| **Public-service value for INCLUDE-TT** | Humanova puts the [National Policy’s call for accessible information and technical aids](docs/solution-brief.md#why-this-matters-locally) into practice. Applicants can hear grant guidance in plain language and learn how to use proof of grant receipt to apply for **up to TT$900 towards an assistive phone**. |
| **Working prototype** | [Try the Princes Town case](#try-the-princes-town-case) twice. The first plan starts with the grant application. Mark the grant as already received and the plan goes straight to TATT, lists the proof to send and skips a second medical report. |
| **Technical quality, feasibility and documentation** | The [release audit](docs/audit-report.md#verification-results) records **321 passing tests** and a complete applicant-to-reviewer workflow on a clean installation. [Tests across midnight in T&T](tests/test_api.py) show the new grant rates taking effect on 1 January 2027 while earlier cases keep their original amounts. |
| **Open-source reuse** | An agency can [run Humanova locally](#run-locally) without a paid service or API key, adapt the [programme rules](src/engine/rules.py) under [Apache 2.0](LICENSE) and test changes with [ten fictional applicants and four sample documents](data/README.md). |
| **Responsible AI, privacy and security** | A document warning leaves the grant result unchanged. Applicants can share it for [priority review](docs/audit-report.md#what-the-browser-demonstrated) without sharing the photo, name or extracted text. [Staff reviewers](docs/responsible-ai.md#human-review-and-accountability) sign in and must explain any change. |
| **Accessibility and demonstration** | [Six blind and visually impaired people in T&T](docs/community-feedback.md) used Humanova independently. They valued voice input, high contrast and the personal plan. The [captioned 2:45 walkthrough](https://youtu.be/diMDIoRcLII) follows one applicant from conflicting guidance to a reviewer’s reply. |

### How Humanova uses AI

Humanova uses AI to read documents and find policy guidance. A separate Python rules engine makes the programme checks reproducible.

- **Document checks.** [RapidOCR](src/ocr/validator.py) reads printed text on the Humanova server. Image checks flag blur and low resolution. The checker looks for expected wording on medical reports, birth certificates, national IDs and bank passbooks, then tells the applicant what to check or photograph again.
- **Policy search.** [Haystack](src/rag/pipeline.py) searches local policy summaries by keyword or, with [MiniLM](#optional-semantic-search), by meaning. The app checks the source ID for each programme. Applicants can open **Rules and sources** to see the team’s summary, review date and official links.
- **Programme results.** The rules apply equally to spoken and typed answers. Each result explains which requirements the applicant meets and which details need checking. [Reviewers](#human-review) record a reason for each change, and applicants can compare the update with their original result.

### Human review

Under **Ask for a review**, applicants can choose a district, request large print and decide whether to share their latest document check. Submitting the request creates a case in Humanova. Applicants submit formal applications separately to the Local Board or TATT for verification and a decision.

**Local review** lets an applicant work with a trusted person on the same device. Anyone in that browser session can see and update its cases. Choose **Clear this session** before sharing the device. [Staff review](docs/user-guide.md#configure-staff-review) lets reviewers sign in from a separate browser. See [case access and retention](docs/responsible-ai.md#human-review-and-accountability).

## W3C WAI accessibility standards

Humanova targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/). Local participants singled out the plain language, visible source dates, voice check, high contrast and personal action plan. [Kerryn Gunness](docs/community-feedback.md), a blind computer instructor at TTBWA, praised the site’s technical accessibility.

- **Read or listen.** Pictures and short prompts accompany each question. Choose high contrast or enlarge text to 150% or 200%. **Listen** reads questions aloud. **Read results aloud** includes the action plan.
- **Answer your way.** Use the keyboard, touch controls or [guided voice check](docs/user-guide.md#check-eligibility-by-voice). Every instruction, error and result appears on screen. Browser speech services may process audio or text remotely.
- **Photograph a document.** The [guided camera](docs/user-guide.md#take-a-photo-with-spoken-guidance) gives spoken and on-screen directions to centre the page. The preview stays in the browser until you choose **Check document**.

## Team and contributions

All three members of Team Humanova researched the programme rules, designed the applicant and reviewer workflows, wrote and tested the software, and helped document and deploy it. We reviewed each other’s work from the first prototype through accessibility testing and release.

### What a pilot would measure

The [National Policy on Persons with Disabilities](https://www.social.gov.tt/wp-content/uploads/2020/10/National-Policy-of-Persons-with-Disabailities-April-25-2019-1.pdf#page=29) calls for accessible information and technical aids. Our [proposed help desk pilot](docs/technical-note.md#real-world-data-collection-and-access-plan) would test whether Humanova helps applicants arrive with the right paperwork. Participating offices would compare the share of applications requiring a return visit for missing documents before and during the pilot, using aggregate counts.

## Installation & Local Setup Instructions

### Run locally

Use **Python 3.11** and a modern browser. The demo includes local OCR and keyword search. It needs no API key, database, paid service, model download or separate frontend build. Install the Python packages with an internet connection.

```sh
git clone https://github.com/aiic-org/humanova.git
cd humanova
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-demo.txt
python -m uvicorn src.ui.app:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log
```

If you already have the repo, start at the virtual environment step. On Windows PowerShell, use `py -3.11 -m venv .venv` and `.venv\Scripts\Activate.ps1`. Leave `HUMANOVA_CASEWORKER_KEY` and `HUMANOVA_ADVOCATE_KEY` unset for the walkthrough.

Open [Find help](http://127.0.0.1:8000/) or [Caseworker review](http://127.0.0.1:8000/caseworker). Stop the server with Ctrl+C. Each restart clears submitted cases and decisions. After the first load, the form can reopen offline. Checks and reviews require the server.

### Try the Princes Town case

1. **Find help.** Enter age 25, citizen or legal resident, four years of residence and zero months away. Choose a permanent, severe sight disability and a medical certificate. Enter TT$6,000 annual income and four people at home with adequate income. Answer no to caregiving and previous phone help. Leave existing grants empty.
2. **See my results.** The adult grant comes first. Open **Rules and sources**. The phone subsidy of up to TT$900 depends on proof of grant receipt. A possible grant match alone cannot establish receipt.
3. **Ask for a review.** Select Princes Town, then **Check a document first**. Choose **Medical certificate** and upload the [incomplete sample](examples/synthetic_docs/synthetic_medical_cert_missing_sig.png). The warning about a signature, stamp or date leaves the grant result unchanged.
4. **Return to the review request.** Under **Help at your visit**, choose big letters. Select **Include my latest document check**, then **Prepare my review on this device**. The warning raises review priority. The case excludes the photo, optional name and extracted text.
5. **Open for reviewer.** Choose the caseworker role and **Ask for more information**. Give a reason and write a message asking for a signed and dated report. Record the decision and choose **Return to applicant**. The applicant sees the message without the reviewer’s internal notes.

For a quicker check, open `SYNTH-CASE-001` in the [local review portal](http://127.0.0.1:8000/caseworker). Compare the [clear medical certificate](examples/synthetic_docs/synthetic_medical_cert_valid.png) with the incomplete one. The [user guide](docs/user-guide.md) covers voice controls, camera guidance, shared devices and staff review.

### More ways to explore

- [Follow the applicant guide](docs/user-guide.md) to resume a check, print a plan, upload a document or read a reviewer’s reply.
- [Configure staff review](docs/user-guide.md#configure-staff-review) to work across browsers. [Explore the case list](docs/user-guide.md#work-through-the-case-list) to filter cases, request information or revise a result.
- [Run the Python examples](examples/python.md) to evaluate a profile on a chosen date and retrieve policy citations offline.

### Run the tests

With the virtual environment active and Node.js 24 installed, run these commands from the repository root.

```sh
python -m pip check
python -m pytest -q
node --test tests/test_*.mjs
```

The [standard suite](tests/) checks the rules, policy citations, document reader, voice controls, offline form and review workflow. A separate [set of 26 document tests](examples/README.md) uses 15 published examples. On macOS with an incompatible Anaconda locale, run `env -u LC_ALL python -m pytest -q`.

### Optional semantic search

The default installation searches by words and numbers. To add local MiniLM embeddings, install [the full requirements](requirements.txt) with `python -m pip install -r requirements.txt`. The [retrieval example](examples/python.md#local-citations-and-explanations) covers the model cache and explicit download option.

The optional Intel Mac build uses a PyTorch version affected by a [checkpoint-loading advisory](docs/audit-report.md#licensing-and-security-findings). Use a trusted model cache. The [default installation](requirements-demo.txt) runs without PyTorch.

## Deploy the demo

Use a Python 3.11 web service with HTTPS and a single instance. From the project root, set the build command to `python -m pip install -r requirements-demo.txt`. Start one process with the port supplied by the host.

```sh
python -m uvicorn src.ui.app:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1 --no-access-log
```

Check that `/` and `/caseworker` open and that `GET /api/review-mode` returns `{"mode":"local"}` for the walkthrough. Keep the demo on synthetic data. Review [staff access](docs/user-guide.md#configure-staff-review) and [pilot requirements](docs/technical-note.md#deployment-beyond-the-demo) before wider use.

## Directory structure

The [rules](src/engine/), [policy retrieval](src/rag/), [document checker](src/ocr/) and [review queue](src/caseworker/) are separate Python modules. [FastAPI](src/ui/app.py) serves the browser interface and the API.

<details>
<summary>Explore the repository tree</summary>

```text
.
├── .agents/mcp_config.json
├── .gitignore
├── LICENSE
├── Problem and solution.txt
├── README.md
├── constraints-ocr.txt
├── requirements-demo.txt
├── requirements.txt
├── pytest.ini
├── assets/humanova-captioned.mp4
├── scripts/build-brief.cjs
├── data/
│   ├── .gitkeep
│   ├── policy_corpus.json
│   ├── README.md
│   ├── synthetic_personas.json
│   └── synthetic_generator.py
├── examples/
│   ├── README.md
│   ├── python.md
│   ├── prepare_public_documents.py
│   ├── test_public_documents.py
│   └── synthetic_docs/  (four offline test fixtures)
├── docs/
│   ├── .gitkeep
│   ├── LICENSE-DOCS
│   ├── attribution.md
│   ├── audit-report.md
│   ├── community-feedback.md
│   ├── community-feedback/  (participant recording)
│   ├── demo-script.md
│   ├── demo.en.srt
│   ├── project-summary.md
│   ├── screen-reader-walkthrough.md
│   ├── solution-brief.md
│   ├── solution-brief.pdf
│   ├── technical-note.md
│   ├── user-guide.md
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
    ├── test_easy_read.mjs
    ├── test_easy_read_contract.py
    ├── test_programme_details.mjs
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

The optional MCP configuration is independent of the application server.

</details>

## Third-Party License Attribution Table

Humanova uses [Apache 2.0 for code](LICENSE) and [CC BY 4.0 for original documentation, templates and synthetic examples](docs/LICENSE-DOCS). Third-party materials and participant recordings retain their own rights.

The [attribution inventory](docs/attribution.md) lists all 85 distributions in the audited environment, the [OCR and retrieval models](docs/attribution.md#models-and-data), the [licence terms for bundled binaries](docs/attribution.md#binary-redistribution) and [versions from a clean installation](docs/attribution.md#fresh-demo-installation).

<details>
<summary>View the 14 direct dependencies and their licences</summary>

The 31 December 2026 audit on Intel macOS covered the 11 packages in [requirements-demo.txt](requirements-demo.txt) and three optional packages in [requirements.txt](requirements.txt). Package names link to source code and versions link to release records.

| Upstream source | Installed release | Project license |
| --- | --- | --- |
| [haystack-ai](https://github.com/deepset-ai/haystack) | [2.14.0](https://pypi.org/project/haystack-ai/2.14.0/) | Apache-2.0 |
| [sentence-transformers](https://github.com/huggingface/sentence-transformers) | [3.4.1](https://pypi.org/project/sentence-transformers/3.4.1/) | Apache-2.0 |
| [transformers](https://github.com/huggingface/transformers) | [4.48.3](https://pypi.org/project/transformers/4.48.3/) | Apache-2.0 |
| [torch](https://github.com/pytorch/pytorch) | [2.2.2](https://pypi.org/project/torch/2.2.2/) | BSD-3-Clause |
| [numpy](https://github.com/numpy/numpy) | [1.26.4](https://pypi.org/project/numpy/1.26.4/) | BSD-3-Clause |
| [rapidocr-onnxruntime](https://github.com/RapidAI/RapidOCR) | [1.4.4](https://pypi.org/project/rapidocr-onnxruntime/1.4.4/) | Apache-2.0 |
| [fastapi](https://github.com/fastapi/fastapi) | [0.168.0](https://pypi.org/project/fastapi/0.168.0/) | MIT |
| [starlette](https://github.com/Kludex/starlette) | [1.10.0](https://pypi.org/project/starlette/1.10.0/) | BSD-3-Clause |
| [python-multipart](https://github.com/Kludex/python-multipart) | [0.0.34](https://pypi.org/project/python-multipart/0.0.34/) | Apache-2.0 |
| [uvicorn](https://github.com/Kludex/uvicorn) | [0.56.0](https://pypi.org/project/uvicorn/0.56.0/) | BSD-3-Clause |
| [pydantic](https://github.com/pydantic/pydantic) | [2.14.4](https://pypi.org/project/pydantic/2.14.4/) | MIT |
| [pytest](https://github.com/pytest-dev/pytest) | [9.2.0](https://pypi.org/project/pytest/9.2.0/) | MIT |
| [httpx2](https://github.com/pydantic/httpx2) | [2.18.1](https://pypi.org/project/httpx2/2.18.1/) | BSD-3-Clause |
| [pillow](https://github.com/python-pillow/Pillow) | [13.0.0](https://pypi.org/project/pillow/13.0.0/) | MIT-CMU |

</details>
