// SPDX-License-Identifier: Apache-2.0
import { listen, speak, spokenNumber, voiceGrants, supportsRecognition, supportsSpeech } from "./voice.js";
import { setupAccessibility } from "./accessibility.js";
import { setupCamera } from "./camera.js";
import { numericAnswer, numericFields } from "./answers.js";

const byId = id => document.getElementById(id);
const all = (query, root = document) => Array.from(root.querySelectorAll(query));
const form = byId("eligibility-form");
const docForm = byId("document-form");
const reviewForm = byId("review-form");
const intro = byId("intro");
const eligibilityIntro = intro.textContent;
const stepGuide = byId("step-guide");
const listenStep = byId("listen-step");
const field = name => form.elements.namedItem(name);
function announce(message, alreadyVisible = false, spoken = false) {
  const status = byId("status");
  status.setAttribute("aria-live", spoken ? "off" : "polite");
  status.classList.toggle("visually-hidden", alreadyVisible);
  status.textContent = message;
}
const mic = (name, label, style = "") => `<button type="button" class="mic ${style}" data-field="${name}"
  aria-label="Speak your answer for ${label}" title="Use voice input" ${supportsRecognition ? "" : "hidden"}>
  <svg aria-hidden="true"><use href="#mic"/></svg></button>`;

