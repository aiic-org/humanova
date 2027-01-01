# Humanova responsible AI and inclusion statement

**AIIC Open-Source AI Hackathon 2026–2027 · Track 01 · INCLUDE-TT**

Documentation under [CC BY 4.0](LICENSE-DOCS) · Code under [Apache 2.0](../LICENSE)

**When Humanova can’t find a signature block, applicants can share the warning to give their case high priority. Their programme matches stay the same.** Humanova uses AI to read documents and find policy guidance. Applicants can see the reasons behind each result, correct an answer and decide what to share with a reviewer.

## Purpose and accountable decisions

Humanova is an independent service that helps adults with disabilities, children and their guardians, and caregivers in Trinidad and Tobago prepare applications. Applicants submit directly to the Local Board or the Telecommunications Authority of Trinidad and Tobago (TATT) for a decision.

Missing a match could discourage someone from seeking support. A false match could mean a wasted trip. The [Python rules](../src/engine/rules.py) explain which of four programmes match the answers and list any missing requirements. The labels `ELIGIBLE`, `CONDITIONALLY_ELIGIBLE` and `INELIGIBLE` describe this screening result. **Every result offers a route to human review**, including when none of the four programmes match.

Humanova shows a new disability grant applicant how to pursue TATT’s phone subsidy once they receive the grant. People already receiving the grant can go straight to the TATT checklist and skip a duplicate medical report. TATT verifies grant receipt and decides whether to award the subsidy.

## How Humanova handles conflicting guidance

Each of the [seven policy summaries](../data/policy_corpus.json) includes official links, source notes and the date the team checked it. Humanova presents the team’s wording unchanged. The agencies retain the rights to their publications.

