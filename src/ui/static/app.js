// SPDX-License-Identifier: Apache-2.0
import {
  listen, speak, spokenNumber, spokenYesNo, spokenDisability, spokenBenefits, supportsRecognition, supportsSpeech,
} from "./voice.js";
import { startVoiceCheck } from "./voice-check.js";
import { setupAccessibility } from "./accessibility.js";
import { documentWords, easyDecision, easySummary, explain, grants, programmes, questions, visitOptions } from "./easy-read.js";
import { add as node, showApplication, showSource } from "./programme-details.js";
import { alreadyReceiving, planSteps, showPlan } from "./action-plan.js";
import { setupCamera } from "./camera.js";
import { clearDraft, isNumericField, numericAnswer, numericFields, restoreDraft, saveDraft } from "./answers.js";
import { forgetReview, outcome, rememberReview, reviewReference } from "./applicant-review.js";
import { setupReviewPage, updateText } from "./review-page.js";

const byId = id => document.getElementById(id);
const all = (query, root = document) => Array.from(root.querySelectorAll(query));
const form = byId("eligibility-form");
const draftHint = byId("draft-hint");
const draftMessage = draftHint.textContent;
const docForm = byId("document-form");
const reviewForm = byId("review-form");
const intro = byId("intro");
const eligibilityIntro = intro.textContent;
const eligibilityPrivacy = byId("privacy-text").textContent;
const stepGuide = byId("step-guide");
const voiceButton = byId("voice-check");
const voiceTip = byId("voice-tip");
const voiceIntro = voiceTip.textContent;
const voiceFeedback = byId("voice-feedback");
byId("voice-panel").hidden = !(supportsRecognition && supportsSpeech);
if (supportsRecognition) {
  byId("voice-guide").textContent = "For just one answer, press its microphone. Say a number, Yes, No or the name of a choice. Press again or use Escape to stop."
    + (supportsSpeech ? "" : " Your browser may send your voice over the internet.");
}
const listenStep = byId("listen-step");
const field = name => form.elements.namedItem(name);
function announce(message, alreadyVisible = false, spoken = false) {
  const status = byId("status");
  status.setAttribute("aria-live", spoken ? "off" : "polite");
  status.classList.toggle("visually-hidden", alreadyVisible);
  status.textContent = message;
}
const questionText = group => group.querySelector("label:not(.choice),legend").textContent;
const mic = name => `<button type="button" class="mic" data-field="${name}"
  title="Use voice input" aria-label="Speak your answer for ${questions[name].label}" ${supportsRecognition ? "" : "hidden"}>
  <svg aria-hidden="true"><use href="#mic"/></svg></button>`;

// Only static question definitions go into the form templates. Pictures repeat
// the adjacent words and stay out of control names and spoken prompts.
function picture(id) {
  return `<svg class="easy-picture" aria-hidden="true" focusable="false"><use href="#easy-${id}"/></svg>`;
}

function question(name) {
  const {picture: id, label} = questions[name];
  return `<span class="prompt">${picture(id)}<span>${label}</span></span>`;
}

function fieldHint(name, id = name + "-hint") {
  const voice = name === "existing_grants" && supportsRecognition ? " You can also say none." : "";
  return `<p class="hint" id="${id}">${questions[name].hint}${voice}</p>`;
}

function numberField(name) {
  return `<div class="field" id="group-${name}">
    <label for="${name}">${question(name)}</label>
    ${fieldHint(name)}
    <div class="entry">
      <input type="text" id="${name}" name="${name}" inputmode="${numericFields[name].decimal ? "decimal" : "numeric"}"
        aria-required="true" placeholder="${questions[name].placeholder}" aria-describedby="${name}-hint ${name}-error">
      ${mic(name)}
    </div>
    <p class="error" id="${name}-error"></p>
  </div>`;
}

function choice(type, name, value, label, index, description = name + "-hint " + name + "-error") {
  const id = name + "-" + index;
  return `<label class="choice" for="${id}">
    <input id="${id}" type="${type}" name="${name}" value="${value}"
      aria-describedby="${description}">
    ${label}</label>`;
}

function yesNo(name) {
  return `<fieldset class="field" id="group-${name}" role="radiogroup" aria-required="true">
    <legend>${question(name)}</legend>
    ${fieldHint(name)}
    <div class="choice-entry">
      <div class="choices">${choice("radio", name, "true", "Yes", 1)}${choice("radio", name, "false", "No", 0)}</div>
      ${mic(name)}
    </div>
    <p class="error" id="${name}-error"></p>
  </fieldset>`;
}

