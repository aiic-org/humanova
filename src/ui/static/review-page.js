// SPDX-License-Identifier: Apache-2.0
import {changedResults, reviewStatusCopy, rememberReview} from "./applicant-review.js";
import {add} from "./programme-details.js";

const byId = id => document.getElementById(id);
const date = new Intl.DateTimeFormat("en-TT", {
  dateStyle: "medium", timeStyle: "short", timeZone: "America/Port_of_Spain",
});

function showUpdate(data, report) {
  const {case_id, review_status, review_mode, applicant_message, updated_at_utc, programme_overrides} = data;
  const local = review_mode === "local";
  const pending = review_status === "PENDING_REVIEW";
  const {title, next} = reviewStatusCopy(review_status, review_mode);
  const stage = pending || review_status === "DEFERRED" ? 1 : 2;
  byId("progress").hidden = false;
  byId("progress").firstElementChild.textContent = local ? "Summary ready" : "Results shared";
  document.querySelectorAll(".review-progress li").forEach((step, index) => {
    step.classList.toggle("complete", index < stage);
    if (index === stage) step.setAttribute("aria-current", "step");
    else step.removeAttribute("aria-current");
  });
  byId("update-title").textContent = title;
  byId("review-next").textContent = next;
  byId("review-message").textContent = applicant_message || "";
  byId("review-message").parentElement.hidden = !applicant_message;
  const changes = byId("changed-results");
  changes.replaceChildren();
  for (const {programme, original, current} of changedResults(report.decisions, programme_overrides)) {
    const card = add(changes, "section", "", "match");
    add(card, "h3", programme);
    add(card, "p", "Reviewer’s result — " + current, "latest-result");
    add(card, "p", "Original result — " + original);
  }
  const link = byId("open-case");
  link.hidden = !local;
  if (local) {
    link.href = "/caseworker#" + case_id;
    link.className = pending ? "primary" : "secondary";
    link.querySelector("span").textContent = pending ? "Open for reviewer" : "Reopen with my reviewer";
  } else link.removeAttribute("href");
  byId("review-photo").hidden = review_status !== "NEEDS_INFO";
  byId("show-original").className = review_status === "APPROVED_FOR_REFERRAL" ? "primary" : "secondary";
  byId("update-time").textContent = "Updated " + date.format(new Date(updated_at_utc)) + " (T&T)";
  byId("review-access").textContent = local
    ? "Only this browser session can open your summary for an in-person review. No one has been contacted."
    : "Keep this tab for updates. You cannot open your reply on another device with the reference alone.";
  byId("clear-review").hidden = false;
  byId("clear-review").textContent = local ? "Clear this session" : "Clear my access";
  byId("review-content").hidden = false;
}

export function updateText() {
  const parts = ["update-title", "review-message", "review-next"].map(id => byId(id).textContent);
  for (const line of byId("changed-results").querySelectorAll("h3, p")) parts.push(line.textContent);
  if (!byId("open-case").hidden) parts.push(byId("open-case").textContent);
  return parts.filter(Boolean).join("\n\n");
}

