// SPDX-License-Identifier: Apache-2.0
import {setupAccessibility} from "./accessibility.js";
import {clearDraft} from "./answers.js";
import {changedResults, forgetReview, reviewStatusCopy} from "./applicant-review.js";
import {documentWords, explain, programmes, visitOptions} from "./easy-read.js";
import {add, showSource} from "./programme-details.js";
import {
  documentName, filterCases, nextPending, queueCounts, reviewInstruction, reviewLabels, statuses,
} from "./review-queue.js";

setupAccessibility();
const byId = id => document.getElementById(id);
const say = message => { byId("announcement").textContent = message; };
const outcomes = {
  ELIGIBLE: "May get this help", CONDITIONALLY_ELIGIBLE: "More details needed", INELIGIBLE: "No match for now",
};
const actions = {CASE_CREATED: "Case created", REQUEST_MORE_INFO: "More information requested",
  APPROVE_FOR_REFERRAL: "Approved for referral", DEFER: "Put on hold", OVERRIDE_RULE_OUTCOME: "Result changed"};
const decisionStatuses = {
  APPROVE_FOR_REFERRAL: "APPROVED_FOR_REFERRAL", REQUEST_MORE_INFO: "NEEDS_INFO",
  DEFER: "DEFERRED", OVERRIDE_RULE_OUTCOME: "OVERRIDDEN_BY_OFFICER",
};
const roles = {applicant_intake: "Applicant", system: "System", caseworker: "Caseworker", ngo_advocate: "NGO advocate"};
const stamp = new Intl.DateTimeFormat("en-TT", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "America/Port_of_Spain",
});

let summaries = [];
let active = null;
let navigation = 0;
let mode = null;
let localTabs;
// The reviewer key lives only for the lifetime of this page.
let reviewerKey = "";
let reviewerRole = "";
class SignInRequired extends Error {}
class StaleDecision extends Error {}

function options(id, values) {
  for (const [value, label] of Object.entries(values)) byId(id).add(new Option(label, value));
}
for (const [code, {group, label}] of Object.entries(statuses)) {
  if (code !== group) byId(group + "-options").append(new Option(label, code));
}
options("programme", Object.fromEntries(Object.entries(programmes).map(([code, {title}]) => [code, title])));
options("outcome", outcomes);
for (const select of document.querySelectorAll("select")) {
  const full = document.createElement("span");
  full.className = "full-value";
  full.setAttribute("aria-hidden", "true");
  select.after(full);
  select.addEventListener("change", () => {
    full.textContent = select.value ? select.selectedOptions[0].text : "";
  });
}

async function api(path, method = "GET", decision) {
  const init = {method, cache: "no-store", redirect: "error", headers: {}};
  if (reviewerKey) init.headers.Authorization = "Bearer " + reviewerKey;
  if (decision) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(decision);
  }
  let response;
  try {
    response = await fetch("/api/" + path, init);
  } catch {
    throw new Error(decision
      ? "We could not tell if the decision was saved. Check your connection. Open the case and check the case history before you try again."
      : "Could not reach Humanova. Check your connection.");
  }
  if (response.status === 401) throw new SignInRequired("Check your reviewer key and sign in again.");
  if (decision && response.status === 409) {
    throw new StaleDecision("This case changed. Your decision was not saved. Load the latest decision to review it. Your draft will stay here.");
  }
  if (method === "DELETE" && response.status === 204) return;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) throw new Error(payload?.detail || "Could not load the review. Try again.");
  return {data: payload, role: response.headers.get("X-Reviewer-Role")};
}

function showPriority(parent, item) {
  const level = item.priority_level.toLowerCase();
  add(parent, "span", level[0].toUpperCase() + level.slice(1), "pill " + level);
}
function showStatus(parent, item) {
  const {label, kind} = statuses[item.review_status];
  return add(parent, "span", label, "pill " + kind);
}

