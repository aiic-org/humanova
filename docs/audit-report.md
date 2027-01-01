# Humanova release audit

**31 December 2026 – 1 January 2027 · AIIC INCLUDE-TT · [CC BY 4.0](LICENSE-DOCS)**

**All 250 Python and 71 JavaScript tests passed.** A clean installation also completed the 24-step browser walkthrough from an applicant’s first answer to a reviewer’s reply. The audit covered the [local submission](../README.md#run-locally) based on `ebf13e1` on Intel macOS.

## Verification results

| Check | Observed result |
| --- | --- |
| Python 3.11.7 and pytest 9.2.0 | The full environment passed **250 tests** in 37.39 seconds with `env -u LC_ALL .venv/bin/pytest -v`. A second run on 1 January passed all 250 in 26.47 seconds. |
| Clean installation | A separate virtual environment installed [the demo requirements](../requirements-demo.txt) with an empty model cache and no PyTorch. `python -m pip check` passed. `env -u LC_ALL python -m pytest -q` passed **250 tests** in 93.70 seconds. The [inventory](attribution.md#fresh-demo-installation) records version differences. |
| Node.js 24.4.1 | `node --test tests/test_*.mjs` passed **all 71 tests** with zero cancellations or skips. |
| Additional [published document checks](../examples/README.md) | `env -u LC_ALL .venv/bin/pytest -v examples/test_public_documents.py` passed **26 additional tests in 127.22 seconds** using 15 local published examples. |
| Dependency consistency | `.venv/bin/python -m pip check` reported no broken requirements. All 85 installed distributions have versioned entries in the [inventory](attribution.md). |
| Live HTTP on 127.0.0.1 | Single-process Uvicorn completed startup. `GET /` and `GET /caseworker` returned **200**. `POST /api/evaluate` returned **200**. `POST /api/cases` returned **201** and a same-session GET returned the same pending assessment with **200**. API responses used `no-store`. |
| Retrieval | Cached MiniLM ran locally with seven indexed records. The adult age and residence query ranked the adult programme first. The browser flow also completed with an empty model cache and lexical retrieval. |
| Hosted version | On 1 January the [Render site](https://humanova-z8h7.onrender.com/) returned HTTP 200 and served service worker v27. [Run locally](../README.md#run-locally) to reproduce the audited v30 build. |
| Demo | The [local walkthrough](../assets/humanova-captioned.mp4) runs **2:45**. It uses 20 browser captures, six graphics, [42 timed cues](demo.en.srt) and a [text transcript](demo-script.md). The applicant and certificate are fictional. The closing question paraphrases feedback from six people who tried Humanova independently. The MP4 has on-screen captions and no audio track. All cue times and the 347 words of the transcript matched the walkthrough. |

**The grant rates changed on schedule.** Using the system clock, the local API returned TT$2,000 for the adult example on 31 December and **TT$2,250** on 1 January. The browser displayed the new adult amount. The child example returned **TT$1,750** on 1 January.

**Reproduction notes.** The macOS/Anaconda runner needs the locale workaround above. After an orderly Uvicorn shutdown, Python reported one semaphore to clean up in the cached embedding run only. Test repeated restarts on the intended host.

### What the browser demonstrated

Headless Chrome 159.0.8154.113 completed the five-step form with `SYNTH-TT-001`, checked an action-plan task, opened the adult grant sources and followed the TATT explanation. Uploading the [incomplete sample certificate](../examples/synthetic_docs/synthetic_medical_cert_missing_sig.png) triggered a warning about the signature, stamp or date block. The clean installation completed the walkthrough without downloading a model.

The applicant requested large print and chose to share the warning. The local reviewer saw a high-priority case and requested more information. **My review** displayed the message and omitted the reviewer’s rationale and visit note. The case request excluded the scan, filename, optional name and raw OCR output. The entire flow ran locally.

[Axe-core 4.10.3](https://github.com/dequelabs/axe-core/tree/v4.10.3) (MPL-2.0) reported **zero violations across 12 states** per run at 1440 × 810 with WCAG 2.0 A/AA, 2.1 A/AA and 2.2 AA tags. These desktop checks ran with service workers blocked.

Axe left colour contrast unresolved in 10 states, so a separate Chrome run compared text colours with background pixels sampled from screenshots. The lowest sampled ratio over the illustrated header was **6.98:1**. All three filled reviewer fields measured **13.71:1**. With high contrast and 200% text enabled, the home header measured **21:1** and all 12 states fit a 320 CSS pixel viewport without horizontal page scrolling. Tab focused the skip link with an outline at least 3 CSS pixels wide. Enter moved focus to the main content.

These results cover the tested states and rules. The [screen-reader walkthrough](screen-reader-walkthrough.md) and [community feedback](responsible-ai.md#inclusion-and-accessibility) document how people used the interface.

## Solution brief

The [PDF](solution-brief.pdf) spans **three A4 pages**. [PDF.js 5.3.31](https://github.com/mozilla/pdf.js/tree/v5.3.31) (Apache-2.0) confirmed selectable text, structural tags, language `en-TT` and all 13 links from the [Markdown](solution-brief.md). Text stayed within the page bounds. Visual review covered table clipping, headings and overlap on all three pages. The smallest gap above a footer was 68 CSS pixels.

Git tracks the brief through the `!docs/solution-brief.pdf` exception, verified with `git check-ignore -v --no-index` and `git ls-files --error-unmatch docs/solution-brief.pdf`.

To rebuild from the three page markers with Node.js, npm and Chrome installed, run the [renderer](../scripts/build-brief.cjs) from the project root. It uses the app’s icon and coastal illustration and checks spacing and page count with the installed fonts before replacing the PDF.

```sh
npm install --prefix tmp/brief --no-save showdown@2.1.0 playwright-core@1.57.0
NODE_PATH="$PWD/tmp/brief/node_modules" node scripts/build-brief.cjs
```

## Policy checks

- Humanova applies the [adult grant webpage](https://www.social.gov.tt/disability-assistance-grant-adults/) criteria of age 18 and three years of residence. The 25-year-old applicant in Princes Town passes both checks. The higher thresholds on [page 2 of the linked form](https://www.social.gov.tt/wp-content/uploads/2020/10/Disability-Assistance-Grant-Application-Form-Adults-v2.pdf#page=2), age 40 and twenty years of residence, have no effect on the result or review priority.
- The Finance (No. 2) Act 2026 [changes the two monthly rates](https://printery.gov.tt/e-gazette/2026/Acts/Act%20No.%2028%20%20of%202026%20-%20The%20Finance%20%28No.%202%29%20Act%2C%202026.pdf#page=7) [from 1 January 2027](https://printery.gov.tt/e-gazette/2026/Acts/Act%20No.%2028%20%20of%202026%20-%20The%20Finance%20%28No.%202%29%20Act%2C%202026.pdf#page=46). The adult amount moves from TT$2,000 to TT$2,250 and the child amount from TT$1,500 to TT$1,750. Tests cover 03:59:59 and 04:00:00 UTC, which straddle midnight in T&T. They verify the API, stored cases, guidance and citations. Prior cases retain their assessed amounts.
- The [child grant page](https://www.social.gov.tt/disability-assistance-grant-minors/) lists a separate TT$1,500 threshold for a similar benefit. Humanova prompts reviewers to confirm this threshold with the Ministry independently of the new payment amount.
- The [live TATT page](https://tatt.org.tt/universal-service/persons-with-disabilities-initiative/) confirmed the published contacts for email (`PWDs@tatt.org.tt`), Trinidad (688-8363 and 688-8136) and Tobago (722-1274 and 722-1502). The [2025 implementation plan, pages 12–15](https://tatt.org.tt/wp-content/uploads/2025/10/Universal-Service-Initiative-for-PwDs-Implementation-Plan-Jan-2025.pdf#page=12) specifies the disability grant for Option 1, the four-year interval and the evidence requirements.

## Licensing and security findings

The [inventory](attribution.md) covers 14 direct requirements, 65 resolved dependencies and six other installed distributions. Checks used `importlib.metadata`, installed licence and notice files, model metadata and binary build information. All three RapidOCR ONNX hashes matched the [model registry](https://github.com/RapidAI/RapidOCR/blob/main/python/rapidocr/default_models.yaml#L300-L358). The [OCR models](https://github.com/RapidAI/RapidOCR/blob/main/python/MODEL_LICENSES.md) and [cached MiniLM snapshot](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/tree/1110a243fdf4706b3f48f1d95db1a4f5529b4d41) declare Apache-2.0. No OpenRAIL-M model was identified.

**Source distribution.** The repository excludes wheels, weights and caches. The Intel Mac installation includes a GPL-3.0-or-later FFmpeg build, LGPL and MPL components and separate Intel IPP and MKL binary terms. Review the target build’s licences and notices before distributing binaries or a container.

**Checkpoint loading.** The [demo installation](../requirements-demo.txt) omits PyTorch. The optional full environment’s Intel Mac pin `torch==2.2.2` falls within [PyTorch’s checkpoint-loading advisory CVE-2025-32434](https://github.com/pytorch/pytorch/security/advisories/GHSA-53q9-r3pm-6pq6). The app accepts image uploads only. Its retriever requests SafeTensors and disables remote code. Use a trusted cache or the offline lexical fallback. Before deployment, review advisories for the full dependency set and test a supported patched stack on the target host.

## Repository hygiene

The initial review of the tree based on `ebf13e1` covered tracked, untracked and ignored project files outside `.venv/` and Git internals. It checked filenames, text patterns for secrets and contacts, image types, generated fixtures and the contents of reachable Git blobs. `git log -n 20 --stat` covered all seven commits. The history contained 133 reachable blobs. The largest was a 115,414-byte synthetic fixture.

- The scan found no credentials, private keys, environment files, real applicant records or committed model caches. Contact matches included official agency channels, test placeholders and an email address in Git author metadata.
- All four PNGs in `examples/synthetic_docs/` carry a visible watermark and matched the regenerated files byte for byte. All ten profiles matched the generator. The two SVGs are interface artwork. The release excludes local screenshots, published OCR examples, dependency caches, planning notes and temporary exports.
- **Community feedback is separate from the fictional fixtures.** The team confirmed approval to include the [named feedback](community-feedback.md) and [Daniella Salvatore’s recording](community-feedback/Feedback_From_Daniella_Salvatore.mp3). The [documentation licence](LICENSE-DOCS) grants no rights to reuse the recording. The captioned demo in `assets/` uses a fictional case.

### Staged submission

A clean export of the Git index passed all 250 Python and 71 JavaScript tests with the demo environment. The Python examples ran from that export. Every local Markdown link and heading reference resolved.

## Submission checks

The [INCLUDE-TT brief](https://aiicentre.com/hackathon/briefs/include-tt.html) and [participant guide](https://aiicentre.com/hackathon/guides/participant-guidance.html) require an accessible YouTube demonstration of at most three minutes and a platform submission by **1 January 2027 at 18:00 AST**.

1. Check the final video and caption timing. Use the [project summary](project-summary.md#demonstration) for the title and description, including the [assigned repository](https://github.com/aiic-org/humanova) link. Confirm the video plays signed out.
2. Link the YouTube video in the [README](../README.md) and push the reviewed files to the assigned repository. Check the three-page PDF and the other links as an authorised reviewer.
3. Submit the project details, repository and YouTube URL through the [AIIC platform](https://aiicentre.com/hackathon_pwa/) before the freeze.