const steps = [
  ["About you", numberField("age") + yesNo("is_tt_citizen_or_resident")],
  ["Where you live",
    numberField("years_residing_in_tt")
    + numberField("months_abroad_last_3_years")
    + yesNo("medical_absence_exception")],
  ["Disability and care",
    `<div class="field">
      <label for="disability_type">${question("disability_type")}</label>
      ${fieldHint("disability_type", "disability-hint")}
      <div class="choice-entry">
        <select id="disability_type" name="disability_type" aria-describedby="disability-hint disability_type-error" aria-required="true">
          <option value="">Choose</option>
          <option value="visual">Sight</option><option value="hearing">Hearing</option>
          <option value="physical">Physical</option>
          <option value="intellectual_developmental">Intellectual or developmental</option>
          <option value="multiple">More than one disability</option>
          <option value="other">Other or caregiver</option>
        </select>
        ${mic("disability_type")}
      </div>
      <p class="error" id="disability_type-error"></p>
    </div>`
    + yesNo("is_permanent_and_severe")
    + yesNo("has_gmo_or_paediatric_certification")],
  ["Money and home",
    numberField("annual_income_ttd")
    + numberField("household_size")
    + yesNo("household_income_inadequate")
    + yesNo("is_caregiver_for_disabled_child")],
  ["Help you already get",
    `<fieldset class="field">
      <legend>${question("existing_grants")}</legend>
      <div class="choice-entry">
        ${fieldHint("existing_grants")}
        ${mic("existing_grants")}
      </div>
      <div class="choices grants">${grants.map(([value, label], i) =>
        choice("checkbox", "existing_grants", value, label, i)).join("")}</div>
      <p class="error" id="existing_grants-error"></p>
    </fieldset>`
    + yesNo("previous_device")
    + numberField("years_since_last_tatt_device")],
];
byId("steps").innerHTML = steps.map(([, body]) => `<div class="step" hidden>${body}</div>`).join("");
// Without Listen, the age field is the first control. Keep errors ahead of the guide.
if (!supportsSpeech) {
  const age = field("age");
  age.setAttribute("aria-describedby", age.getAttribute("aria-describedby") + " intro step-guide");
}
byId("visit-options").innerHTML = Array.from(visitOptions, ([value, label], index) =>
  choice("checkbox", "accommodations_requested", value, label, index, "visit-hint")).join("");
const pages = all(".step");
let current = 0;
let reportData = null;
let documents = false;
let uploading = false;
let evaluating = false;
let latestCheck = null;
let intake = 0;
let reviewId = null;
let fromReviewRequest = false;

function updateCondition(name, show) {
  const group = byId("group-" + name);
  if (!show && audio && group.contains(audio.button)) stopAudio();
  group.hidden = !show;
  for (const control of all("input, button", group)) control.disabled = !show;
}

function updateBranches() {
  const months = field("months_abroad_last_3_years");
  updateCondition("medical_absence_exception", numericAnswer(months.name, months.value).value > 6);
  updateCondition("years_since_last_tatt_device", field("previous_device").value === "true");
}

function collectAnswers() {
  const answers = new FormData(form);
  const profile = {
    disability_type: answers.get("disability_type"),
    existing_grants: answers.getAll("existing_grants"),
    years_since_last_tatt_device: null,
  };
  for (const name of Object.keys(numericFields)) {
    const input = field(name);
    if (!input.disabled) profile[name] = numericAnswer(name, input.value).value;
  }
  for (const group of all("fieldset[id]", form)) {
    const name = group.querySelector('input[type="radio"]').name;
    if (name !== "previous_device") profile[name] = answers.get(name) === "true";
  }
  return profile;
}

// Register the form's own controls once. Other scripts can add inputs or
// change aria-describedby while the applicant is answering questions.
const fieldErrors = new Map();
for (const group of all("#steps .field, #document-form .field")) {
  const error = group.querySelector(".error");
  for (const input of all("input:not([type=hidden]),select", group)) fieldErrors.set(input, error);
}

function enabledFields(container) {
  return all("input:enabled,select:enabled", container).filter(input => fieldErrors.has(input));
}

function showError(input, message) {
  fieldErrors.get(input).textContent = message;
  const inputs = input.type === "radio" ? field(input.name) : [input];
  for (const item of inputs) {
    if (message) item.setAttribute("aria-invalid", "true");
    else item.removeAttribute("aria-invalid");
  }
}

function validationMessage(input) {
  if (isNumericField(input.name)) return numericAnswer(input.name, input.value).error || "";
  if (input.type === "radio" && !field(input.name).value) return "Choose Yes or No.";
  if (input.type === "select-one" && !input.value) return "Choose an option.";
  if (input.type === "file" && !input.files.length) return "Choose a photo.";
  if (input.type === "file" && input.files[0].size > 10 * 1024 * 1024) return "Choose a photo of 10 MiB or less.";
  return input.validity.valid ? "" : "Check your answer and try again.";
}

function validate(container) {
  let first;
  for (const input of enabledFields(container)) {
    const message = validationMessage(input);
    showError(input, message);
    if (message && !first) first = input;
  }
  // Enter can submit from the invalid field itself. Refocusing it won't
  // announce the updated description to a screen reader.
  if (first && first === document.activeElement) announce(fieldErrors.get(first).textContent, true);
  else first?.focus();
  return !first;
}

function showStep(index, focus = true) {
  current = index;
  reportData = null;
  byId("results").hidden = true;
  byId("eligibility").setAttribute("aria-labelledby", "step-title");
  byId("decisions").replaceChildren();
  byId("eligibility-error").textContent = "";
  pages.forEach((page, i) => { page.hidden = index !== i; });
  stepGuide.hidden = index !== 0;
  if (index === 0) listenStep.setAttribute("aria-describedby", "intro step-guide");
  else listenStep.removeAttribute("aria-describedby");
  all(".track span").forEach((bar, i) => bar.classList.toggle("reached", i <= index));
  byId("step-count").textContent = `Step ${index + 1} of ${steps.length}`;
  // A fresh heading exposes its label and step count in a single focus event.
  const previous = byId("step-title");
  const heading = previous.cloneNode(false);
  heading.textContent = steps[index][0];
  previous.replaceWith(heading);
  byId("back").hidden = index === 0;
  byId("next").querySelector("span").textContent = index === steps.length - 1 ? "See my results" : "Continue";
  updateBranches();
  form.hidden = false;
  if (focus) heading.focus();
}