function cell(row, label, text = "") {
  const item = add(row, "td", text);
  item.setAttribute("role", "cell");
  item.dataset.label = label;
  return item;
}

function filters() {
  return {
    reference: byId("reference-filter").value, district: byId("district-filter").value,
    status: byId("status-filter").value, highOnly: byId("high-only").checked,
  };
}

function reviewLink(id, item) {
  const link = byId(id);
  link.hidden = !item;
  if (item) link.href = "#" + item.case_id;
  else link.removeAttribute("href");
}

const views = document.querySelectorAll(".metrics button");
function showQueue(announce = true) {
  const criteria = filters();
  const visible = filterCases(summaries, criteria);
  for (const button of views) {
    button.setAttribute("aria-pressed", String(button.dataset.status === criteria.status));
  }
  reviewLink("start-review", nextPending(visible));
  const rows = byId("queue-rows");
  const fragment = document.createDocumentFragment();
  for (const item of visible) {
    const row = add(fragment, "tr");
    row.setAttribute("role", "row");
    const heading = add(row, "th");
    heading.scope = "row";
    heading.setAttribute("role", "rowheader");
    const link = add(heading, "a", item.case_id, "case-link");
    link.href = "#" + item.case_id;
    const caption = item.is_synthetic ? "Example · " + item.applicant_label
      : stamp.format(new Date(item.created_at_utc)) + " (T&T)";
    add(heading, "span", caption, "case-label");
    cell(row, "District", item.district);
    showPriority(cell(row, "Priority"), item);
    showStatus(cell(row, "Status"), item);
    const checks = cell(row, "What to check");
    const {alerts, rules} = reviewLabels(item);
    for (const alert of alerts) add(checks, "span", alert, "flag");
    if (rules.length) add(checks, "p", rules.join(" · "));
    if (!checks.childElementCount) checks.textContent = "Standard review";
  }
  rows.replaceChildren(fragment);
  byId("empty").hidden = visible.length > 0;
  byId("empty").textContent = summaries.length ? "No cases match. Try clearing the filters."
    : "No one has sent a case yet. Use Refresh to check again.";
  rows.closest("table").hidden = !visible.length;
  byId("count").textContent = visible.length + " of " + summaries.length + (summaries.length === 1 ? " case" : " cases");
  for (const id of ["queue-title", "queue-heading"]) byId(id).setAttribute("aria-describedby", visible.length ? "count" : "empty");
  if (announce) say(visible.length ? "Showing " + byId("count").textContent : byId("empty").textContent);
}

function updateQueue(items, announce) {
  summaries = items;
  const district = byId("district-filter");
  const selected = district.value;
  district.length = 1;
  const districts = [...new Set(items.map(item => item.district))].sort();
  for (const name of districts) district.add(new Option(name, name));
  district.value = districts.includes(selected) ? selected : "";
  district.nextElementSibling.textContent = district.value;
  const counts = queueCounts(items);
  for (const button of views) button.querySelector("strong").textContent = counts[button.dataset.status || "all"];
  byId("high").textContent = counts.high;
  showQueue(announce);
}

for (const button of views) {
  button.onclick = () => {
    const select = byId("status-filter");
    select.value = button.dataset.status;
    select.dispatchEvent(new Event("change", {bubbles: true}));
  };
}
byId("filters").onsubmit = event => event.preventDefault();
byId("reference-filter").oninput = () => showQueue();
byId("filters").onchange = event => {
  if (event.target.id !== "reference-filter") showQueue();
};
byId("filters").onreset = () => {
  for (const el of byId("filters").querySelectorAll(".full-value")) el.textContent = "";
  // A browser-initiated reset restores controls after the reset event dispatch.
  requestAnimationFrame(() => { if (!byId("queue").hidden) showQueue(); });
};

function list(parent, items, emptyMessage) {
  if (items.length) {
    const ul = add(parent, "ul");
    for (const item of items) add(ul, "li", item);
  } else if (emptyMessage) add(parent, "p", emptyMessage);
}

