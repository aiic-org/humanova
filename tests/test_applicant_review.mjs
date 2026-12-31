// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {
  changedResults, forgetReview, rememberReview, reviewReference, reviewStatusCopy,
} from "../src/ui/static/applicant-review.js";
import {setupReviewPage, updateText} from "../src/ui/static/review-page.js";

const reference = "CASE-A1B2C3D4";
const report = {decisions: [
  {programme_code: "DAGA", status: "ELIGIBLE"},
  {programme_code: "TATT", status: "CONDITIONALLY_ELIGIBLE"},
]};

test("the next step distinguishes in-person handoff, waiting and a recommendation to apply", () => {
  assert.match(reviewStatusCopy("PENDING_REVIEW", "local").next, /Pass this device/);
  assert.match(reviewStatusCopy("PENDING_REVIEW", "staff").next, /same browser/);
  assert.match(reviewStatusCopy("DEFERRED", "staff").title, /on hold/);
  assert.match(reviewStatusCopy("NEEDS_INFO", "staff").next, /without sending/);
  assert.match(reviewStatusCopy("APPROVED_FOR_REFERRAL", "local").next, /still need to apply/);
  assert.match(reviewStatusCopy("OVERRIDDEN_BY_OFFICER", "staff").title, /changed a result/);
  assert.throws(() => reviewStatusCopy("UNKNOWN", "staff"));
});

test("the reviewer preview and applicant view distinguish the original and current result", () => {
  const before = structuredClone(report);
  assert.deepEqual(changedResults(report.decisions, {DAGA: "CONDITIONALLY_ELIGIBLE"}), [{
    programme: "Disability grant for adults", original: "You may get this help", current: "We need more details",
  }]);
  assert.deepEqual(changedResults(report.decisions, {}), []);
  assert.deepEqual(report, before);
});

function stub(t, key, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {value, configurable: true});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, key, original);
    else delete globalThis[key];
  });
}

test("only a submitted reference survives in this tab, independently of the eligibility draft", t => {
  const saved = new Map([["humanova.eligibility.v1", "draft"]]);
  stub(t, "sessionStorage", {
    getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key),
  });
  rememberReview("SYNTH-CASE-001");
  assert.equal(reviewReference("#review-SYNTH-CASE-001"), null);
  rememberReview(reference);
  assert.deepEqual([...saved.values()], ["draft", reference]);
  assert.equal(reviewReference(""), reference);
  assert.equal(reviewReference("#review-CASE-12345678"), "CASE-12345678");
  assert(forgetReview());
  assert.deepEqual([...saved.values()], ["draft"]);
  assert.equal(reviewReference(""), null);
  assert.equal(reviewReference("#review-CASE-A1B2C3D4/decision"), null);
});

test("direct return links still work if tab storage is blocked", t => {
  stub(t, "sessionStorage", undefined);
  rememberReview(reference);
  assert.equal(reviewReference("#review-" + reference), reference);
  assert.equal(reviewReference(""), null);
  assert.equal(forgetReview(), false);
});

// Exercise the real update controller with a small DOM and queued HTTP responses.
function reviewPage(t, replies) {
  const nodes = new Map();
  const element = id => {
    if (!nodes.has(id)) nodes.set(id, {
      textContent: "", hidden: false, parentElement: {}, firstElementChild: {},
      setAttribute(name, value) { this[name] = value; },
      removeAttribute(name) { delete this[name]; },
      replaceChildren() { this.textContent = ""; },
      querySelectorAll: () => [], querySelector() { return this.firstElementChild; },
      focus() { document.activeElement = this; },
    });
    return nodes.get(id);
  };
  stub(t, "document", Object.assign(new EventTarget(), {getElementById: element, querySelectorAll: () => []}));
  stub(t, "window", new EventTarget());
  const calls = [], originals = [];
  stub(t, "fetch", async (url, options) => {
    calls.push(url);
    assert.equal(options.cache, "no-store");
    const reply = replies.shift();
    return reply === 404 ? new Response(null, {status: 404}) : Response.json(reply);
  });
  const page = setupReviewPage({readAloud: true, renderOriginal: data => originals.push(data.report)});
  return {page, element, calls, originals};
}

test("returning from a photo check restores the status, refreshes only the reply and resets the disclosure", async t => {
  const data = {case_id: reference, review_mode: "staff", review_status: "PENDING_REVIEW",
    programme_overrides: {}, applicant_message: null, updated_at_utc: "2026-12-31T08:00:00Z"};
  const latest = {...data, review_status: "NEEDS_INFO", updated_at_utc: "2026-12-31T09:00:00Z",
    applicant_message: "Bring the signed report."};
  const {page, element, calls, originals} = reviewPage(t, [{...data, report}, latest, 404]);
  await page.open(reference);
  assert(element("open-case").hidden);
  const show = element("show-original");
  show.onclick();
  assert(!element("results").hidden);
  assert.equal(show["aria-expanded"], "true");
  await page.open(reference);
  assert(element("results").hidden);
  assert.equal(show["aria-expanded"], "false");
  assert.match(show.textContent, /View/);
  assert.equal(element("review-message").textContent, latest.applicant_message);
  assert(!element("review-photo").hidden);
  assert.match(updateText(), /Bring the signed report/);
  assert(!updateText().includes(reference));
  const url = "/api/cases/" + reference + "/update";
  assert.deepEqual(calls, [url, url + "?summary=true"]);
  assert.deepEqual(originals, [report]);
  await element("refresh-update").onclick();
  assert.equal(element("review-message").textContent, "");
  assert(element("review-content").hidden);
  assert(element("progress").hidden);
  assert.match(element("update-error").textContent, /browser session/);
});