function saveProgress() {
  const message = saveDraft(form, current) ? draftMessage
    : "This browser can’t save your answers. Stay on this page to finish your check.";
  if (draftHint.textContent !== message) draftHint.textContent = message;
}

function goToStep(index) {
  stopAudio();
  showStep(index);
  saveProgress();
}

function resumeIntake() {
  const step = restoreDraft(form, pages.length);
  updateBranches();
  // A stale or incomplete draft must never skip a required question.
  const incomplete = pages.slice(0, step).findIndex(page => enabledFields(page).some(validationMessage));
  showStep(incomplete === -1 ? step : incomplete, false);
}

function clearErrors(container) {
  for (const input of all("[aria-invalid]", container)) {
    if (fieldErrors.has(input)) showError(input, "");
  }
  for (const message of all(".error", container)) message.textContent = "";
}

// Native select and file controls can truncate their value with enlarged text.
for (const control of all("select, input[type=file]")) {
  const fullValue = document.createElement("span");
  fullValue.className = "full-value";
  fullValue.setAttribute("aria-hidden", "true");
  // A file selection must stay outside the file input's accessible label.
  const anchor = control.closest("label") || control;
  anchor.after(fullValue);
  control.addEventListener("change", () => {
    fullValue.textContent = control.type === "file"
      ? (control.files.length ? "Photo selected" : "") : control.selectedOptions[0].text;
  });
}

for (const container of [form, docForm]) {
  container.addEventListener("input", event => {
    if (!fieldErrors.has(event.target)) return;
    if (event.isTrusted && audio?.button === voiceButton) stopAudio();
    if (container === form && audio?.button !== voiceButton) voiceFeedback.textContent = "";
    if (byId("status").classList.contains("visually-hidden")) announce("");
    showError(event.target, "");
    container.querySelector('[role="alert"]').textContent = "";
    updateBranches();
    if (container === form) saveProgress();
  });
}

const offlineMessage = "Connect to the internet and try again. Your check needs a connection.";
async function post(path, options) {
  if (!navigator.onLine) throw new Error(offlineMessage);
  let response;
  try {
    response = await fetch("/api/" + path, {method: "POST", cache: "no-store", redirect: "error", ...options});
  } catch {
    throw new Error("Could not reach Humanova. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(typeof data?.detail === "string" ? data.detail : "Could not run the check. Try again.");
  }
  return data;
}

// Disabling controls can drop focus onto the page. Respect a user who has
// already moved somewhere else while waiting for the response.
function focusForRetry(control, inactiveArea) {
  if (document.activeElement === document.body || inactiveArea.contains(document.activeElement)) control.focus();
}

form.addEventListener("submit", event => {
  event.preventDefault();
  // In voice mode only the explicit confirmation can run the check.
  if (audio?.button !== voiceButton) submitEligibility();
});

async function submitEligibility(guide) {
  if (evaluating) return;
  if (!guide) stopAudio();
  if (!validate(pages[current])) {
    if (guide) stopAudio();
    return;
  }
  if (current < steps.length - 1) return goToStep(current + 1);
  const session = intake;
  const submittedPage = pages[current];
  const profile = collectAnswers();
  const failure = byId("eligibility-error");
  failure.textContent = "";
  evaluating = true;
  voiceButton.disabled = !guide;
  submittedPage.inert = true;
  byId("back").disabled = byId("next").disabled = byId("clear-answers").disabled = true;
  byId("next").querySelector("span").textContent = "Checking…";
  announce("Checking all four programmes. This may take a moment.");
  try {
    const report = await post("evaluate", {headers: {"Content-Type": "application/json"}, body: JSON.stringify(profile)});
    if (session !== intake) return;
    reportData = report;
    renderResults(profile);
    if (!documents) {
      announce("");
      if (guide && audio === guide) {
        const button = byId("read-results");
        read(button, resultText());
        button.focus();
      } else byId("result-title").focus();
    }
  } catch (error) {
    if (session !== intake) return;
    if (guide && audio === guide) return error.message;
    failure.textContent = error.message;
    if (!documents) announce("");
  } finally {
    evaluating = false;
    voiceButton.disabled = false;
    submittedPage.inert = false;
    byId("back").disabled = byId("next").disabled = byId("clear-answers").disabled = false;
    if (session === intake) {
      byId("next").querySelector("span").textContent = "See my results";
      if (!documents && failure.textContent) focusForRetry(byId("next"), submittedPage);
    }
  }
}
byId("back").onclick = () => goToStep(current - 1);
byId("edit").onclick = () => {
  byId("review-status").textContent = "";
  goToStep(0);
};
function resetIntake(focus) {
  // Never attach a late response to a new person's assessment.
  stopAudio();
  voiceFeedback.textContent = "";
  intake++;
  latestCheck = null;
  fromReviewRequest = false;
  clearDocument();
  reviewForm.reset();
  reviewForm.querySelector("details").open = false;
  reviewForm.querySelector(".full-value").textContent = "";
  reviewForm.hidden = false;
  byId("review-document").hidden = true;
  byId("add-document").textContent = "Check a document first (optional)";
  byId("check-hint").textContent = "";
  byId("review-status").textContent = "";
  form.reset();
  for (const value of all(".full-value", form)) value.textContent = "";
  clearErrors(form);
  showStep(0, focus);
}
function startAgain() {
  resetIntake(true);
  if (!clearDraft()) announce("Couldn’t clear this tab’s saved answers. Close the tab before sharing your device.");
}
byId("reset").onclick = startAgain;
byId("clear-answers").onclick = () => {
  stopAudio();
  if (window.confirm("Clear all your answers and start again?")) startAgain();
};

reviewForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!reportData || reviewId || reviewForm.hidden || reviewForm.inert || uploading) return;
  stopAudio();
  const session = intake;
  const visit = new FormData(reviewForm);
  const submission = {
    profile: collectAnswers(),
    district: visit.get("district"),
    accommodations_requested: visit.getAll("accommodations_requested"),
    ocr_checks: latestCheck && byId("include-check").checked ? [latestCheck] : [],
  };
  reviewForm.inert = true;
  byId("edit").disabled = byId("reset").disabled = true;
  const status = byId("review-status");
  status.textContent = "Sending your summary for review…";
  try {
    const result = await post("cases", {
      headers: {"Content-Type": "application/json", "X-Review-Mode": reportData.review_mode, "X-Applicant-Updates": "1"},
      body: JSON.stringify(submission),
    });
    if (session !== intake) return;
    reviewId = result.case_id;
    rememberReview(reviewId);
    if (!documents) history.replaceState(null, "", "#review-" + reviewId);
    route();
  } catch (error) {
    if (session === intake) status.textContent = error.message;
  } finally {
    reviewForm.inert = false;
    byId("edit").disabled = byId("reset").disabled = false;
    if (session === intake && !documents && !reviewId) focusForRetry(byId("send-review"), reviewForm);
  }
});