function describeCheck(check) {
  const text = [documentName(check.document_type),
    check.is_acceptable ? "passed the basic checks" : "needs review"];
  if (check.is_blurry) text.push("blurry photo");
  if (check.resolution_ok === false) text.push("photo too small");
  if (check.name_matches_applicant === false) text.push("the name did not match");
  if (check.missing_elements.length) {
    const missing = check.missing_elements.map(label => documentWords.get(label) ?? label);
    text.push("missing or hard to read — " + missing.join(", "));
  }
  return text.join(" · ");
}

function clearCase() {
  active = null;
  byId("local-handoff").hidden = byId("return-applicant").hidden = true;
  byId("back-to-applicant").removeAttribute("href");
  byId("return-applicant").removeAttribute("href");
  for (const id of ["case-title", "case-caption", "case-badges", "triggers", "checks",
                    "accommodations", "outcomes", "sources", "timeline"]) {
    byId(id).replaceChildren();
  }
}

function showCase(item) {
  clearCase();
  active = item;
  // Keep the fallback list accurate even if the next queue fetch fails.
  const row = summaries.find(summary => summary.case_id === item.case_id);
  if (row) row.review_status = item.review_status;
  byId("case-title").textContent = item.case_id;
  byId("case-caption").textContent = [
    item.is_synthetic && "Example", item.applicant_label, item.district, item.disability_type?.replaceAll("_", " "),
    !item.is_synthetic && stamp.format(new Date(item.created_at_utc)) + " (T&T)",
  ].filter(Boolean).join(" · ");
  showPriority(byId("case-badges"), item);
  showStatus(byId("case-badges"), item).id = "case-status";
  const local = mode === "local" && !item.is_synthetic;
  byId("case-title").setAttribute("aria-describedby", local ? "case-status handoff-title" : "case-status");
  if (local) {
    byId("local-handoff").hidden = byId("return-applicant").hidden = false;
    byId("back-to-applicant").href = byId("return-applicant").href = "/#review-" + encodeURIComponent(item.case_id);
  }
  byId("preview-heading").textContent = item.is_synthetic ? "Example applicant view" : "What the applicant will see";
  byId("record").textContent = item.is_synthetic ? "Record decision" : "Record decision and share update";
  list(byId("triggers"), item.review_triggers.map(reviewInstruction), "No alerts. Check the evidence before you decide.");
  list(byId("checks"), item.ocr_checks.map(describeCheck), "No document check was sent.");
  byId("checks").classList.toggle("attention", item.ocr_checks.some(check => !check.is_acceptable));
  list(byId("accommodations"), item.accommodations_requested.map(help => visitOptions.get(help) || help), "None requested.");
  for (const result of item.eligibility_report.decisions) {
    const code = result.programme_code;
    const override = item.programme_overrides[code];
    const details = add(byId("outcomes"), "details", "", "match");
    const status = override ? "Officer’s result · " + outcomes[override] : outcomes[result.status];
    add(details, "summary", programmes[code].title + " · " + status);
    add(details, "p", result.programme_name, "source-label");
    if (override) {
      details.open = true;
      add(details, "p", "Officer’s result — " + outcomes[override], "officer-result");
    }
    add(details, "p", "First result — " + outcomes[result.status]);
    if (result.monthly_or_one_time_benefit_ttd) {
      const amount = result.monthly_or_one_time_benefit_ttd.toLocaleString("en-US");
      add(details, "p", code === "TATT" ? "Up to TT$" + amount + " once" : "TT$" + amount + " per month");
    }
    list(details, result.policy_contradiction_alerts.map(explain));
    list(details, result.reasons.map(explain));
    if (result.missing_requirements.length) {
      add(details, "p", "What is missing");
      list(details, result.missing_requirements.map(explain));
    }
    const change = add(details, "button", "Change this result", "secondary change-result");
    change.setAttribute("aria-label", "Change this result for " + programmes[code].title);
    change.onclick = () => startOverride(code);
  }
  for (const source of item.policy_citations) {
    const details = add(byId("sources"), "details", "", "match");
    add(details, "summary", source.title);
    showSource(details, source);
  }
  for (const event of [...item.audit_log].reverse()) {
    const li = add(byId("timeline"), "li");
    add(li, "strong", actions[event.action]);
    const time = add(li, "time", stamp.format(new Date(event.timestamp_utc)) + " (T&T)");
    time.dateTime = event.timestamp_utc;
    add(li, "p", roles[event.actor_role] + " · " +
      (event.previous_status ? statuses[event.previous_status].label + " → " : "") + statuses[event.new_status].label);
    const created = event.action === "CASE_CREATED" && event.notes === "Pre-assessment queued for human review.";
    add(li, "p", created ? "Sent for a person to check." : event.notes);
    if (event.applicant_message) {
      const message = add(li, "div", "", "applicant-copy");
      add(message, "strong", item.is_synthetic ? "Example message" : "Message to the applicant");
      add(message, "p", event.applicant_message);
    }
  }
}

