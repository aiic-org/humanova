// SPDX-License-Identifier: Apache-2.0
import {setupAccessibility} from "./accessibility.js";

setupAccessibility();
const byId = id => document.getElementById(id);
const say = message => { byId("announcement").textContent = message; };
const statuses = {
  PENDING_REVIEW: ["Pending review", "pending"],
  NEEDS_INFO: ["Needs information", "needs"],
  APPROVED_FOR_REFERRAL: ["Approved for referral", "approved"],
  DEFERRED: ["Deferred", "deferred"],
  OVERRIDDEN_BY_OFFICER: ["Officer override", "overridden"],
};
const programmes = {DAGA: "Adult Disability Assistance", DAGM: "Minor Disability Assistance",
  PAG: "Public Assistance Grant", TATT: "TATT device subsidy"};
const outcomes = {ELIGIBLE: "Eligible", CONDITIONALLY_ELIGIBLE: "Conditionally eligible", INELIGIBLE: "Ineligible"};
const actions = {CASE_CREATED: "Case created", REQUEST_MORE_INFO: "More information requested",
  APPROVE_FOR_REFERRAL: "Approved for referral", DEFER: "Deferred", OVERRIDE_RULE_OUTCOME: "Rule overridden"};
const roles = {applicant_intake: "Citizen intake", system: "System", caseworker: "Caseworker", ngo_advocate: "NGO advocate"};
const stamp = new Intl.DateTimeFormat("en-TT", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "America/Port_of_Spain",
});

let packets = [];
let active = null;
let navigation = 0;
let mode = null;
let localTabs;
// The reviewer key lives only for the lifetime of this page.
let reviewerKey = "";
let reviewerRole = "";
class SignInRequired extends Error {}

function add(parent, tag, text = "", className = "") {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = text;
  parent.append(el);
  return el;
}

function options(id, values) {
  for (const [value, label] of Object.entries(values)) byId(id).add(new Option(label, value));
}
options("status-filter", Object.fromEntries(Object.entries(statuses).map(([key, [label]]) => [key, label])));
options("programme", programmes);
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
      ? "Could not confirm the decision. Check your connection and reopen the case to check the audit log before retrying."
      : "Could not reach Humanova. Check your connection.");
  }
  if (response.status === 401) throw new SignInRequired("Check your reviewer key and sign in again.");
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
  const [label, kind] = statuses[item.review_status];
  return add(parent, "span", label, "pill " + kind);
}

function cell(row, label, text = "") {
  const item = add(row, "td", text);
  item.setAttribute("role", "cell");
  item.dataset.label = label;
  return item;
}

function showQueue(announce = true) {
  const district = byId("district-filter").value;
  const status = byId("status-filter").value;
  const conflictsOnly = byId("conflict-only").checked;
  const visible = packets.filter(item => (!district || district === item.district)
    && (!status || status === item.review_status) && (!conflictsOnly || item.has_policy_contradiction));
  const rows = byId("queue-rows");
  rows.replaceChildren();
  for (const item of visible) {
    const row = add(rows, "tr");
    row.setAttribute("role", "row");
    const heading = add(row, "th");
    heading.scope = "row";
    heading.setAttribute("role", "rowheader");
    const link = add(heading, "a", item.case_id, "case-link");
    link.href = "#" + item.case_id;
    add(heading, "span", (item.is_synthetic ? "Example · " : "") + item.applicant_label, "case-label");
    cell(row, "District", item.district);
    showPriority(cell(row, "Priority"), item);
    showStatus(cell(row, "Status"), item);
    const alerts = cell(row, "Alerts");
    if (item.has_policy_contradiction) add(alerts, "span", "18+ vs 40+", "flag");
    if (item.ocr_checks.some(check => !check.is_acceptable)) add(alerts, "span", "Document", "flag");
    if (!alerts.childElementCount) alerts.textContent = "None";
  }
  byId("empty").hidden = visible.length > 0;
  byId("empty").textContent = packets.length ? "No cases match. Try clearing the filters."
    : "No cases have been submitted yet. Use Refresh to check again.";
  rows.closest("table").hidden = !visible.length;
  byId("count").textContent = visible.length + " of " + packets.length + " cases";
  byId("queue-title").setAttribute("aria-describedby", visible.length ? "count" : "empty");
  if (announce) say(visible.length ? "Showing " + byId("count").textContent : byId("empty").textContent);
}