function focusReviewRequest() {
  stopAudio();
  byId("review-title").focus();
  byId("human-review").scrollIntoView({block: "start"});
}

function list(parent, items) {
  if (!items.length) return;
  const ul = node(parent, "ul");
  for (const item of items) node(ul, "li", item);
}

function resultSection(card, label, name, className = "") {
  const details = node(card, "details", "", className);
  const summary = node(details, "summary");
  node(summary, "span", label, "section-title");
  node(summary, "span", " — " + name, "visually-hidden");
  summary.insertAdjacentHTML("beforeend", '<svg class="chevron" aria-hidden="true"><use href="#down"/></svg>');
  return details;
}

function renderResults(profile) {
  const {report, citations} = reportData;
  byId("result-title").textContent = reviewId ? "Your original results" : "Your personal action plan";
  byId("human-review").hidden = byId("result-actions").hidden = Boolean(reviewId);
  byId("return-update").hidden = !reviewId;
  const local = reportData.review_mode === "local";
  byId("review-title").textContent = local ? "Review in person on this device" : "Ask the review team to check";
  byId("send-review").textContent = local ? "Prepare my review on this device" : "Send my results for a person to check";
  byId("review-hint").textContent = local
    ? "No one will be contacted. Anyone using this session can open your summary until you clear the session or the server restarts."
    : "Open My review in this browser to see the team’s reply. The server clears the summary when it restarts.";
  const container = byId("decisions");
  container.replaceChildren();
  node(container, "p", easySummary(report.decisions)).id = "result-summary";
  // Only a fresh check has the submitted answers. A review can be reopened
  // without them and may have newer instructions from the reviewer.
  if (profile) {
    const steps = planSteps(report.decisions, profile);
    const shortcuts = node(container, "div", "", "plan-shortcuts");
    const jump = node(shortcuts, "button", "See all 4 results", "text-action");
    jump.onclick = () => {
      stopAudio();
      byId("programme-results").focus();
      byId("programme-results").scrollIntoView({block: "start"});
    };
    if (steps.some(step => step.checklist)) {
      node(shortcuts, "button", "Check a document", "text-action").onclick = () => goToTab("#documents");
    } else {
      node(shortcuts, "button", "Edit answers", "text-action").onclick = () => byId("edit").click();
    }
    const button = node(shortcuts, "button", "Ask for a review", "text-action");
    button.id = "request-review";
    button.onclick = focusReviewRequest;
    showPlan(container, steps, citations, () => {
      stopAudio();
      window.print();
    });
    const shortcut = node(container, "div", "", "request-shortcut");
    node(shortcut, "p", local ? "You can go through these results with someone you trust on this device."
      : "You can ask the review team to check these results.");
    node(shortcut, "button", "Ask for a review", "secondary").onclick = focusReviewRequest;
    const heading = node(container, "h3", "All 4 results");
    heading.id = "programme-results";
    heading.tabIndex = -1;
  }
  if (supportsSpeech) {
    node(container, "p", "To hear more, open any section below before you choose Read results aloud.", "hint");
  }
  if (report.requires_caseworker_review) {
    const review = node(container, "details", "", "match");
    node(review, "summary", "What an officer needs to check");
    list(review, report.review_triggers.map(explain));
  }
  const rank = ["ELIGIBLE", "CONDITIONALLY_ELIGIBLE", "INELIGIBLE"];
  const sorted = [...report.decisions].sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status));
  for (const item of sorted) {
    const code = item.programme_code;
    const card = node(container, "section", "", "match");
    card.dataset.status = item.status;
    const [status, style] = outcome[item.status];
    const heading = node(card, "h3", "", "result-heading");
    const {title: name, picture: icon} = programmes[code];
    const title = node(heading, "span", name, "programme-name");
    title.insertAdjacentHTML("afterbegin", picture(icon));
    node(heading, "span", " — ", "visually-hidden");
    node(heading, "span", status, "outcome " + style);
    if (item.monthly_or_one_time_benefit_ttd) {
      const amount = "TT$" + item.monthly_or_one_time_benefit_ttd.toLocaleString("en-US");
      const benefit = code === "TATT"
        ? "Up to " + amount + " towards a phone"
        : amount + " each month";
      node(card, "p", benefit, "amount");
    }
    const copy = easyDecision(item);
    const sources = citations[code];
    list(card, item.policy_contradiction_alerts.map(explain));
    // Keep the age and residence rule visible and included in Read results aloud.
    const showAdultRule = code === "DAGA" && item.status !== "INELIGIBLE";
    if (showAdultRule) {
      node(card, "p", copy.reasons[0]);
      node(card, "p", "The income limit is TT$12,000 a year. You can spend up to 6 months away in those 3 years. Extra time for medical treatment may be allowed.");
    }
    if (item.status === "INELIGIBLE") {
      if (copy.why.length === 1) node(card, "p", copy.why[0]);
      else list(card, copy.why);
    } else {
      const currentGrant = profile && alreadyReceiving(code, profile);
      node(card, "p", currentGrant ? "You said you already get this grant. Ask your Local Board if you need to update anything." : copy.next);
      if (copy.missing.length) {
        node(card, "h4", "What’s missing");
        list(card, copy.missing);
      }
      if (code === "TATT") {
        node(card, "p", "You pay the rest of the price. You can apply by email or WhatsApp without an appointment.");
      }
      if (!currentGrant) showApplication(card, item.submission_channels, sources);
    }
    const details = resultSection(card, copy.question, name, "result-explanation");
    list(details, showAdultRule ? copy.reasons.slice(1) : copy.reasons);
    if (copy.otherRequirements.length) {
      node(details, "h4", "Other requirements");
      list(details, copy.otherRequirements);
    }
    if (copy.notes.length) {
      node(details, "h4", "How much it pays and how to apply");
      list(details, copy.notes);
    }
    node(details, "h4", "Official programme name");
    node(details, "p", item.programme_name);
    for (const source of sources) {
      const rules = resultSection(card, "Rules and sources", name);
      node(rules, "p", source.title, "source-label");
      showSource(rules, source);
    }
  }
  form.hidden = true;
  byId("results").hidden = false;
  byId("eligibility").setAttribute("aria-labelledby", reviewId ? "update-title" : "result-title");
}