function showPreview() {
  const status = decisionStatuses[byId("action").value];
  const needsMessage = status === "NEEDS_INFO" && !active.is_synthetic;
  byId("applicant-message").required = needsMessage;
  byId("message-requirement").textContent = needsMessage ? "(required)" : "(optional)";
  byId("message-hint").textContent = status === "NEEDS_INFO"
    ? "Name the missing document or detail and explain how to provide it. Use up to 500 characters."
    : "Explain the next step in plain language. Use up to 500 characters.";
  byId("applicant-preview").hidden = !status;
  if (!status) return;
  const {title, next} = reviewStatusCopy(status, mode);
  byId("preview-title").textContent = title;
  byId("preview-next").textContent = next;
  const code = byId("programme").value;
  const result = byId("outcome").value;
  const changes = {...active.programme_overrides};
  if (status === "OVERRIDDEN_BY_OFFICER" && code && result) changes[code] = result;
  byId("preview-outcome").textContent = changedResults(active.eligibility_report.decisions, changes)
    .map(change => change.programme + " · " + change.original + " → " + change.current).join("\n");
}
// Keep typed text outside the live region so it is not repeated with every keystroke.
byId("applicant-message").oninput = event => {
  byId("preview-message").textContent = event.target.value.trim();
};
byId("outcome").addEventListener("change", showPreview);

function toggleOverride() {
  const hidden = byId("action").value !== "OVERRIDE_RULE_OUTCOME";
  byId("override").hidden = byId("override").disabled = hidden;
  showPreview();
}
byId("action").addEventListener("change", toggleOverride);

function showCurrentResult() {
  const code = byId("programme").value;
  const original = active?.eligibility_report.decisions.find(result => result.programme_code === code);
  byId("current-result").textContent = original
    ? "Current result — " + outcomes[active.programme_overrides[code] || original.status] : "";
}
byId("programme").addEventListener("change", () => {
  // A new programme always needs its own explicit outcome.
  byId("outcome").value = "";
  byId("outcome").nextElementSibling.textContent = "";
  showCurrentResult();
  showPreview();
});

function startOverride(code) {
  if (byId("decision").inert) return;
  if (byId("decision").hidden) resetDecision();
  byId("action").value = "OVERRIDE_RULE_OUTCOME";
  byId("action").dispatchEvent(new Event("change"));
  byId("programme").value = code;
  byId("programme").dispatchEvent(new Event("change"));
  byId("outcome").focus();
}

byId("jump-history").onclick = () => byId("audit-title").focus();
byId("jump-decision").onclick = byId("resume-decision").onclick = () => byId("form-title").focus();
byId("another-decision").onclick = () => {
  resetDecision();
  byId("form-title").focus();
};