function updateQueue(items, announce) {
  packets = items;
  const district = byId("district-filter");
  const selected = district.value;
  district.length = 1;
  const districts = [...new Set(packets.map(item => item.district))].sort();
  for (const name of districts) district.add(new Option(name, name));
  district.value = districts.includes(selected) ? selected : "";
  district.nextElementSibling.textContent = district.value;
  const resolved = packets.filter(item =>
    ["APPROVED_FOR_REFERRAL", "OVERRIDDEN_BY_OFFICER"].includes(item.review_status)).length;
  const count = packets.filter(item => item.has_policy_contradiction).length;
  byId("total").textContent = packets.length;
  byId("high").textContent = packets.filter(item => item.priority_level === "HIGH").length;
  byId("conflicts").textContent = count + (count === 1 ? " form conflict" : " form conflicts");
  byId("pending").textContent = packets.length - resolved;
  byId("resolved").textContent = resolved;
  showQueue(announce);
}

byId("filters").onchange = () => showQueue();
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
  const text = [check.document_type.replaceAll("_", " "),
    check.is_acceptable ? "passed the basic checks" : "needs review"];
  if (check.is_blurry) text.push("blurry photo");
  if (check.resolution_ok === false) text.push("photo too small");
  if (check.name_matches_applicant === false) text.push("name mismatch");
  if (check.missing_elements.length) text.push("missing " + check.missing_elements.join(", "));
  const line = text.join(" · ");
  return line[0].toUpperCase() + line.slice(1);
}

function clearCase() {
  active = null;
  for (const id of ["case-title", "case-caption", "case-badges", "triggers", "checks",
                    "accommodations", "outcomes", "sources", "timeline"]) {
    byId(id).replaceChildren();
  }
}

