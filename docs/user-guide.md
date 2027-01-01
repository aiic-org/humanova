# Using Humanova

[Run locally](../README.md#run-locally) · [Demo case](../README.md#try-the-princes-town-case) · [Voice check](#check-eligibility-by-voice) · [Camera](#take-a-photo-with-spoken-guidance) · [Human review](#human-review) · [Staff setup](#configure-staff-review)

Start with **Find help**. In five steps, you’ll get a personal action plan and results for four programmes. You can also **Check a document** before a visit or [ask a person to review your results](#human-review). Use the [fictional profiles and sample documents](../data/README.md) to try each step.

## Accessibility

Choose **Accessibility** to turn on high contrast or set the text size to 100%, 150% or 200%. Your browser remembers these choices across visits, including in **Caseworker review**.

- **Using a keyboard** — Press Tab to move forward and Shift+Tab to go back. A visible outline shows where you are. Use the skip link to jump to the main content.
- **Using a screen reader** — Listen for step and result announcements. Move between programme headings to hear each result with its name. If a request fails, focus returns to the control you can use to try again.
- **Working without sound** — Type or select your answers. Pictures and hints guide you through both checks. Every question, error, result and next step appears on screen.

Humanova targets [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/). Explore [feedback from local users](community-feedback.md), the [Orca and Firefox walkthrough](screen-reader-walkthrough.md) and [accessibility testing](responsible-ai.md#inclusion-and-accessibility).

### Resume or clear a check

Reload the same tab to pick up where you left off. Your answers and current step stay in that tab even when you visit the review portal. After you submit a review request, the tab opens **My review**.

Choose **Clear answers** during a check or **Start again** on the results page. For a submitted case, follow the [shared device instructions](#finish-on-a-shared-device). Your accessibility settings stay in place.

### Hear questions and results

Choose **Listen** for questions or **Read results aloud** for your summary, action plan and programme results. Open any sections you want to hear before starting playback. Press the same button again to stop, even during a pause.

Humanova reads at 0.7× speed and pauses between questions and results. It prefers voices installed on your device and uses Samantha (US English) when available. Some browser voices need an internet connection.

### Use your personal action plan

Choose **See my results** on step 5. Your checklist shows what to do first, what to bring and who to contact. If nothing matches, use **Edit answers** to check your details or **Ask for a review** for help.

Choose **See all 4 results** and open a question on a result card to find the programme’s official name and requirements. For possible matches and results that need more details, **Rules and sources** shows the policy summary, review date and official links. The phone results include email and WhatsApp links. You choose what to send.

Tick tasks as you go. You can switch to **Check a document** and come back without losing your ticks. To keep a copy with your ticks, choose **Print or save as PDF** before reloading, editing your answers or sending a review request. Keep that copy private.

### Check eligibility by voice

1. In **Find help**, choose **Start voice check** and allow microphone access if asked. This option appears in browsers that support both speech input and reading aloud. Your browser may [process speech remotely](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Choose a private place because you’ll hear your answers and results aloud.
2. Wait for each question to finish, then answer. You can say “I’m thirty-five”, “Yes”, “No”, “Hearing” or “There are three of us”. For current benefits, name each one you get or say “None”. Humanova repeats what it heard and moves to the next question automatically.
3. Say **“repeat”** to hear the question again, **“help”** for an explanation, or **“go back”** to change the previous answer. Say **“stop”** while listening, choose **Stop voice check** or press Escape to return to the form. Your answers stay in the tab.
4. At the final prompt, say **“check my results”**. Humanova checks your answers and reads the results aloud. The microphone stays off during playback. A human review is a separate choice.

To speak just one answer, choose the microphone beside a question. Speak, check the answer and choose **Continue**. Press the microphone again or use Escape to stop. You can type or select the rest of your answers.

### Take a photo with spoken guidance

1. Open **Check a document**, choose the document type and select **Use guided camera**. If you prefer your screen reader, turn off **Speak directions aloud**.
2. Lay the document on a plain dark surface in good light. Feel for its centre. Hold the phone flat above it with the top pointing away from you.
3. Select **Start camera** and allow access. Follow the directions and hold still for about two seconds, or select **Take photo now**. **Cancel** or Escape stops the camera.
4. Choose **Check document** to send the photo for checking. You can retake it before sending. Camera previews stay in your browser.

If the camera has trouble finding the page edges, move away from shadows or glare and use a plain background. You can also choose a saved image.

### Upload a document

In **Check a document**, choose the document type and one clear photo. Show the whole page or card.

| Document | What to show |
| --- | --- |
| Medical certificate | The page the doctor filled in. For a two-page child’s report, use page 2. |
| Birth certificate | The issued certificate showing the name and date of birth. |
| National ID | The side with the registration number. On newer T&T cards, look on the back. |
| Bank passbook | The account page showing the bank or credit union and the account holder. |

Use a JPEG, PNG or WebP file up to 10 MiB and 16 megapixels. A national ID photo needs at least 500 pixels on the long side and 400 on the short side. Other documents need at least 500 pixels on both sides.

To check the applicant’s name, enter it as printed. Choose **Check document** to see feedback on photo quality and visible fields. The reader looks for a signature field on medical certificates but cannot verify a signature. The response leaves out the raw text. If an upload fails, choose the photo again and re-enter the optional name if needed.

## Human review

Choose **Ask for a review** on your results. You can select a district and request help for an office visit. Tick **Include my latest document check** to share its result and the names of any missing fields. Your photo, name and extracted text stay out of the review. When you submit, Humanova checks your answers again and keeps a summary without the original form. You apply separately with the agency.

**For an in-person review**, choose **Prepare my review on this device**. Pass the device to a caseworker or someone you trust. They choose **Open for reviewer**, review the case with you, save their decision and choose **Return to applicant**. This brings you straight back to **My review**. Anyone using this browser session can open case history and record decisions.

**With staff review enabled**, choose **Send my results for a person to check**. Keep the tab open or save the page address. You need the same browser session to open your reply. Choose **Check for updates** on that page. Replies appear there only, without an email or text alert.

**My review** shows the latest message, next steps and any changes beside the original outcomes. Choose **Listen** to hear the update or **View my original results** to see the full report. If asked for information, show it to your reviewer. Checking another document here does not send it to them.

### Finish on a shared device

Before handing the device to someone else, clear your answers and review access.

- **Local review** — Choose **Clear this session** to delete all cases and decisions in this browser session and reset the examples.
- **Staff review** — Choose **Clear my access** to stop this browser from reopening the current review. Your case stays with staff.

**Start a new check** keeps review access open. It clears this tab’s answers and saved reference. Save the page address first if you plan to return.

### Configure staff review

Local review is the default. To let reviewers work from another browser, set `HUMANOVA_CASEWORKER_KEY`, `HUMANOVA_ADVOCATE_KEY` or both in the server environment before startup. Generate a separate random secret for each enabled role with a password manager. Each key needs at least 32 printable ASCII characters without spaces. Keep keys out of the repository. Share each key securely only with its intended reviewers. Use HTTPS outside localhost.

With either key configured, the queue starts empty. Applicants can submit without a key and receive a reference. Reviewers open `/caseworker` on the same service and sign in with their role’s key. Both roles can see all submitted summaries and make decisions. Sign out when finished. Role keys do not identify individual staff members.

Run one server process. Restarting it clears all submissions, decisions and session access. See [how Humanova manages access to cases](responsible-ai.md#human-review-and-accountability).

### Work through the case list

Search by all or part of a case reference. Combine this with district, status and **High priority only**. The status buttons show totals across the queue. **Pending review** shows cases awaiting their first decision. **Follow-up** shows cases on hold or waiting for information. **Resolved** shows referrals and cases where an officer changed a result.

Select a reference or choose **Review next pending case**. Check the evidence, visit requests and case history. To revise a programme result, expand it and choose **Change this result**. This fills in the programme and shows its current result. Select the new result and give your reason before recording the decision.

For a submitted case, use **Message to the applicant** to explain what to do next. The portal requires a message when you ask for more information. Say what is missing and how to provide it. Check **What the applicant will see**, then choose **Record decision and share update**. Your rationale and visit notes stay in the case history. Only the latest decision’s message appears on **My review**.

After saving, **Next pending case** opens the highest-priority pending case matching your filters. It keeps examples and submitted cases separate. **Back to case list** keeps your filters. If someone else records a decision while you work, choose **Load latest decision** and read the new history entry. Your draft stays on the page for you to reconsider. Leaving the case clears the draft.

### Try the local examples

1. Open the [review portal](http://127.0.0.1:8000/caseworker). Set **District** to **Princes Town** and open `SYNTH-CASE-001`. Expand the adult grant outcome and its Ministry citation.
2. Choose a role and an action, then give a reason of at least five characters. If you choose **Change a result**, select a programme and a new result. **Case history** records the change. You can still see the first result under **Programme results**.

For a wider test, the optional [published document examples and results](../examples/README.md) include source links, the PNG preparation command and expected outcomes for all four document types. Those external scans stay out of Git.

The [example data guide](../data/README.md) covers the separate offline fixtures and the ten review cases.
