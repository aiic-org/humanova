# Responsible AI

**Phase 4 prototype.** People can use their own information for eligibility and document checks. They choose whether to submit a summary for human review.

## Purpose and accountable decisions

Support access to social-assistance information and assistive-device navigation in Trinidad and Tobago. This independent project claims no government or TATT affiliation or endorsement.

The deterministic engine's `ELIGIBLE`, `CONDITIONALLY_ELIGIBLE` and `INELIGIBLE` labels describe modeled pre-assessment outcomes. They do not award or refuse benefits, replace a Local Board decision, or prove an applicant's legal entitlement. Display the reasons, missing requirements and review triggers whenever results are presented.

A newly identified DAGA/DAGM route can produce a preliminary TATT referral without a duplicate medical report. TATT must still establish actual receipt of a qualifying disability grant and approve the subsidy. Unknown facts must remain visible for review.

## Evidence and uncertainty

The policy corpus contains seven project-authored factual summaries with official URLs, supporting sources, source notes and check dates. Retrieval preserves the project’s wording. Underlying publications retain their own rights.

The [Ministry’s adult grant guidance](https://www.social.gov.tt/disability-assistance-grant-adults/), rechecked on 2026-12-30, requires applicants to be 18 or older and to have lived in T&T for the 3 years immediately before applying. The older form criteria play no role in eligibility or review priority. The historical 90-day processing estimate carries no guarantee.

Review sources for changes before consequential use. Keep programme interpretations versioned and distinguish current guidance, historical information, prototype assumptions and official decisions. A retrieval score is a relevance ranking, not evidence that an answer or eligibility result is correct.

The shared profile does not establish programme-specific medical certification, inability to earn, guardian eligibility, permanent residence, another child's similar-benefit amount, an official Means Test or actual grant receipt. These limits must be resolved through suitable evidence and human review before an award or referral is acted on.

## Local processing and optional models

The engine makes no file, network or model calls. Citation retrieval disables Haystack/Hugging Face telemetry and defaults to cache-only CPU embeddings, falling back to lexical search without a model download. Explicit `offline=False` permits a public model download; no proprietary key or paid inference service is configured.

An optional local-model callable can add a labeled draft explanation. The original corpus summaries and source links remain included, and failures fall back to the extractive response. Such a draft can still contain unsupported statements; inspect it against the source block. The caller must keep that optional hook local and review any model's license and data handling.

Treat retrieved text, uploaded documents and model output as untrusted data. They must not authorize actions or override application instructions.

## Privacy and synthetic data

The [example data generator](../data/README.md) creates ten profiles and four watermarked documents independently of applicant records. Live answers and uploads never enter the generator, test data or policy index.

The eligibility form asks about age, residence, disability, household circumstances, income and existing benefits. It does not need an applicant's name, identification number or contact details. The server evaluates the form in memory and retrieves citations using fixed programme queries. It keeps no profile after the request.

The browser remembers text size and contrast in local storage. It keeps the eligibility answers and current step separately in this tab’s session storage. Anyone using this tab can resume the check, including after a reload or a visit to the portal. Browsers may also restore a closed tab. Before sharing the device, choose **Clear answers** during the check or **Start again** on the results page. These controls leave the display settings and any submitted cases in place.

Protect data while it travels to the server and while it is processed. Use localhost for single-device use and HTTPS for network access. Keep request bodies, cookies, authorization headers and sensitive fields out of logs, telemetry, crash reports and model caches. Check the hosting environment for request buffering or automatic recordings before deployment.

Camera previews stay in the browser. Selecting **Check document** sends the photo and optional name to the Humanova server. It runs OCR locally in memory, clears its mutable buffers and returns fixed labels, measurements, name agreement and guidance. It does not save documents, log recognized text or send photos to an external OCR service. The browser clears the upload and name fields after the request. The app cannot guarantee erasure of every copy in Python, native libraries or operating-system memory.

Text recognition can miss a word or mistake a label for a completed field. Blur scores can also be affected by background texture. The name check can match tokens in different places on a page. An officer must verify identity, dates, signatures, stamps and completeness. A failed photo check should lead to clearer instructions or human help. It never changes eligibility.

The service worker caches only public interface files. Pressing the microphone starts recognition directly. A second press or Escape stops it. Browser permission controls still apply. An inline note explains that the [browser’s speech service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) may process audio remotely. Check the filled answer, or type it to avoid sending speech.

**Start voice check** turns on a guided conversation. The microphone opens after each question and closes before Humanova repeats the answer it understood. Say “go back” to correct it. Only a spoken confirmation at the end sends the answers for evaluation in this mode. Humanova saves the same form draft as for manual entry and keeps no recordings or transcripts. Choosing **Stop voice check**, hiding the tab or leaving the check ends the conversation. Returning to the tab does not restart the microphone.

Read-aloud prefers Samantha and then English voices installed on the device. If the browser uses a [remote voice](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService), its speech service may process the text being read, including spoken answer confirmations and result descriptions. Avoid reading sensitive information aloud in shared spaces.

## Human review and accountability

**Ask for a review** opens the review options. The form identifies who can see the summary. A case is created only when the applicant chooses **Prepare my review on this device** or **Send my results for a person to check**. The server receives the answers again to recompute the assessment. It assigns a random reference and keeps the results, review triggers, policy citations, chosen district and visit accommodations in memory. The latest document check contributes only selected flags and fixed labels if the person chooses to include it. Later document checks never update an existing submission.

Submitted cases omit the applicant's name, original form, disability category field, photos, filenames and recognized text. The results can still reveal health or financial circumstances. A combination of district, visit arrangements and results could identify someone in a small community. Treat the summary and notes as sensitive.

- **Local review** uses a browser session cookie. A person with that browser session can see the submissions and case history and record decisions under either role. This supports in-person review with someone the applicant trusts. Use **Clear this session** on **My review** or in the queue to clear the current tab’s eligibility answers, remove the session's cases and decisions from the server and reset the examples. Clear any drafts in other tabs before sharing a device. Resetting the form or losing the cookie does not erase a submitted summary.
- **Staff review** uses a separate queue that starts empty. Each enabled role has a key. Reviewers must sign in to list or open cases and record decisions, and the server checks the role on each decision. Anyone holding a valid key can see all submissions and act in that role. Signing out clears the portal view and key from the page. Summaries and decisions remain in server memory until restart.

**My review** shows the original results, the latest decision’s message, status, changes and next steps. The applicant view excludes the reviewer’s rationale, visit notes and audit history. Anyone using the submitting browser session can read the update. The tab stores the reference separately from the eligibility draft. In staff mode a separate session cookie grants access to this case’s update only. Use **Clear my access** to revoke it and clear this tab’s answers before sharing a device. **Start a new check** leaves access in place. The reference alone cannot restore access once the session ends.

Priority controls queue ordering only. A failed document check raises priority so a reviewer can help the applicant correct the document. A high priority is never evidence against the applicant. A referral sends nothing to an agency and cannot award or refuse a benefit.

Each action records a role and requires a rationale. An override records the programme and changed outcome separately from the original calculation. The server appends a frozen audit entry for every change and returns independent copies to clients. The log exists only in the running process. It cannot serve as a durable audit trail.

Keep names, contact details and identifiers out of the officer rationale, visit arrangements and messages to applicants. Validation rejects obvious contact information and long numbers but cannot detect every identifier. Before wider deployment, establish individual staff accounts, case assignment and role-specific authority, evidence review, appeals, protected audit retention, deletion and correction procedures, and incident response. See [review setup](../README.md#configure-staff-review).

## Inclusion and accessibility

The interface targets WCAG 2.2 AA. It uses plain language throughout, with pictures alongside questions and results. It offers text resizing, high contrast, visible keyboard focus, labeled inputs, linked errors and spoken feedback. Automated checks cover both flows. Manual screen-reader testing and live speech checks with local accents are still needed.

Include people with disabilities and relevant community representatives in evaluation. Check whether limited connectivity, missing documents, language differences, communication needs or uncertain data create avoidable barriers. Provide human assistance and a correction path.

No accessibility conformance has been established for the prototype or its Phase 1 draft PDF.

## Evaluation before wider deployment

Review the rule personas and boundaries with qualified domain reviewers, including source conflicts and missing evidence. Test whether citations support the guidance, stale sources are identified, unsupported answers are withheld, and review triggers reach an accountable person.

Evaluate OCR-error correction, privacy controls, connector permissions, access restrictions and accountable sign-off before expanding the service. Passing unit tests does not establish effectiveness, fairness, legal compliance or accessibility.

See [technical-note.md](technical-note.md) for contracts and limitations, and [README.md](../README.md) for setup, examples and attribution.