function clearDecisionMessages() {
  byId("note").removeAttribute("aria-invalid");
  byId("arrangements").removeAttribute("aria-invalid");
  byId("applicant-message").removeAttribute("aria-invalid");
  if (byId("reload-case").hidden) byId("decision-error").textContent = "";
}

function resetDecision() {
  byId("decision").reset();
  byId("decision").hidden = byId("decision").inert = false;
  byId("record").disabled = false;
  byId("reload-case").hidden = byId("saved").hidden = true;
  byId("history-update").hidden = byId("resume-decision").hidden = true;
  reviewLink("next-case", null);
  for (const id of ["next-message", "decision-success", "handoff-status", "current-result",
                    "preview-title", "preview-outcome", "preview-next", "preview-message"]) byId(id).textContent = "";
  for (const el of byId("decision").querySelectorAll(".full-value")) el.textContent = "";
  clearDecisionMessages();
  toggleOverride();
}

// Keep the draft on the page. A reviewer must read the update and submit again.
byId("reload-case").onclick = async () => {
  const current = navigation;
  const reload = byId("reload-case");
  byId("decision").inert = true;
  say("Loading the latest case history.");
  try {
    const {data} = await api("cases/" + active.case_id);
    if (current !== navigation) return;
    showCase(data);
    showCurrentResult();
    showPreview();
    reload.hidden = true;
    byId("history-update").hidden = byId("resume-decision").hidden = false;
    byId("record").disabled = false;
    clearDecisionMessages();
    byId("audit-title").focus();
    say("Latest history loaded. Check your draft before recording another decision.");
  } catch (error) {
    if (current !== navigation) return;
    if (error instanceof SignInRequired) return signOut(error.message);
    say("");
    byId("decision-error").textContent = error.message + " Your draft has not been saved.";
  } finally {
    if (current === navigation) {
      byId("decision").inert = false;
      if (!reload.hidden) reload.focus();
    }
  }
};

async function offerNextCase(packet) {
  // Refresh the small list independently so a network error cannot mask a saved decision.
  const message = byId("next-message");
  try {
    const {data} = await api("cases/queue");
    if (active !== packet || byId("saved").hidden) return;
    summaries = data;
    const next = nextPending(filterCases(summaries, filters()), packet);
    reviewLink("next-case", next);
    if (!next) message.textContent = "No other pending " + (packet.is_synthetic ? "examples" : "submissions") + " match these filters.";
  } catch (error) {
    if (active !== packet || byId("saved").hidden) return;
    if (error instanceof SignInRequired) return signOut(error.message);
    message.textContent = "Could not check for another case. Return to the case list to refresh it.";
  }
}

