# Humanova screen-reader walkthrough

On 20 December 2026, I used **Orca 43.1 and Firefox ESR 153.9.0** to complete all five steps of a fictional eligibility check, request a human review and record decisions on the case. I also followed the camera prompts and replaced an unreadable upload with a sample certificate.

I sent keyboard commands to Firefox on an isolated Linux desktop and checked Orca’s speech log for the words and sequence of each announcement. The excerpts below come from that log. Audio went to a silent device, so the [follow-up tasks](#follow-up-with-screen-reader-users) include listening checks. Humanova’s **Listen** control works separately from Orca.

**Trying this today?** The [user guide](user-guide.md) covers the single-press microphone and [local and staff review](user-guide.md#human-review). New submissions now use `CASE-` references. The ten local examples keep their `SYNTH-CASE-` references.

## What the reader announced

| Task | Observed result |
| --- | --- |
| Start and navigate | Orca identified the skip link, main content, navigation links and Accessibility controls. I used Tab, Shift+Tab, Enter and Space to operate controls and H and Shift+H to move between headings. |
| Enter numbers and correct an answer | On first focus, Orca said “How old are you? entry Enter your age in years required.” It gave no value or error for the blank field. Pressing Enter produced “Enter a number to continue.” Orca read back 4.5 years and 0 months after I entered them. Entering 37 months produced “Enter 36 or less.” |
| Select No | In browse mode, I pressed R to move from Yes to No on the citizenship question and Space to choose it. When I returned with Shift+Tab, Orca said “No.” and “selected radio button”. Continue led to step 2. |
| Complete all five steps | I followed the medical absence question after entering seven months abroad and the elapsed-years question after selecting a previous device. After retesting the step transition, Orca said “Where you live heading level 2.” and “Step 2 of 5.” once each. |
| Review eligibility | Orca read “We found 2 possible matches. An officer must confirm your eligibility.” I navigated all four programme headings, including the Easy Read outcomes “You may qualify” and “No match for now”. |
| Inspect reasons and evidence | Tab distinguished “Reasons and sources for Adult Disability Assistance” from the other three disclosures. I expanded a disclosure and reached the named policy links. |
| Use the guided camera | I turned **Speak directions aloud** off. With a simulated camera, Orca said “Aim at the centre.” and “I can’t find the page. Use a light page on a dark surface.” After **Take photo now**, Orca announced “Photo ready. Camera off. heading level 3.” and “Choose Check document to send it or use the camera again to retake it.” before my next keystroke. |
| Recover from an upload error | Orca read “Photo of the document” once on focus. I used Firefox’s file chooser to select a malformed image. Orca read the retry instructions when focus returned to the chooser. I replaced the file with the synthetic medical certificate missing a signature. Heading and list navigation exposed “Check the photo again” and “signature, stamp or date.” |
| Request a review | I selected **Screen reader** as a visit accommodation. Orca announced the reference for the new synthetic case. I followed its link and heard “Screen reader” under **Requested accommodations**. |
| Filter and review cases | Orca announced the table dimensions, case links and filter results. An empty combination produced “No cases match. Try clearing the filters.” Clearing the filters restored all 11 cases, including the new one. |
| Open a case and return to the queue | In a fresh queue, I filtered for contradiction alerts. Orca said “Showing 4 of 10 cases” once. Opening a case produced “SYNTH-CASE-010 heading level 1.” and “Pending review.” once each. **Back to queue** restored focus to that case link. **Refresh** announced the filtered count once. |
| Correct a decision and check the history | A fictional contact detail in **Visit arrangements** returned focus there with corrective instructions. I recorded an override and heard the officer’s outcome in the disclosure. I also tested approval and a request for more information. After the confirmation fix, Orca read “More information requested. Decision recorded in the audit log for SYNTH-CASE-011.” I navigated the audit log and checked the status transitions. |

## What changed

- An error now gets a live announcement when pressing Enter leaves focus on the same field. Step changes expose the title and progress together. The results heading includes the summary as its description.
- Numeric questions use text fields with numeric or decimal keyboards. Required fields wait for submission before showing errors. The app checks whole numbers and ranges and preserves an explicit zero.
- The file picker has one label. With spoken camera directions off, the confirmation heading receives focus after capture. Shift+Tab returns to the file picker and Tab goes to the camera button. Replacing or clearing the photo removes the confirmation and leaves the camera instructions unchanged.
- The portal uses focus to announce the destination. It gives a loading message only after 700 milliseconds and keeps separate feedback for filters and Refresh.
- The skip link preserves the current view. Programme disclosures and official-source links identify their subject. Decorative symbols no longer add words to those control names in Chrome.
- Empty filters hide the empty table and explain how to recover. The portal identifies the note that needs correcting, shows the officer’s current outcome alongside the original assessment in the expanded view, and focuses a confirmation heading after saving. Orca previously announced only “statusbar” for the confirmation.

## Separate browser checks

The December walkthrough also covered **42 applicant and 20 caseworker interface states** in headless Chrome. Axe-core 4.14.1 reported **zero violations** under the WCAG A and AA tags tested. The keyboard runs recorded 271 applicant focus events and 135 caseworker focus moves, with zero JavaScript errors.

Chrome checks covered simulated microphone input and permission denial, camera permission denial, off-centre guidance, automatic and manual capture, OCR on synthetic images, offline retry and reload, reset, narrow layouts, contrast controls, all four officer actions, slow requests and failed requests. At the time, 180 Python and 21 JavaScript tests passed. See the [release audit](audit-report.md#verification-results) for the current test results.

To measure contrast over the background artwork, I compared screenshots with and without the country label, title and introduction. This covered the three elements Axe could not assess. The lowest sampled ratio across the standard-colour eligibility and Easy Read document headers was **6.97:1**. At 320 CSS pixels wide with 200% text and high contrast enabled, I scrolled each element into full view and measured **21:1** for all three.

## Follow-up with screen-reader users

Read [what six blind and visually impaired people in T&T said after using Humanova independently](community-feedback.md). For the next round, invite users to repeat these tasks with audio on, using VoiceOver, NVDA and TalkBack on their respective platforms.

- Listen for clear pronunciation, comfortable volume and interruptions. Check the pace of Samantha’s 0.7× narration.
- Take a photo, replace it and find the feedback on the new image.
- Request help for an office visit, find the request in the case and check a saved decision.

The [accessibility assessment](responsible-ai.md#inclusion-and-accessibility) explains how these checks support the WCAG 2.2 AA target.
