# Humanova screen-reader walkthrough

This historical test predates the single-press microphone and changes to review access. Current submissions receive a `CASE-` reference. The ten local examples retain their `SYNTH-CASE-` references. See [the current instructions](../README.md#human-review) for local and staff review.

On 20 December 2026, I completed a fictional intake, requested a human review and recorded decisions on the resulting case using **Orca 43.1 and Firefox ESR 153.9.0**. I also used the document checker, including its guided camera, an unreadable upload and a replacement certificate.

I sent keyboard commands to Firefox on an isolated Linux desktop and inspected Orca’s speech output log. The excerpts below are phrases Orca generated. Audio went to a silent device, so this test did not assess pronunciation, volume, interruptions or how the pacing felt to a listener. The app’s **Listen** feature is separate from Orca.

## What the reader announced

| Task | Observed result |
| --- | --- |
| Start and navigate | Orca identified the skip link, main content, navigation links and Accessibility controls. I used Tab, Shift+Tab, Enter and Space to operate controls and H and Shift+H to move between headings. |
| Enter numbers and correct an answer | On first focus, Orca said “How old are you? entry Enter your age in years required.” It gave no value or error for the blank field. Pressing Enter produced “Enter a number to continue.” Orca read back 4.5 years and 0 months after I entered them. Entering 37 months produced “Enter 36 or less.” |
| Select No | In browse mode, I pressed R to move from Yes to No on the citizenship question and Space to choose it. When I returned with Shift+Tab, Orca said “No.” and “selected radio button”. Continue led to step 2. |
| Complete all five steps | I followed the medical absence question after entering seven months abroad and the elapsed-years question after selecting a previous device. After retesting the step transition, Orca said “Where you live heading level 2.” and “Step 2 of 5.” once each. |
| Review eligibility | Orca read “We found 2 possible matches. An officer must confirm your eligibility.” I navigated all four programme headings, including the Easy Read outcomes “You may qualify” and “No match for now”. |
| Inspect reasons and evidence | Tab distinguished “Reasons and sources for Adult Disability Assistance” from the other three disclosures. I expanded a disclosure and reached the named policy links. External government pages were outside this test. |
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

The final headless Chrome run covered **42 citizen states and 20 caseworker states**. Axe-core 4.14.1 returned zero violations under the WCAG A and AA tags tested. The keyboard runs recorded 271 citizen focus events and 135 caseworker focus moves. Neither run reported JavaScript errors.

The Chrome checks included simulated microphone entry and denial, camera permission denial, off-centre guidance, automatic and manual capture, real OCR on synthetic images, offline retry and reload, reset, narrow layouts, contrast controls, all four officer actions, slow requests and failed requests. These are separate from the Orca walkthrough. The Python suite passed 180 tests and the JavaScript suite passed 21.

Axe could not resolve the contrast of the country label, title and introduction over the background artwork. I compared screenshots with and without the text. The lowest sampled ratio across the standard-colour eligibility and Easy Read document headers was 6.97:1. At 320 CSS pixels wide with 200% text and high contrast enabled, I scrolled each of the three elements into full view and measured 21:1 for each.

## Follow-up with screen-reader users

Invite blind users to try the tasks with audio enabled on a real phone and desktop. Check the pacing of Samantha’s 0.7× narration, taking and replacing a photo, finding the requested accommodation and checking a saved decision. Repeat with VoiceOver, NVDA and TalkBack on their respective platforms. This walkthrough does not establish WCAG conformance.
