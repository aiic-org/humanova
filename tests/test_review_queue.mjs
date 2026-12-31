// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {filterCases, nextPending, queueCounts, reviewInstruction, reviewLabels} from "../src/ui/static/review-queue.js";

const pending = {
  case_id: "CASE-7A53FBCE", district: "Arima", review_status: "PENDING_REVIEW",
  priority_level: "HIGH", is_synthetic: false,
};
const example = {...pending, case_id: "SYNTH-CASE-010", is_synthetic: true};
const held = {...pending, case_id: "CASE-A1BCD234", review_status: "DEFERRED"};
const waiting = {...pending, case_id: "CASE-12A53BBC", review_status: "NEEDS_INFO"};
const referred = {...pending, case_id: "CASE-915F3DA1", review_status: "APPROVED_FOR_REFERRAL"};
const changed = {...pending, case_id: "CASE-12ACDBF1", review_status: "OVERRIDDEN_BY_OFFICER"};
const later = {...pending, case_id: "CASE-A136CE11", priority_level: "STANDARD", district: "Princes Town"};
const items = [referred, held, example, pending, waiting, changed, later];

test("status totals and filters distinguish first reviews, follow-up and resolved cases", () => {
  assert.deepEqual(queueCounts(items), {all: 7, PENDING_REVIEW: 3, "follow-up": 2, resolved: 2, high: 6});
  assert.deepEqual(filterCases(items, {}), items);
  assert.deepEqual(filterCases(items, {status: "PENDING_REVIEW"}), [example, pending, later]);
  assert.deepEqual(filterCases(items, {status: "follow-up"}), [held, waiting]);
  assert.deepEqual(filterCases(items, {status: "resolved"}), [referred, changed]);
  for (const item of [referred, held, waiting, changed]) {
    assert.deepEqual(filterCases(items, {status: item.review_status}), [item]);
  }
});

test("case reference search ignores case and surrounding spaces and combines with other filters", () => {
  assert.deepEqual(filterCases(items, {reference: "  a53  "}), [pending, waiting]);
  assert.deepEqual(filterCases(items, {reference: "synth-case-010"}), [example]);
  assert.deepEqual(filterCases(items, {reference: "Arima"}), []);
  assert.deepEqual(filterCases(items, {reference: "case-a1", highOnly: true}), [held]);
  assert.deepEqual(filterCases(items, {district: "Princes Town", highOnly: true}), []);
  assert.deepEqual(filterCases(items, {district: "Arima", status: "follow-up", reference: "A53"}), [waiting]);
});

test("next pending follows queue order and filters without repeating or crossing into examples", () => {
  assert.equal(nextPending(items), example);
  assert.equal(nextPending(items, referred), pending);
  assert.equal(nextPending(items, pending), later);
  assert.equal(nextPending(items, example), undefined);
  assert.equal(nextPending(filterCases(items, {district: "Arima"}), pending), undefined);
  assert.equal(nextPending(filterCases(items, {status: "resolved"})), undefined);
  assert.equal(nextPending(filterCases(items, {status: "follow-up"})), undefined);
  assert.equal(nextPending([]), undefined);
});

test("checks identify failed photos, policy alerts and other review reasons without dropping new checks", () => {
  const labels = reviewLabels({
    failed_documents: ["national_id", "bank_passbook", "national_id"],
    has_policy_contradiction: true,
    rule_triggers: [
      "Public Assistance requires an official household Means Test and qualifying-category review.",
      "New verification step",
    ],
  });
  assert.deepEqual(labels.alerts, ["National ID photo", "Bank passbook photo", "Policy conflict"]);
  assert.deepEqual(labels.rules, ["Household means test", "New verification step"]);
  assert.equal(reviewInstruction("New verification step"), "New verification step");
  assert.match(reviewInstruction("Check the bank passbook with the applicant. The photo pre-check failed."),
    /bank passbook.*did not pass/);
});