byId("decision").oninput = clearDecisionMessages;
byId("decision").onsubmit = async event => {
  event.preventDefault();
  const record = byId("record");
  if (!active || record.disabled || byId("decision").hidden) return;
  const failure = byId("decision-error");
  clearDecisionMessages();
  const note = byId("note").value.trim();
  function invalid(control, message) {
    failure.textContent = message;
    control.setAttribute("aria-invalid", "true");
    control.focus();
  }
  if (note.length < 5) return invalid(byId("note"), "Give a reason of at least 5 characters.");
  const messageField = byId("applicant-message");
  if (messageField.required && !messageField.value.trim()) {
    return invalid(messageField, "Tell the applicant what is missing and how to provide it.");
  }
  // Mirror the server check so the reader can identify the offending field.
  for (const [control, label] of [[byId("note"), "your reason"], [byId("arrangements"), "the visit arrangements"],
                                [messageField, "your message to the applicant"]]) {
    if (/@|https?:\/\/|(?:\d[\s().+-]*){6,}/i.test(control.value)) {
      return invalid(control, "Remove contact details and anything that could identify someone from " + label + ".");
    }
  }
  const decision = {actor_role: reviewerRole || byId("role").value, action: byId("action").value,
    expected_event_id: active.audit_log.at(-1).event_id,
    applicant_message: messageField.value.trim() || null,
    officer_note: note, accommodation_notes: byId("arrangements").value.trim() || null};
  if (decision.action === "OVERRIDE_RULE_OUTCOME") {
    decision.override_programme_code = byId("programme").value;
    decision.override_status = byId("outcome").value;
  }
  const current = navigation;
  record.disabled = true;
  byId("decision").inert = true;
  say("Recording decision.");
  try {
    const {data: packet} = await api("cases/" + active.case_id + "/decision", "POST", decision);
    if (current !== navigation) return;
    showCase(packet);
    resetDecision();
    const message = byId("decision-success");
    message.textContent = actions[decision.action] + ". Decision saved in the case history for " + packet.case_id + ".";
    byId("handoff-status").textContent = packet.is_synthetic
      ? "This is an example. No one receives this update."
      : mode === "local"
        ? "Open the applicant’s update, then hand the device back so they can see their next step."
        : "The applicant can see this update in the browser they used to send their results.";
    byId("decision").hidden = true;
    byId("saved").hidden = false;
    message.focus();
    if (mode === "staff" || packet.is_synthetic || summaries.length) offerNextCase(packet);
  } catch (error) {
    if (current !== navigation) return;
    if (error instanceof SignInRequired) return signOut(error.message);
    if (error instanceof StaleDecision) byId("reload-case").hidden = false;
    failure.textContent = error.message;
  } finally {
    if (current === navigation) {
      byId("decision").inert = false;
      record.disabled = !byId("reload-case").hidden;
      say("");
      if (record.disabled) byId("reload-case").focus();
      else if (failure.textContent && document.activeElement === document.body) record.focus();
    }
  }
};

function configurePortal(value) {
  if (value !== "staff" && value !== "local") throw new Error("Could not determine how to access reviews.");
  mode = value;
  byId("clear-session").hidden = mode === "staff";
  byId("role-choice").hidden = byId("role").disabled = mode === "staff";
  byId("local-intro").hidden = mode !== "local";
  byId("staff-intro").hidden = mode !== "staff";
  if (mode === "local" && "BroadcastChannel" in window) {
    // Other open portal tabs must also remove their copy of the cleared cases.
    localTabs = new BroadcastChannel("humanova-local-review");
    localTabs.onmessage = event => {
      if (event.data !== "cleared") return;
      forgetReview();
      returnToQueue();
    };
  }
}

function resetPortal() {
  // Discard late responses, private text and key material even when the browser caches this page for Back.
  ++navigation;
  mode = null;
  localTabs?.close();
  localTabs = null;
  reviewerKey = reviewerRole = "";
  document.title = "Caseworker review | Humanova";
  for (const id of ["queue", "detail", "reviewer", "sign-in", "clear-session"]) byId(id).hidden = true;
  for (const id of ["announcement", "reviewer-role", "key-error", "load-error"]) byId(id).textContent = "";
  byId("reviewer-key").value = "";
  byId("clear-session").disabled = false;
  byId("sign-in-button").disabled = byId("reviewer-key").readOnly = false;
  byId("filters").reset();
  updateQueue([], false);
  resetDecision();
  clearCase();
}

function signOut(message = "") {
  resetPortal();
  configurePortal("staff");
  byId("sign-in").hidden = false;
  byId("key-error").textContent = message;
  byId("reviewer-key").focus();
}

byId("sign-out").onclick = () => {
  history.replaceState(null, "", "/caseworker");
  signOut();
  say("Signed out.");
};
byId("sign-in").onsubmit = event => {
  event.preventDefault();
  if (mode !== "staff" || reviewerKey) return;
  const input = byId("reviewer-key");
  reviewerKey = input.value.trim();
  input.value = "";
  if (!/^[!-~]+$/.test(reviewerKey)) return signOut("Check your reviewer key and try again.");
  byId("key-error").textContent = "";
  byId("sign-in-button").disabled = input.readOnly = true;
  navigate();
};