byId("document-type").addEventListener("change", event => {
  byId("page-hint").textContent = event.target.selectedOptions[0]?.dataset.page || "";
});

const photoText = text => documentWords.get(text) || text;

function clearDocument() {
  closeCamera();
  docForm.reset();
  byId("page-hint").textContent = "";
  for (const value of all(".full-value", docForm)) value.textContent = "";
  clearErrors(docForm);
  byId("document-title").textContent = "Document details";
  byId("document-result").hidden = true;
  byId("document-feedback").replaceChildren();
  byId("listen-doc").querySelector("span").textContent = "Listen";
  docForm.hidden = false;
}
docForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (uploading) return;
  stopAudio();
  if (!validate(docForm)) return;
  const session = intake;
  const data = new FormData(docForm);
  const file = byId("file-input");
  let failure = "";
  // The API detects the image format. Do not send the original file name.
  data.set("file", data.get("file"), "document");
  uploading = true;
  latestCheck = null;
  byId("include-check").checked = false;
  byId("review-document").hidden = true;
  byId("send-review").disabled = true;
  byId("check-document").disabled = true;
  docForm.inert = true;
  announce("Checking the photo. This may take a moment.");
  try {
    const result = await post("validate-document", {body: data});
    if (session !== intake) return;
    // Retain only these flags for optional review. Never forward the name or the photo.
    const {document_type, is_acceptable, is_blurry, resolution_ok, name_matches_applicant, missing_elements} = result;
    latestCheck = {document_type, is_acceptable, is_blurry, resolution_ok, name_matches_applicant, missing_elements};
    byId("review-document").hidden = false;
    byId("add-document").textContent = "Check a different document";
    const label = byId("document-type").selectedOptions[0].text;
    byId("check-hint").textContent = label + (is_acceptable ? " passed." : " needs attention.")
      + " We share only the result. We leave out your photo and name.";
    const heading = result.is_acceptable ? "Basic checks passed" : "Check the photo again";
    byId("document-title").textContent = heading;
    const output = byId("document-feedback");
    output.replaceChildren();
    const feedback = result.actionable_feedback.map(photoText);
    list(output, feedback);
    if (result.missing_elements.length) {
      node(output, "p", "Missing or hard to read", "missing");
      list(output, result.missing_elements.map(photoText));
    }
    if (result.detected_keywords.length) {
      node(output, "p", "Details found");
      list(output, result.detected_keywords.map(photoText));
    }
    if (result.name_matches_applicant) node(output, "p", "We found the name you typed.");
    if (!result.is_blurry && result.resolution_ok) {
      node(output, "p", "The photo is clear and big enough.");
    }
    docForm.hidden = true;
    byId("document-result").hidden = false;
    byId("listen-doc").querySelector("span").textContent = "Read results aloud";
    if (documents) {
      byId("document-title").focus();
      announce(result.is_acceptable ? "An officer still needs to check the document." : feedback.join(" "), true);
    }
  } catch (error) {
    failure = error.message + " Choose a photo again and re-enter the optional name if needed.";
  } finally {
    data.delete("file");
    data.delete("expected_applicant_name");
    file.value = "";
    file.dispatchEvent(new Event("change"));
    byId("name-input").value = "";
    byId("check-document").disabled = false;
    byId("send-review").disabled = false;
    docForm.inert = false;
    uploading = false;
  }
  if (failure && session === intake) {
    // The alert and its associated file input must be accessible again first.
    byId("document-error").textContent = failure;
    if (documents) {
      announce("");
      focusForRetry(file, docForm);
    }
  }
});
byId("another").onclick = () => {
  stopAudio();
  clearDocument();
  byId("document-title").focus();
};