// Only static question definitions go into the form templates.
function numberField(name, label, placeholder, hint = "") {
  return `<div class="field" id="group-${name}">
    <label for="${name}">${label}</label>
    <p class="hint" id="${name}-hint">${hint}</p>
    <div class="entry">
      <input type="text" id="${name}" name="${name}" inputmode="${numericFields[name].decimal ? "decimal" : "numeric"}"
        aria-required="true" placeholder="${placeholder}" aria-describedby="${name}-hint ${name}-error">
      ${mic(name, label)}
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

function yesNo(name, question, easy, hint = "") {
  return `<fieldset class="field" id="group-${name}" role="radiogroup" aria-required="true">
    <legend data-easy="${easy}">${question}</legend>
    <p class="hint" id="${name}-hint">${hint}</p>
    <div class="choices">${choice("radio", name, "true", "Yes", 1)}${choice("radio", name, "false", "No", 0)}</div>
    <p class="error" id="${name}-error"></p>
  </fieldset>`;
}

const grants = [
  ["DAGA", "Disability Assistance Grant (adult or minor)"],
  ["PAG", "Public Assistance Grant"],
  ["NIB Invalidity Grant", "NIB Invalidity Grant"],
  ["Food Support Card", "Food Support Card"],
  ["Senior Citizens' Pension", "Senior Citizens’ Pension"],
];
const steps = [
  ["About you",
    numberField("age", "How old are you?", "Enter your age in years")
    + yesNo("is_tt_citizen_or_resident", "Are you a citizen or legal resident of Trinidad and Tobago?",
      "Are you a citizen of T&T or do you have permission to live here?")],
  ["Where you live",
    numberField("years_residing_in_tt", "How many years have you lived in Trinidad and Tobago?",
      "Years in T&T", "Count the time you have lived here continuously. You can use part of a year, such as 2.5.")
    + numberField("months_abroad_last_3_years", "How many months did you spend outside T&T in the last 3 years?",
      "Months away", "Add all trips together. Enter 0 if you stayed in T&T.")
    + yesNo("medical_absence_exception", "Was the time away beyond six months for medical treatment?",
      "Did you stay away longer than 6 months for medical care?")],
  ["Disability and care",
    `<div class="field">
      <label for="disability_type" data-easy="What kind of disability do you have?">Which type of disability best describes your situation?</label>
      <p class="hint" id="disability-hint">If you are checking for a child, choose the child’s disability. Caregivers without a disability can select Other.</p>
      <select id="disability_type" name="disability_type" aria-describedby="disability-hint disability_type-error" aria-required="true">
        <option value="">Choose</option>
        <option value="visual">Visual</option><option value="hearing">Hearing</option>
        <option value="physical">Physical</option>
        <option value="intellectual_developmental">Intellectual or developmental</option>
        <option value="multiple">Multiple disabilities</option>
        <option value="other">Other or caregiver</option>
      </select>
      <p class="error" id="disability_type-error"></p>
    </div>`
    + yesNo("is_permanent_and_severe", "Is the disability permanent and severe or complete?",
      "Is the disability severe and expected to last for life?", "Choose No if you are applying only as a caregiver.")
    + yesNo("has_gmo_or_paediatric_certification", "Do you have medical certification for this disability?",
      "Has a doctor given you a certificate for the disability?",
      "For adults, this is a report from a Government Medical Officer. For children, it is from a paediatrician or authorised doctor.")],
  ["Income and household",
    numberField("annual_income_ttd", "What is your personal income per year in TT dollars?",
      "Annual income in TT$", "Enter 0 if you have no income.")
    + numberField("household_size", "How many people live in your household?", "Number of people",
      "Include yourself.")
    + yesNo("household_income_inadequate", "Is your household income too low to cover basic needs?",
      "Does your household lack money for things like food and rent?", "A caseworker will check your household’s finances.")
    + yesNo("is_caregiver_for_disabled_child", "Do you care for a child with a disability?",
      "Do you look after a child with a disability?")],
  ["Current support",
    `<fieldset class="field">
      <legend>Which benefits do you already receive?</legend>
      <div class="heading-row"><p id="existing_grants-hint" class="hint">Choose all that apply. Leave blank for none.</p>
      ${mic("existing_grants", "current benefits", "multi-mic")}</div>
      <div class="choices grants">${grants.map(([value, label], i) => choice("checkbox", "existing_grants", value, label, i)).join("")}</div>
      <p class="error" id="existing_grants-error"></p>
    </fieldset>`
    + yesNo("previous_device", "Have you used the TATT mobile device subsidy before?",
      "Has TATT helped pay for a phone for you before?")
    + numberField("years_since_last_tatt_device", "How many full years ago did you last use the subsidy?",
      "Years since your last device", "Enter 0 for less than one year.")],
];
byId("steps").innerHTML = steps.map(([, body]) => `<div class="step" hidden>${body}</div>`).join("");
// Without Listen, the age field is the first control. Keep errors ahead of the guide.
if (!supportsSpeech) {
  const age = field("age");
  age.setAttribute("aria-describedby", age.getAttribute("aria-describedby") + " intro step-guide");
}
const visitOptions = [
  "Large print", "Sign language interpreter", "Step-free access", "Wheelchair access",
  "Quiet waiting area", "Plain-language guidance", "Screen reader", "Reading assistance",
];
byId("visit-options").innerHTML = visitOptions.map((item, index) =>
  choice("checkbox", "accommodations_requested", item, item, index, "visit-hint")).join("");
const pages = all(".step");
let current = 0;
let reportData = null;
let easy = false;
let documents = false;
let uploading = false;
let evaluating = false;
let latestCheck = null;
let intake = 0;

function updateCondition(name, show) {
  const group = byId("group-" + name);
  group.hidden = !show;
  for (const input of all("input", group)) input.disabled = !show;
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
    const name = group.querySelector("input").name;
    if (name !== "previous_device") profile[name] = answers.get(name) === "true";
  }
  return profile;
}

function errorNode(input) {
  const descriptions = input.getAttribute("aria-describedby").split(" ");
  return byId(descriptions.findLast(id => id.endsWith("-error")));
}

function showError(input, message) {
  errorNode(input).textContent = message;
  const inputs = input.type === "radio" ? field(input.name) : [input];
  for (const item of inputs) {
    if (message) item.setAttribute("aria-invalid", "true");
    else item.removeAttribute("aria-invalid");
  }
}

function validate(container) {
  let first;
  for (const input of all("input:enabled,select:enabled", container)) {
    const state = input.validity;
    let message = "";
    if (Object.hasOwn(numericFields, input.name)) message = numericAnswer(input.name, input.value).error || "";
    else if (input.type === "radio" && !field(input.name).value) message = "Choose Yes or No.";
    else if (input.type === "select-one" && !input.value) message = "Choose an option.";
    else if (input.type === "file" && !input.files.length) message = "Choose a photo.";
    else if (input.type === "file" && input.files[0].size > 10 * 1024 * 1024) message = "Choose a photo of 10 MiB or less.";
    else if (!state.valid) message = "Check your answer and try again.";
    showError(input, message);
    if (message && !first) first = input;
  }
  // Enter can submit from the invalid field itself. Refocusing it won't
  // announce the updated description to a screen reader.
  if (first && first === document.activeElement) announce(errorNode(first).textContent, true);
  else first?.focus();
  return !first;
}

function showStep(index, focus = true) {
  stopAudio();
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

function clearErrors(container) {
  for (const input of all("[aria-invalid]", container)) showError(input, "");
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
    if (byId("status").classList.contains("visually-hidden")) announce("");
    showError(event.target, "");
    container.querySelector('[role="alert"]').textContent = "";
    updateBranches();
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

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (evaluating) return;
  stopAudio();
  if (!validate(pages[current])) return;
  if (current < steps.length - 1) return showStep(current + 1);
  const session = intake;
  const submittedPage = pages[current];
  const body = JSON.stringify(collectAnswers());
  const failure = byId("eligibility-error");
  failure.textContent = "";
  evaluating = true;
  submittedPage.inert = true;
  byId("back").disabled = byId("next").disabled = true;
  byId("next").querySelector("span").textContent = "Checking…";
  announce("Checking all four programmes. This may take a moment.");
  try {
    const report = await post("evaluate", {headers: {"Content-Type": "application/json"}, body});
    if (session !== intake) return;
    reportData = report;
    renderResults();
    if (!documents) {
      announce("");
      byId("result-title").focus();
    }
  } catch (error) {
    if (session !== intake) return;
    failure.textContent = error.message;
    if (!documents) announce("");
  } finally {
    evaluating = false;
    submittedPage.inert = false;
    byId("back").disabled = byId("next").disabled = false;
    if (session === intake) {
      byId("next").querySelector("span").textContent = "See my results";
      if (!documents && failure.textContent) focusForRetry(byId("next"), submittedPage);
    }
  }
});
byId("back").onclick = () => showStep(current - 1);
byId("edit").onclick = () => {
  byId("review-status").textContent = "";
  showStep(0);
};
function resetIntake(focus) {
  // Never attach a late response to a new person's assessment.
  intake++;
  latestCheck = null;
  clearDocument();
  reviewForm.reset();
  reviewForm.querySelector("details").open = false;
  reviewForm.querySelector(".full-value").textContent = "";
  reviewForm.hidden = false;
  byId("review-document").hidden = true;
  byId("check-hint").textContent = "";
  byId("review-status").textContent = "";
  byId("open-case").hidden = true;
  byId("open-case").removeAttribute("href");
  byId("edit").hidden = false;
  form.reset();
  for (const value of all(".full-value", form)) value.textContent = "";
  clearErrors(form);
  showStep(0, focus);
}
byId("reset").onclick = () => resetIntake(true);

reviewForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (!reportData || reviewForm.hidden || reviewForm.inert || uploading) return;
  stopAudio();
  const session = intake;
  const local = reportData.review_mode === "local";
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
      headers: {"Content-Type": "application/json", "X-Review-Mode": reportData.review_mode},
      body: JSON.stringify(submission),
    });
    if (session !== intake) return;
    reviewForm.hidden = byId("edit").hidden = true;
    const link = byId("open-case");
    if (local) {
      link.href = "/caseworker#" + encodeURIComponent(result.case_id);
      link.hidden = false;
    }
    status.textContent = (local ? "Ready for review in this browser. " : "Sent to the review team. ")
      + "Your reference is " + result.case_id + ".";
  } catch (error) {
    if (session === intake) status.textContent = error.message;
  } finally {
    reviewForm.inert = false;
    byId("edit").disabled = byId("reset").disabled = false;
    if (session === intake && !documents) {
      if (!reviewForm.hidden) focusForRetry(byId("send-review"), reviewForm);
      else focusForRetry(local ? byId("open-case") : byId("reset"), reviewForm);
    }
  }
});

const outcome = {
  ELIGIBLE: ["Possible match", "You may qualify", ""],
  CONDITIONALLY_ELIGIBLE: ["More information needed", "We need more details", "conditional"],
  INELIGIBLE: ["No match on these answers", "No match for now", "unmatched"],
};

function node(parent, tag, text = "", className = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = className;
  parent.append(item);
  return item;
}

function list(parent, items) {
  if (!items.length) return;
  const ul = node(parent, "ul");
  for (const item of items) node(ul, "li", item);
}

function link(parent, label, url) {
  if (!url?.startsWith("https://")) return;
  const a = node(parent, "a", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", label + " (opens in a new tab)");
}

function summaryText() {
  const matches = reportData.report.decisions.filter(d => d.status === "ELIGIBLE").length;
  return matches === 1 ? "We found one possible match." :
    matches ? `We found ${matches} possible matches.` : "We found no clear matches. Check the details below.";
}

const names = {
  DAGA: "Adult Disability Assistance", DAGM: "Minor Disability Assistance",
  PAG: "Public Assistance Grant", TATT: "TATT Device Subsidy",
};

function renderResults() {
  const {report, citations} = reportData;
  byId("review-hint").textContent = reportData.review_mode === "staff"
    ? "Caseworkers and advocates with a reviewer key can see your summary until the server restarts."
    : "Review the summary in person with someone you trust. Anyone using this browser session can see it until you clear the session in the portal or the server restarts.";
  const container = byId("decisions");
  container.replaceChildren();
  node(container, "p", summaryText() + " An officer must confirm your eligibility.").id = "result-summary";
  const warning = report.decisions.some(item => item.policy_contradiction_alerts.length);
  if (warning) {
    const alert = node(container, "section", "", "notice");
    const headline = node(alert, "h3", "The adult grant rules differ");
    headline.insertAdjacentHTML("afterbegin", '<svg aria-hidden="true"><use href="#warning"/></svg>');
    node(alert, "p", easy
      ? "The website says 18+ and 3 years in T&T. The form says 40+ and 20 years. Ask your Local Board which rules apply before you travel."
      : "18+ vs 40+ — the Ministry’s website says age 18+ and 3 years of residence. Its application form says 40+ and 20 years. Check with a Local Board officer before making a trip.");
    for (const source of citations.DAGA) {
      link(alert, source.id === "msdfs-adult-form-discrepancy" ? "Compare the application form" : "Check the Ministry’s guidance", source.url);
    }
  }
  if (report.requires_caseworker_review) {
    const review = node(container, "details", "", "match");
    node(review, "summary", easy ? "What an officer needs to check" : "Caseworker review needed");
    list(review, report.review_triggers);
  }
  const rank = ["ELIGIBLE", "CONDITIONALLY_ELIGIBLE", "INELIGIBLE"];
  const sorted = [...report.decisions].sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status));
  for (const item of sorted) {
    const code = item.programme_code;
    const card = node(container, "section", "", "match");
    card.dataset.status = item.status;
    const status = outcome[item.status];
    const heading = node(card, "h3", "", "result-heading");
    node(heading, "span", names[code], "programme-name");
    node(heading, "span", " — ", "visually-hidden");
    node(heading, "span", status[easy ? 1 : 0], "outcome " + status[2]);
    if (item.monthly_or_one_time_benefit_ttd) {
      const amount = "TT$" + item.monthly_or_one_time_benefit_ttd.toLocaleString("en-US");
      node(card, "p", code === "TATT" ? "Up to " + amount + " towards a device" : amount + " per month", "amount");
    }
    if (item.status === "INELIGIBLE") node(card, "p", item.reasons[0]);
    else if (code === "TATT") {
      node(card, "p", item.reasons.some(reason => reason.startsWith("Option 1:"))
        ? "Option 1 requires proof that you receive a disability grant. No extra medical report is needed."
        : "Option 2 requires medical evidence and proof that you receive a qualifying benefit.");
    } else {
      node(card, "p", {
        DAGA: "Ask your Local Board to check your Government Medical Officer’s report and ability to earn a living.",
        DAGM: "A parent or guardian should take the child’s medical report to a Local Board office.",
        PAG: "A caseworker must check your household income and situation.",
      }[code]);
    }
    list(card, item.missing_requirements);
    const details = node(card, "details");
    const summary = node(details, "summary", easy ? "More about this result" : "Reasons and sources");
    node(summary, "span", " for " + names[code], "visually-hidden");
    list(details, item.reasons);
    if (item.status !== "INELIGIBLE") {
      list(details, item.submission_channels.filter(channel => !channel.startsWith("https://")));
    }
    for (const source of citations[code]) {
      link(details, source.title, source.url);
      node(details, "p", source.content);
    }
  }
  form.hidden = true;
  byId("results").hidden = false;
  byId("eligibility").setAttribute("aria-labelledby", "result-title");
}

function clearDocument() {
  closeCamera();
  docForm.reset();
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
    const docLabel = byId("document-type").selectedOptions[0].text;
    byId("check-hint").textContent = docLabel + (is_acceptable ? " passed." : " needs attention.")
      + " Only the check summary is shared. The photo and name stay out of the portal.";
    const heading = result.is_acceptable ? "Basic checks passed" : "Check the photo again";
    byId("document-title").textContent = heading;
    const output = byId("document-feedback");
    output.replaceChildren();
    list(output, result.actionable_feedback);
    if (result.missing_elements.length) {
      node(output, "p", "Missing or hard to read", "missing");
      list(output, result.missing_elements);
    }
    if (result.detected_keywords.length) {
      node(output, "p", "Wording found");
      list(output, result.detected_keywords);
    }
    if (result.name_matches_applicant) node(output, "p", "The name you entered was found.");
    if (!result.is_blurry && result.resolution_ok) {
      node(output, "p", "The image is clear enough and meets the minimum size.");
    }
    docForm.hidden = true;
    byId("document-result").hidden = false;
    byId("listen-doc").querySelector("span").textContent = "Read results aloud";
    if (documents) {
      byId("document-title").focus();
      const feedback = result.actionable_feedback.join(" ");
      announce(result.is_acceptable ? feedback.replace(/^The basic checks passed\. /, "") : feedback, true);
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
// filenames, case references, or the text of expandable policy disclosures.
function sentences(parts) {
  return parts.map(text => text.trim()).filter(Boolean)
    .map(text => /[.!?]$/.test(text) ? text : text + ".").join(" ");
}

function promptText(container) {
  const sections = [];
  for (const group of all(".field:not([hidden])", container)) {
    const label = group.querySelector("label:not(.choice),legend");
    const lines = [label.textContent];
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
  const sections = [root.querySelector("p").textContent];
  const conflict = root.querySelector(".notice p");
  if (conflict) {
    sections.push(sentences(["The adult grant rules differ.", conflict.textContent.replace(/^18\+ vs 40\+ — the /, "The ")]));
  }
  for (const card of all("section.match", root)) {
    const lines = [];
    const title = card.querySelector(".programme-name").textContent.replace(/Disability Assistance$/, "$& Grant");
    const amount = card.querySelector(".amount")?.textContent.replace(/^Up to/, "up to");
    if (card.dataset.status === "INELIGIBLE") {
      lines.push("Your answers don’t match the requirements for the " + title);
    } else if (card.dataset.status === "CONDITIONALLY_ELIGIBLE") {
      lines.push("An officer needs more information to check if you qualify for the " + title);
      if (amount) lines.push("If approved, you could receive " + amount);
    } else {
      lines.push("You may qualify for the " + title + (amount ? ", which could provide " + amount : ""));
    }
    for (const detail of all(":scope > p:not(.amount)", card)) lines.push(detail.textContent);
    for (const missing of all(":scope > ul > li", card)) lines.push("You still need to provide " + missing.textContent);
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
    else if (paragraph.classList.contains("missing")) {
      const fields = all("li", following).map(item => item.textContent);
      sections.push(sentences(["We couldn’t read the following details.", ...fields]));
    }
  }
  return sections.join("\n\n");
}

listenStep.onclick = event => {
  const guide = current === 0 ? [intro.textContent, stepGuide.textContent] : [];
  read(event.currentTarget, [...guide, steps[current][0] + ".", promptText(pages[current])].join("\n\n"));
};
byId("read-results").onclick = event => read(event.currentTarget, resultText());
byId("listen-doc").onclick = event => read(event.currentTarget,
  docForm.hidden ? documentText() : promptText(docForm) + "\n\n" + sentences(all("#tips li").map(item => item.textContent)));
for (const button of all(".listen")) button.hidden = !supportsSpeech;
byId("voice-support").textContent = [
  !supportsSpeech && "Reading aloud is unavailable in this browser.",
  !supportsRecognition && "Voice input is unavailable. You can type your answers.",
].filter(Boolean).join(" ");

for (const button of all(".mic")) {
  button.onclick = () => {
    const playing = audio?.button === button;
    stopAudio();
    if (playing) return;
    const name = button.dataset.field;
    let feedback = "I couldn’t match the answer. Try again or enter it yourself.";
    button.classList.add("speaking");
    audio = {button, micLabel: button.getAttribute("aria-label")};
    button.setAttribute("aria-label", "Stop voice input");
    announce("Listening. Press the microphone again to stop.");
    audio.cancel = listen(text => {
      if (name === "existing_grants") {
        const values = voiceGrants(text);
        if (values.length) {
          for (const box of field(name)) box.checked = values.includes(box.value);
          feedback = "Check the benefits selected before continuing.";
        }
      } else {
        const value = spokenNumber(text);
        if (value === null) return;
        field(name).value = value;
        field(name).dispatchEvent(new Event("input", {bubbles: true}));
        feedback = "I heard " + value + ". Check the number before continuing.";
      }
    }, message => { stopAudio(); announce(message); }, () => { stopAudio(); announce(feedback); });
  };
}

setupAccessibility(stopAudio);
byId("easy-toggle").onclick = event => {
  stopAudio();
  easy = !easy;
  event.currentTarget.setAttribute("aria-pressed", String(easy));
  for (const item of all("[data-easy]")) {
    if (!item.dataset.standard) item.dataset.standard = item.textContent;
    item.textContent = easy ? item.dataset.easy : item.dataset.standard;
  }
  updateCopy();
  if (reportData) renderResults();
};

function updateCopy() {
  const title = documents ? "Check a document" : "Check your eligibility";
  byId("title").textContent = easy && !documents ? "Find help" : title;
  document.title = title + " | Humanova";
  intro.textContent = documents
    ? easy ? "Take a photo or choose one. We check if it is clear and has the words you need."
      : "Check a photo of your document for blurry text and missing details before a visit to your Local Board."
    : easy ? "Humanova checks if you could get a grant or help paying for a phone. There are five steps."
      : eligibilityIntro;
  byId("privacy-text").textContent = documents
    ? "The server checks your photo and optional name in memory. It discards them after the check."
    : "The server checks your answers without saving the form. You choose whether to share a summary for review.";
}
function route(focus = true) {
  stopAudio();
  documents = location.hash === "#documents";
  if (!documents && !uploading) clearDocument();
  byId("documents").hidden = byId("tips").hidden = !documents;
  byId("eligibility").hidden = byId("programmes").hidden = documents;
  for (const a of all("nav a")) {
    if (a.hash === (documents ? "#documents" : "#eligibility")) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  updateCopy();
  if (focus) {
    byId("title").focus({preventScroll: true});
    window.scrollTo(0, 0);
  }
}
for (const a of all('header a[href^="#"]')) {
  a.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (a.hash !== location.hash) history.pushState(null, "", a.hash);
    route();
  };
}
window.addEventListener("popstate", () => {
  if (location.hash !== "#main") route();
});
window.addEventListener("pagehide", () => {
  resetIntake(false);
});

function connection() { byId("offline").hidden = navigator.onLine; }
window.addEventListener("online", connection);
window.addEventListener("offline", connection);
connection();
showStep(0, false);
route(false);
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    announce("Offline access is unavailable in this browser. You can still run checks online.");
  });
}