function returnToQueue() {
  resetPortal();
  history.replaceState(null, "", "/caseworker");
  navigate();
}

byId("clear-session").onclick = async () => {
  if (mode !== "local" || !window.confirm(
    "Clear this tab’s answers and delete the cases and decisions from this browser session? The examples will reset. You cannot undo this."
  )) return;
  byId("clear-session").disabled = true;
  // Clear this tab even if the user leaves before the server replies.
  const cleared = clearDraft();
  const forgotten = forgetReview();
  try {
    await api("cases", "DELETE");
    if (mode !== "local") return;
    localTabs?.postMessage("cleared");
    returnToQueue();
  } catch {
    byId("load-error").textContent = "We could not tell if the cases and decisions were deleted. Check your connection and try again.";
  } finally {
    if (!cleared || !forgotten) byId("load-error").textContent += " Couldn’t clear all saved details from this tab. Close it before sharing your device.";
    byId("clear-session").disabled = false;
  }
};

async function navigate({focus = true, refresh = false} = {}) {
  const current = ++navigation;
  const previous = active?.case_id;
  const id = /^#(?:SYNTH-CASE-\d{3,}|CASE-[A-F0-9]{8})$/.test(location.hash) ? location.hash.slice(1) : null;
  clearCase();
  resetDecision();
  byId("load-error").textContent = "";
  byId("detail").hidden = true;
  // Keep a visible list during manual refresh, but never reveal pre-decision rows on return.
  if (!refresh) byId("queue").hidden = true;
  // Announce only noticeable waits. Focus describes the destination on navigation.
  say("");
  let slow = false;
  const loading = setTimeout(() => {
    if (current !== navigation) return;
    slow = true;
    say(id ? "Loading review." : "Loading case list.");
  }, 700);
  try {
    if (!mode) {
      const {data} = await api("review-mode");
      if (current !== navigation) return;
      configurePortal(data.mode);
    }
    const signingIn = mode === "staff" && !reviewerRole;
    if (signingIn && !reviewerKey) {
      byId("sign-in").hidden = false;
      if (slow) say("Sign in to review cases.");
      return;
    }
    // Verify the reviewer against the queue even when a bookmarked case no longer exists.
    const {data, role} = await api(id && !signingIn ? "cases/" + id : "cases/queue");
    if (current !== navigation) return;
    if (slow) say("");
    if (mode === "staff") {
      if (role !== "caseworker" && role !== "ngo_advocate") {
        return signOut("Cannot verify your role. Reload the page to check access.");
      }
      reviewerRole = role;
      byId("reviewer-role").textContent = roles[role];
      byId("reviewer").hidden = false;
      byId("sign-in").hidden = true;
      if (signingIn && id) return navigate();
    }
    if (id) {
      showCase(data);
      byId("detail").hidden = false;
      document.title = id + " | Caseworker review";
      byId("case-title").focus();
    } else {
      document.title = "Caseworker review | Humanova";
      byId("queue").hidden = false;
      updateQueue(data, !focus && (refresh || slow));
      if (focus) {
        const prior = document.querySelector('.case-link[href="#' + previous + '"]');
        (prior || byId(previous ? "queue-heading" : "queue-title")).focus();
      }
    }
  } catch (error) {
    if (current !== navigation) return;
    say("");
    if (error instanceof SignInRequired || (mode === "staff" && !reviewerRole)) return signOut(error.message);
    updateQueue(summaries, false);
    byId("queue").hidden = false;
    byId("load-error").textContent = error.message + " Use Refresh to load the case list again.";
    byId("refresh").focus();
  } finally {
    clearTimeout(loading);
  }
}

byId("refresh").onclick = () => {
  history.replaceState(null, "", "/caseworker");
  navigate({focus: false, refresh: true});
};
window.addEventListener("hashchange", () => navigate());
window.addEventListener("pagehide", resetPortal);
window.addEventListener("pageshow", event => { if (event.persisted) navigate({focus: false}); });
navigate({focus: false});