// One audio control at a time. Spoken prompts exclude typed answers and files.
let audio;
function stopAudio() {
  if (audio) {
    audio.cancel?.();
    const {button, initial, micLabel} = audio;
    button.classList.remove("speaking");
    if (initial) button.querySelector("span").textContent = initial;
    if (micLabel) button.setAttribute("aria-label", micLabel);
    audio = null;
  }
  announce("");
}

const closeCamera = setupCamera({
  stopAudio, announce,
  say(message, fail) {
    stopAudio();
    const session = {button: byId("open-camera")};
    audio = session;
    session.cancel = speak(message, () => { audio = null; }, () => {
      audio = null;
      fail();
    });
  },
});

function read(button, content) {
  const playing = audio?.button === button;
  stopAudio();
  if (playing) return;
  const label = button.querySelector("span");
  const session = {button, initial: label.textContent};
  audio = session;
  button.classList.add("speaking");
  label.textContent = "Stop reading";
  session.cancel = speak(content, stopAudio, message => {
    stopAudio();
    announce(message);
  });
}

// Use complete, punctuated phrases. Never include the values of form inputs,
// filenames or case references. Read additional guidance only when opened.
function sentences(parts) {
  return parts.map(text => text.trim()).filter(Boolean)
    .map(text => /[.!?]$/.test(text) ? text : text + ".").join(" ");
}

function promptText(container) {
  const sections = [];
  for (const group of all(".field:not([hidden])", container)) {
    const lines = [questionText(group)];
    const options = all('option:not([value=""]), label.choice:has(input[type=checkbox])', group);
    if (options.length) {
      const choices = options.map(el => el.textContent.trim());
      const last = choices.pop();
      lines.push("Choose from " + choices.join(", ") + ", or " + last);
    }
    for (const hint of all(".hint,.error", group)) lines.push(hint.textContent);
    sections.push(sentences(lines));
  }
  return sections.join("\n\n");
}

function resultText() {
  const root = byId("decisions");
  const sections = [sentences([byId("result-title").textContent, byId("result-summary").textContent])];
  if (!reviewId) {
    const plan = byId("action-plan");
    sections.push(sentences([plan.querySelector("strong").textContent, "Choose Print or save as PDF to keep your plan"]));
    for (const step of all(".plan-step", plan)) {
      const lines = all("h3, h4, p, label, .board-contacts a, :scope > a, .contact", step).map(el => {
        if (el.matches(".contact")) return Array.from(el.childNodes, part => part.textContent).join(", ");
        return (el.querySelector("input:checked") ? "Done. " : "") + el.textContent;
      });
      sections.push(sentences(lines));
    }
    sections.push(root.querySelector(".request-shortcut p").textContent + " Choose Ask for a review to get started.");
    sections.push("Here are all 4 results.");
  }
  const review = root.querySelector("details.match[open]");
  if (review) sections.push(sentences(all("summary, li", review).map(el => el.textContent)));
  for (const card of all("section.match", root)) {
    const lines = [card.querySelector(".programme-name").textContent, card.querySelector(".outcome").textContent];
    const amount = card.querySelector(".amount")?.textContent.replace(/^Up to/, "up to");
    if (amount) lines.push("If approved, you could get " + amount);
    for (const detail of all(":scope > p:not(.amount), :scope > h4, :scope > ul > li", card)) lines.push(detail.textContent);
    // The plan already reads the TATT contacts once.
    for (const contact of reviewId ? all(".contact", card) : []) {
      lines.push(Array.from(contact.childNodes, part => part.textContent).join(", "));
    }
    for (const section of all("details[open]", card)) {
      for (const detail of all(".section-title, h4, p, li", section)) lines.push(detail.textContent);
    }
    sections.push(sentences(lines));
  }
  return sections.join("\n\n");
}

function documentText() {
  const feedback = byId("document-feedback");
  const sections = [sentences(all("ul:first-child li", feedback).map(item => item.textContent))];
  for (const paragraph of all("p", feedback)) {
    const following = paragraph.nextElementSibling;
    if (following?.tagName !== "UL") sections.push(paragraph.textContent);
    else {
      const fields = all("li", following).map(item => item.textContent);
      const label = paragraph.classList.contains("missing") ? "We couldn’t read the following details." : paragraph.textContent;
      sections.push(sentences([label, ...fields]));
    }
  }
  return sections.join("\n\n");
}