function showCase(item) {
  clearCase();
  active = item.case_id;
  byId("case-title").textContent = active;
  byId("case-caption").textContent = [
    item.is_synthetic && "Example", item.applicant_label, item.district, item.disability_type?.replaceAll("_", " "),
  ].filter(Boolean).join(" · ");
  byId("conflict").hidden = !item.has_policy_contradiction;
  showPriority(byId("case-badges"), item);
  showStatus(byId("case-badges"), item).id = "case-status";
  list(byId("triggers"), item.review_triggers, "No automated flags. Review the evidence before deciding.");
  list(byId("checks"), item.ocr_checks.map(describeCheck), "No document pre-check submitted.");
  list(byId("accommodations"), item.accommodations_requested, "None requested.");
  for (const result of item.eligibility_report.decisions) {
    const code = result.programme_code;
    const override = item.programme_overrides[code];
    const details = add(byId("outcomes"), "details", "", "match");
    const status = override ? "Officer override · " + outcomes[override] : outcomes[result.status];
    add(details, "summary", programmes[code] + " · " + status);
    if (override) {
      details.open = true;
      add(details, "p", "Officer outcome — " + outcomes[override], "officer-result");
    }
    add(details, "p", "Original rule outcome — " + outcomes[result.status]);
    if (result.monthly_or_one_time_benefit_ttd) {
      const amount = result.monthly_or_one_time_benefit_ttd.toLocaleString("en-US");
      add(details, "p", code === "TATT" ? "Up to TT$" + amount + " once" : "TT$" + amount + " per month");
    }
    list(details, result.reasons);
    if (result.missing_requirements.length) {
      add(details, "p", "Evidence still needed");
      list(details, result.missing_requirements);
    }
  }
  for (const source of item.policy_citations) {
    const details = add(byId("sources"), "details", "", "match");
    add(details, "summary", source.title);
    add(details, "p", source.agency + " · " + source.section);
    add(details, "p", source.content);
    const link = add(details, "a", "Open official source (new tab)");
    link.setAttribute("aria-label", "Open official source (new tab) for " + source.title);
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  for (const event of [...item.audit_log].reverse()) {
    const li = add(byId("timeline"), "li");
    add(li, "strong", actions[event.action]);
    const time = add(li, "time", stamp.format(new Date(event.timestamp_utc)) + " (T&T)");
    time.dateTime = event.timestamp_utc;
    add(li, "p", roles[event.actor_role] + " · " +
      (event.previous_status ? statuses[event.previous_status][0] + " → " : "") + statuses[event.new_status][0]);
    add(li, "p", event.notes);
  }
}

function toggleOverride() {
  const hidden = byId("action").value !== "OVERRIDE_RULE_OUTCOME";
  byId("override").hidden = byId("override").disabled = hidden;
}
byId("action").addEventListener("change", toggleOverride);

function clearDecisionMessages() {
  byId("note").removeAttribute("aria-invalid");
  byId("arrangements").removeAttribute("aria-invalid");
  byId("decision-success").hidden = true;
  byId("decision-error").textContent = byId("decision-success").textContent = "";
}

function resetDecision() {
  byId("decision").reset();
  for (const el of byId("decision").querySelectorAll(".full-value")) el.textContent = "";
  clearDecisionMessages();
  toggleOverride();
}

byId("decision").oninput = clearDecisionMessages;
byId("decision").onsubmit = async event => {
  event.preventDefault();
  const record = byId("record");
  if (!active || record.disabled) return;
  const failure = byId("decision-error");
  clearDecisionMessages();
  const note = byId("note").value.trim();
  function invalid(control, message) {
    failure.textContent = message;
    control.setAttribute("aria-invalid", "true");
    control.focus();
  }
  if (note.length < 5) return invalid(byId("note"), "Give a reason of at least 5 characters.");
  // Mirror the server check so the reader can identify the offending field.
  for (const control of [byId("note"), byId("arrangements")]) {
    if (/@|https?:\/\/|(?:\d[\s().+-]*){6,}/i.test(control.value)) {
      const label = control.id === "note" ? "Officer rationale" : "Visit arrangements";
      return invalid(control, "Remove contact details and personal identifiers from " + label + ".");
    }
  }
  const decision = {actor_role: reviewerRole || byId("role").value, action: byId("action").value,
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
    const {data: packet} = await api("cases/" + active + "/decision", "POST", decision);
    if (current !== navigation) return;
    showCase(packet);
    resetDecision();
    const message = byId("decision-success");
    message.textContent = actions[decision.action] + ". Decision recorded in the audit log for " + active + ".";
    message.hidden = false;
    message.focus();
  } catch (error) {
    if (current !== navigation) return;
    if (error instanceof SignInRequired) return signOut(error.message);
    failure.textContent = error.message;
  } finally {
    byId("decision").inert = false;
    record.disabled = false;
    if (current === navigation) {
      say("");
      if (failure.textContent && document.activeElement === document.body) record.focus();
    }
  }
};

function configurePortal(value) {
  if (value !== "staff" && value !== "local") throw new Error("Could not determine how to access reviews.");
  mode = value;
  byId("clear-session").hidden = mode === "staff";
  byId("role-choice").hidden = byId("role").disabled = mode === "staff";
  byId("queue-intro").textContent = mode === "staff"
    ? "Review submitted summaries for referral. Cases and decisions clear when the server restarts."
    : "This queue shows examples and submissions from this browser session. Review them in person with someone you trust. Clear this session before sharing the device again.";
  if (mode === "local" && "BroadcastChannel" in window) {
    // Other open portal tabs must also remove their copy of the cleared cases.
    localTabs = new BroadcastChannel("humanova-local-review");
    localTabs.onmessage = event => { if (event.data === "cleared") returnToQueue(); };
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
    "Delete this browser session’s submissions and decisions? The examples will reset. This cannot be undone."
  )) return;
  byId("clear-session").disabled = true;
  try {
    await api("cases", "DELETE");
    if (mode !== "local") return;
    localTabs?.postMessage("cleared");
    returnToQueue();
  } catch {
    byId("load-error").textContent = "Could not confirm that the session cleared. Check your connection and try again.";
  } finally {
    byId("clear-session").disabled = false;
  }
};

async function navigate({focus = true, refresh = false} = {}) {
  const current = ++navigation;
  const previous = active;
  const id = /^#(?:SYNTH-CASE-\d{3,}|CASE-[A-F0-9]{8})$/.test(location.hash) ? location.hash.slice(1) : null;
  clearCase();
  resetDecision();
  byId("load-error").textContent = "";
  byId("detail").hidden = true;
  byId("queue").hidden = Boolean(id) || !mode || (mode === "staff" && !reviewerRole);
  // Announce only noticeable waits. Focus describes the destination on navigation.
  say("");
  let slow = false;
  const loading = setTimeout(() => {
    if (current !== navigation) return;
    slow = true;
    say(id ? "Loading review." : "Loading queue.");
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
    const {data, role} = await api(id && !signingIn ? "cases/" + id : "cases");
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
        (prior || byId("queue-title")).focus();
      }
    }
  } catch (error) {
    if (current !== navigation) return;
    say("");
    if (error instanceof SignInRequired || (mode === "staff" && !reviewerRole)) return signOut(error.message);
    byId("queue").hidden = false;
    byId("load-error").textContent = error.message + " Use Refresh to reload the queue.";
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