**How Humanova resolves a conflict.** The [Ministry’s adult grant guidance](https://www.social.gov.tt/disability-assistance-grant-adults/), checked on 31 December 2026, sets age 18 and three years living in T&T immediately before applying. The [linked form, page 2](https://www.social.gov.tt/wp-content/uploads/2020/10/Disability-Assistance-Grant-Application-Form-Adults-v2.pdf#page=2) gives age 40 and 20 years. Humanova follows the webpage. A 25-year-old who has lived in T&T for four years passes both checks. The old wording has no effect on review priority. The Local Board can confirm which form to bring.

**How Humanova handles policy changes.** The server applies the [1 January 2027 grant increase](technical-note.md#corpus-provenance-and-corrections) using the assessment date in Trinidad and Tobago. The reviewer checks the separate threshold for similar child benefits with the Ministry. Humanova identifies the 90-day processing estimate as historical guidance.

**What people verify.** Policy owners should track changes and record the basis for each interpretation. Reviewers check the [evidence behind the applicant’s answers](technical-note.md#what-reviewers-verify), including medical certification, inability to earn, guardian eligibility, residence, other benefit amounts, the official Means Test and grant receipt.

## Local processing and optional models

The eligibility rules run independently of files, networks and models. Haystack searches public policy summaries with a locally cached MiniLM model or by words and numbers. Ranking measures relevance. Humanova also checks the designated source ID and returns an error if it is missing, protecting applicants from a citation for a different programme. Retrieval disables Haystack and Hugging Face telemetry. Only explicit `offline=False` permits a model download.

The web app uses the original summaries and links throughout. Python developers can add a separately labelled draft from a local generative model. The sources remain available even if generation fails. Verify any generated claims against those sources and review the model’s licence and data handling before use.

Treat retrieved text, uploaded documents and model output as untrusted data. They must not authorize actions or override application instructions.

## Privacy and synthetic data

The [example data generator](../data/README.md) creates ten fictional profiles and four watermarked documents independently of applicant records. Use these for demonstrations. The optional [published document checks](../examples/README.md) are a separate test set. Live answers and uploads never enter the generator, test data or policy index.

### Eligibility answers

The eligibility form asks about age, residence, disability, household circumstances, income and existing benefits. Applicants can complete it without giving a name, identification number or contact details. The server evaluates the answers in memory, retrieves citations using fixed public queries and releases the profile after the request.

The browser remembers text size and contrast in local storage. It keeps the eligibility answers and current step separately in this tab’s session storage. Anyone using this tab can resume the check, including after a reload or a visit to the portal. Browsers may also restore a closed tab. Before sharing the device, choose **Clear answers** during the check or **Start again** on the results page. These controls leave the display settings and any submitted cases in place.

The service worker caches only public interface files. Use localhost for single-device use and HTTPS for network access. Keep request bodies, cookies, authorisation headers and sensitive fields out of logs, telemetry, crash reports and model caches. Check the host for request buffering or automatic recordings before deployment.

### Document photos

Camera previews stay in the browser. Selecting **Check document** sends the photo and optional name to the Humanova server. It runs OCR in memory and returns fixed labels, measurements, name agreement and guidance. Humanova neither saves the document nor logs recognised text. Photos stay out of external OCR services.

The browser clears the upload and name fields after the request. The server wipes its mutable buffers. Python, native libraries and the operating system may retain other copies in memory.

RapidOCR can miss a word or mistake a printed label for a completed field. Background texture can affect blur scores, and the name check can match words in different places on a page. Applicants can retake the photo or ask for help. An officer verifies identity, dates, signatures, stamps and completeness.

### Voice and read-aloud

Pressing the microphone starts recognition, subject to browser permissions. A second press or Escape stops it. An inline note explains that the [browser’s speech service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) may process audio remotely. Check the filled answer, or type it to avoid sending speech.

**Start voice check** turns on a guided conversation. The microphone opens after each question and closes before Humanova repeats the answer it understood. Say “go back” to correct it. Only a spoken confirmation at the end sends the answers for evaluation in this mode. Humanova saves the same form draft as for manual entry and keeps no recordings or transcripts. Choosing **Stop voice check**, hiding the tab or leaving the check ends the conversation. Returning to the tab does not restart the microphone.

Read-aloud prefers Samantha and then English voices installed on the device. If the browser uses a [remote voice](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), its speech service may process the text being read, including spoken answer confirmations and result descriptions. Avoid reading sensitive information aloud in shared spaces.

## Human review and accountability

**Ask for a review** opens the review options. The form identifies who can see the summary. A case is created only when the applicant chooses **Prepare my review on this device** or **Send my results for a person to check**. The server receives the answers again to recompute the assessment. It assigns a random reference and keeps the results, review triggers, policy citations, chosen district and visit accommodations in memory. The latest document check contributes only selected flags and fixed labels if the person chooses to include it. Later document checks never update an existing submission.

Submitted cases omit the applicant's name, original form, disability category field, photos, filenames and recognized text. The results can still reveal health or financial circumstances. A combination of district, visit arrangements and results could identify someone in a small community. Treat the summary and notes as sensitive.

- **Local review** uses a browser session cookie. A person with that browser session can see the submissions and case history and record decisions under either role. This supports in-person review with someone the applicant trusts. Use **Clear this session** on **My review** or in the queue to clear the current tab’s eligibility answers, remove the session's cases and decisions from the server and reset the examples. Clear any drafts in other tabs before sharing a device. Resetting the form or losing the cookie does not erase a submitted summary.
- **Staff review** uses a separate queue that starts empty. Each enabled role has a key. Reviewers must sign in to list or open cases and record decisions, and the server checks the role on each decision. Anyone holding a valid key can see all submissions and act in that role. Signing out clears the portal view and key from the page. Summaries and decisions remain in server memory until restart.

**My review** shows the original results, the latest decision’s message, status, changes and next steps. The applicant view excludes the reviewer’s rationale, visit notes and audit history. Anyone using the submitting browser session can read the update. The tab stores the reference separately from the eligibility draft. In staff mode a separate session cookie grants access to this case’s update only. Use **Clear my access** to revoke it and clear this tab’s answers before sharing a device. **Start a new check** leaves access in place. The reference alone cannot restore access once the session ends.

Priority sets the order of review. A shared failed document check gives a case high priority so an officer can help correct the document. A missing certification by itself gives medium priority. Within each group, new cases appear first. Reviewers should check wait times so older cases receive attention.

Each referral, deferral, request for information or override requires a written reason of at least five characters. The server records the reviewer’s role and action in a frozen audit entry and returns independent copies to clients. An override preserves the original calculation alongside the changed outcome. The log identifies roles only and clears on restart.

Keep names, contact details and identifiers out of the officer rationale, visit arrangements and messages to applicants. Validation rejects obvious contact information and long numbers. Reviewers must also check for identifying details. See [review setup](user-guide.md#configure-staff-review).

## Inclusion and accessibility

**Six blind and visually impaired people from the Trinidad and Tobago Blind Welfare Association used Humanova independently.** They praised the clear wording, high contrast, voice check, source dates, personal action plan and mobile experience. They asked whether they could keep using Humanova after the hackathon. The team secured permission to share this [feedback and recording](community-feedback.md). Use names, quotes and recordings only within the agreed scope.

The full service works without sound. Every question and response appears on screen, and applicants can type or select answers. Voice input, read-aloud and spoken camera directions offer additional ways to complete the same tasks.

Humanova targets [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) with plain language, pictures, text sizes up to 200%, high contrast, visible keyboard focus, labelled inputs and linked errors. The [Orca and Firefox walkthrough](screen-reader-walkthrough.md) records keyboard and screen-reader checks. In the [release audit](audit-report.md#what-the-browser-demonstrated), all 12 tested states fit a 320 CSS pixel viewport at 200% text with high contrast enabled.

### Bias and practical barriers

| Who may face a barrier | What could go wrong | How to respond |
| --- | --- | --- |
| People with multiple disabilities | The single disability field can miss a visual or hearing impairment relevant to TATT Option 2. | Request review even after a negative match. Reviewers should check both routes with the applicant. |
| People with different accents or speech patterns | A browser can mishear a number or local term and change the result. | Check the repeated answer, go back, or switch to the keyboard or touch controls. Test speech with volunteers on their own devices. |
| People using older cameras or handwritten reports | Glare, handwriting or a different form layout can cause an unnecessary retake. | Offer a file upload or in-person document review. Track both false warnings and missed errors during a pilot. |
| People with limited data or no private device | A cached form can reopen offline, but checking results, reading documents and requesting review require a connection to the server. | Offer assisted intake and a printed action plan. Treat the printout as private. |

## Evaluation before wider deployment

1. **Validate the guidance.** Ask Local Board and TATT reviewers to test fictional cases with conflicting sources or missing evidence. Verify each citation, flag outdated sources and withhold unsupported guidance.
2. **Measure independent use.** Observe whether participants can identify the next step, correct a document or voice error and retrieve a reply. Compare the barriers people encounter across devices and input methods.
3. **Assign responsibility.** Establish individual staff accounts, case assignment, referral authority and evidence review. Confirm requests reach the right person and define appeals, protected audit retention, corrections, deletion and incident response.

See the [proposed pilot and data plan](technical-note.md#real-world-data-collection-and-access-plan), [audit report](audit-report.md) and [setup and attribution](../README.md).