listenStep.onclick = event => {
  const guide = current === 0 ? [intro.textContent, stepGuide.textContent] : [];
  if (current === 0 && supportsRecognition) guide.push("Choose Start voice check for a conversation. " + voiceIntro);
  read(event.currentTarget, [...guide, steps[current][0] + ".", promptText(pages[current])].join("\n\n"));
};
byId("read-results").onclick = event => read(event.currentTarget, resultText());
byId("listen-doc").onclick = event => read(event.currentTarget,
  docForm.hidden ? documentText() : promptText(docForm) + "\n\n" + sentences(all("#tips li").map(item => item.textContent)));
for (const button of all(".listen")) button.hidden = !supportsSpeech;
byId("voice-support").textContent = [
  !supportsSpeech && "Reading aloud is unavailable in this browser.",
  !supportsRecognition && "Voice input is unavailable. You can type or select your answers.",
].filter(Boolean).join(" ");

function fillSpokenAnswer(name, text) {
  const control = field(name);
  let input = control;
  let feedback, answer;
  if (name === "existing_grants") {
    const values = spokenBenefits(text);
    if (values === null) return {error: "I couldn’t match the benefits. Say their names or say none."};
    for (const box of control) box.checked = values.includes(box.value);
    input = control[0];
    answer = grants.filter(([value]) => values.includes(value)).map(([, label]) => label).join(" and ") || "none";
    feedback = values.length ? "Check the benefits selected before continuing." : "No benefits selected.";
  } else if (isNumericField(name)) {
    const value = spokenNumber(text, name);
    if (value === null) return {error: "I couldn’t match the number. Say the number again."};
    const {error} = numericAnswer(name, String(value));
    if (error) return {error: error.replace(/^Enter /, "Say ")};
    input.value = value;
    answer = String(value);
    feedback = "I heard " + value + ". Check the number before continuing.";
  } else if (name === "disability_type") {
    const value = spokenDisability(text);
    if (value === null) return {error: "Say one choice, like Sight or Hearing."};
    input.value = value;
    answer = input.selectedOptions[0].text;
    feedback = "Selected " + answer + ".";
  } else {
    const value = spokenYesNo(text);
    if (value === null) return {error: "I couldn’t match that answer. Say Yes or No."};
    input = Array.from(control).find(radio => radio.value === String(value));
    input.checked = true;
    answer = value ? "Yes" : "No";
    feedback = "Selected " + answer + ".";
  }
  // Use the same validation, conditional questions and enlarged text as manual entry.
  input.dispatchEvent(new Event("input", {bubbles: true}));
  input.dispatchEvent(new Event("change", {bubbles: true}));
  return {answer, feedback};
}

for (const button of all(".mic")) {
  button.onclick = () => {
    const playing = audio?.button === button;
    stopAudio();
    if (playing) return;
    let feedback;
    button.classList.add("speaking");
    audio = {button, micLabel: button.getAttribute("aria-label")};
    button.setAttribute("aria-label", "Stop voice input");
    announce("Listening. Press the microphone again to stop.");
    audio.cancel = listen(text => {
      const result = fillSpokenAnswer(button.dataset.field, text);
      feedback = result.error || result.feedback;
    }, message => { stopAudio(); announce(message); }, () => { stopAudio(); announce(feedback); });
  };
}

// Reuse the form's order and disabled state, including both follow-up questions.
const voiceFields = all(".mic", form).map(button => ({
  name: button.dataset.field,
  group: button.closest(".field"),
  step: pages.indexOf(button.closest(".step")),
  button,
}));

function voicePrompt(name, help) {
  const {label, hint} = questions[name];
  const lines = [];
  if (help) lines.push(hint);
  else if (name === "years_residing_in_tt") lines.push("Count the years you’ve lived here in a row");
  else if (name === "annual_income_ttd") lines.push("Count only your own income in TT dollars");
  else if (name === "household_size") lines.push("Include yourself");
  lines.push(label);
  if (name === "disability_type") {
    lines.push("Say " + Array.from(field(name).options).slice(1).map(option => option.text).join(", "));
  } else if (name === "existing_grants") {
    lines.push(grants.map(([, title]) => title).join(", "), "Name each benefit or say none");
  }
  return sentences(lines);
}

voiceButton.onclick = () => {
  const playing = audio?.button === voiceButton;
  stopAudio();
  if (playing || evaluating) return;
  const pageFields = voiceFields.filter(item => item.step === current && !item.button.disabled);
  const first = pageFields.find(({group, name}) => name === "existing_grants"
    ? !group.querySelector(":checked") : validationMessage(group.querySelector("input,select"))) || pageFields[0];
  const label = voiceButton.querySelector("span");
  const session = {button: voiceButton, initial: label.textContent};
  audio = session;
  form.classList.add("voice-active");
  voiceButton.classList.add("speaking");
  label.textContent = "Stop voice check";
  voiceTip.textContent = "Say “repeat”, “help”, “go back” or “stop”. You can also stop to use the form.";
  byId("eligibility-error").textContent = "";
  const phase = byId("voice-phase");
  const question = byId("voice-question");
  const cancel = startVoiceCheck({
    first: first.name,
    fields: () => voiceFields.filter(item => !item.button.disabled).map(item => item.name),
    prompt: voicePrompt,
    fill: fillSpokenAnswer,
    show(name, text, feedback) {
      const item = voiceFields.find(item => item.name === name);
      if (item && item.step !== current) {
        showStep(item.step, false);
        saveProgress();
      }
      form.querySelector(".voice-current")?.classList.remove("voice-current");
      item?.group.classList.add("voice-current");
      voiceFeedback.textContent = feedback;
      question.textContent = item ? "" : text;
    },
    status(text) { phase.textContent = text; },
    check: () => submitEligibility(session),
    stop(message) {
      if (audio !== session) return;
      stopAudio();
      voiceFeedback.textContent = message;
      announce(message, true);
    },
  });
  session.cancel = () => {
    cancel();
    form.classList.remove("voice-active");
    form.querySelector(".voice-current")?.classList.remove("voice-current");
    voiceTip.textContent = voiceIntro;
    voiceButton.disabled = evaluating;
    phase.textContent = question.textContent = voiceFeedback.textContent = "";
  };
  byId("eligibility").scrollIntoView({block: "start"});
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden && (audio?.button === voiceButton || audio?.button === byId("read-results"))) stopAudio();
});