// The first load restores the submitted report. Subsequent checks need only
// the current decision and can never resubmit the applicant's answers.
export function setupReviewPage({renderOriginal, leave, readAloud}) {
  let reference, report, mode, updated, request, unavailable;
  const feedback = byId("update-feedback");
  const error = byId("update-error");
  const refresh = byId("refresh-update");
  const original = byId("show-original");
  const endpoint = () => "/api/cases/" + reference + "/update";
  const channel = "BroadcastChannel" in window ? new BroadcastChannel("humanova-local-review") : null;
  if (channel) channel.onmessage = event => {
    if (reference && ((event.data === "cleared" && mode === "local") || event.data?.revoked === reference)) leave();
  };

  function toggleOriginal(open) {
    byId("results").hidden = !open;
    original.setAttribute("aria-expanded", String(open));
    original.textContent = open ? "Hide my original results" : "View my original results";
  }
  original.onclick = () => {
    const open = byId("results").hidden;
    toggleOriginal(open);
    if (open) byId("result-title").focus();
  };
  byId("return-update").onclick = () => {
    toggleOriginal(false);
    byId("update-title").focus();
  };

  function reset() {
    request?.abort();
    request = reference = mode = report = updated = null;
    unavailable = false;
    refresh.disabled = byId("finish-review").disabled = false;
    byId("progress").hidden = byId("review-content").hidden = byId("read-update").hidden = byId("clear-review").hidden = true;
    byId("open-case").removeAttribute("href");
    for (const id of ["update-error", "update-feedback", "review-message", "review-next", "changed-results",
                      "review-access", "reference", "update-time", "update-title"]) byId(id).replaceChildren();
    toggleOriginal(false);
  }

  async function check(manual = false) {
    if (!reference || request) return;
    const controller = request = new AbortController();
    refresh.disabled = true;
    error.textContent = "";
    feedback.textContent = manual ? "Checking for updates…" : "";
    try {
      const response = await fetch(endpoint() + (report ? "?summary=true" : ""), {
        cache: "no-store", redirect: "error", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 404) {
        const id = reference;
        reset();
        reference = id;
        unavailable = true;
        byId("reference").textContent = id;
        byId("decisions").replaceChildren();
        byId("update-title").textContent = "This review isn’t available";
        error.textContent = "Open the review in the browser session you used to send it. If that session ended or the server restarted, the update is no longer available.";
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (controller.signal.aborted || data.case_id !== reference) return;
      const changed = updated !== data.updated_at_utc;
      if (!report) {
        renderOriginal(data);
        report = data.report;
        toggleOriginal(false);
      }
      unavailable = false;
      mode = data.review_mode;
      rememberReview(reference);
      byId("reference").textContent = reference;
      if (changed) {
        showUpdate(data, report);
        byId("read-update").hidden = !readAloud;
        feedback.textContent = updated ? "Review updated. " + byId("update-title").textContent : "";
        updated = data.updated_at_utc;
      } else if (manual) feedback.textContent = "You’re up to date.";
    } catch {
      if (controller.signal.aborted) return;
      if (!report) byId("update-title").textContent = "We couldn’t load your review";
      error.textContent = "Check your connection, then choose Check for updates. You don’t need to send your results again.";
    } finally {
      if (!controller.signal.aborted) {
        request = null;
        refresh.disabled = false;
        if (manual && document.activeElement === document.body) refresh.focus();
      }
    }
  }

  refresh.onclick = () => check(true);
  byId("finish-review").onclick = () => {
    if (window.confirm("Start a new check and clear this tab’s answers? This keeps the submitted case. Save this page’s address first if you want to return to your review.")) leave();
  };
  byId("clear-review").onclick = async () => {
    const local = mode === "local";
    if (!window.confirm(local
      ? "Clear this tab’s answers and delete all cases and decisions from this browser session? This resets the examples and cannot be undone."
      : "Clear your answers and stop this browser from opening this review? Your case stays with the review team. You cannot undo this.")) return;
    request?.abort();
    const controller = request = new AbortController();
    const clear = byId("clear-review");
    refresh.disabled = clear.disabled = byId("finish-review").disabled = true;
    try {
      const response = await fetch(local ? "/api/cases" : endpoint(), {
        method: "DELETE", cache: "no-store", redirect: "error", signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status !== 204 && (local || response.status !== 404)) throw new Error();
      channel?.postMessage(local ? "cleared" : {revoked: reference});
      leave();
    } catch {
      if (!controller.signal.aborted) error.textContent = "We couldn’t confirm that access was cleared. Check your connection and try again before sharing this device.";
    } finally {
      clear.disabled = false;
      if (!controller.signal.aborted) {
        refresh.disabled = byId("finish-review").disabled = false;
        request = null;
      }
    }
  };

  function checkVisible() {
    if (!unavailable && !document.hidden && !byId("eligibility").hidden) check();
  }
  document.addEventListener("visibilitychange", checkVisible);
  window.addEventListener("online", checkVisible);
  return {
    open(id) {
      toggleOriginal(false);
      if (reference !== id) {
        reset();
        reference = id;
        byId("reference").textContent = id;
        byId("update-title").textContent = "Checking your review…";
      }
      return check();
    },
    reset,
  };
}