setupAccessibility({stopAudio});

const reviewPage = setupReviewPage({
  readAloud: supportsSpeech,
  renderOriginal(data) {
    reportData = {report: data.report, citations: data.citations, review_mode: data.review_mode};
    renderResults();
  },
  leave() {
    reviewPage.reset();
    reviewId = null;
    const forgotten = forgetReview();
    history.replaceState(null, "", "#eligibility");
    startAgain();
    route();
    if (!forgotten) announce("Couldn’t clear the saved reference. Close this tab before sharing your device.");
  },
});
byId("read-update").onclick = event => read(event.currentTarget, updateText());

function updateCopy() {
  const title = documents ? "Check a document" : reviewId ? "My review" : "Find help";
  byId("title").textContent = title;
  document.title = title + " | Humanova";
  intro.textContent = documents && reviewId ? "Check your photo before showing it to your reviewer. This won’t add it to your case." : documents
    ? "Before you visit the Local Board, take a photo or choose one. We check for blur and missing details."
    : reviewId ? "See what your reviewer says and what to do next." : eligibilityIntro;
  if (documents) byId("privacy-text").textContent = "Our server checks your photo and any name you type in memory. It deletes both after the check.";
  else if (!reviewId) byId("privacy-text").textContent = eligibilityPrivacy;
  else byId("privacy-text").textContent = "Anyone using this browser session can see your review. Clear it before sharing this device. Reviews expire when the server restarts.";
}

function route(focus = true) {
  stopAudio();
  documents = location.hash === "#documents";
  const review = Boolean(reviewId);
  const home = review ? "#review-" + reviewId : "#eligibility";
  const returnToRequest = !documents && fromReviewRequest && !review && reportData;
  if (!documents) fromReviewRequest = false;
  byId("find-help").hidden = review;
  byId("my-review-link").hidden = !review;
  byId("my-review-link").href = document.querySelector(".brand").href = home;
  for (const id of ["return-from-document", "after-document"]) {
    byId(id).hidden = !reportData && !review;
    byId(id).textContent = review ? "Back to my review"
      : fromReviewRequest ? "Back to my review request" : "Back to my plan";
  }
  byId("another").className = reportData || review ? "secondary" : "primary";
  if (!documents && !uploading) clearDocument();
  byId("documents").hidden = byId("tips").hidden = !documents;
  byId("eligibility").hidden = documents;
  byId("programmes").hidden = documents || review;
  byId("my-review").hidden = byId("review-info").hidden = documents || !review;
  for (const a of all("nav a")) {
    if (!a.hidden && a.hash === (documents ? "#documents" : home)) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  updateCopy();
  if (!documents && review) {
    if (location.hash !== home) history.replaceState(null, "", home);
    form.hidden = true;
    byId("eligibility").setAttribute("aria-labelledby", "update-title");
    const previous = document.activeElement;
    const id = reviewId;
    reviewPage.open(id).then(() => {
      if (!documents && id === reviewId && (document.activeElement === previous || document.activeElement === document.body)) {
        byId("update-title").focus();
      }
    });
    window.scrollTo(0, 0);
    return;
  }
  if (returnToRequest) return focusReviewRequest();
  if (focus && !documents && reportData) return byId("result-title").focus();
  if (focus) {
    byId("title").focus({preventScroll: true});
    window.scrollTo(0, 0);
  }
}
function goToTab(hash) {
  if (hash !== location.hash) history.pushState(null, "", hash);
  route();
}
for (const a of all("header a")) {
  a.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    goToTab(a.hash);
  };
}
byId("review-photo").onclick = () => goToTab("#documents");
byId("add-document").onclick = () => {
  fromReviewRequest = true;
  goToTab("#documents");
};
byId("return-from-document").onclick = byId("after-document").onclick =
  () => goToTab(reviewId ? "#review-" + reviewId : "#eligibility");
window.addEventListener("popstate", () => {
  if (location.hash.startsWith("#review-")) reviewId = reviewReference(location.hash);
  if (location.hash !== "#main") route();
});
window.addEventListener("pagehide", () => {
  // Never restore cached replies or photos. Fetch the current review on Back.
  reviewPage.reset();
  resetIntake(false);
});
function restorePage() {
  reviewId = reviewReference(location.hash);
  if (!reviewId) resumeIntake();
  route(false);
}
window.addEventListener("pageshow", event => {
  if (event.persisted) restorePage();
});

function connection() { byId("offline").hidden = navigator.onLine; }
window.addEventListener("online", connection);
window.addEventListener("offline", connection);
connection();
restorePage();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    announce("Offline access is unavailable in this browser. You can still run checks online.");
  });
}
