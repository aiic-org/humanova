// SPDX-License-Identifier: Apache-2.0
// A case waiting for information has already had a first review.
export const statuses = {
  PENDING_REVIEW: {label: "Pending review", kind: "pending", group: "PENDING_REVIEW"},
  NEEDS_INFO: {label: "Needs information", kind: "needs", group: "follow-up"},
  DEFERRED: {label: "On hold", kind: "deferred", group: "follow-up"},
  APPROVED_FOR_REFERRAL: {label: "Approved for referral", kind: "approved", group: "resolved"},
  OVERRIDDEN_BY_OFFICER: {label: "Officer changed a result", kind: "overridden", group: "resolved"},
};

export function queueCounts(items) {
  const counts = {all: items.length, PENDING_REVIEW: 0, "follow-up": 0, resolved: 0, high: 0};
  for (const item of items) {
    counts[statuses[item.review_status].group]++;
    if (item.priority_level === "HIGH") counts.high++;
  }
  return counts;
}

// Preserve server priority and recency order, including when continuing a review.
export function filterCases(items, {reference = "", district, status, highOnly}) {
  const query = reference.trim().toUpperCase();
  return items.filter(item =>
    (!query || item.case_id.includes(query)) &&
    (!district || item.district === district) &&
    (!status || item.review_status === status || statuses[item.review_status].group === status) &&
    (!highOnly || item.priority_level === "HIGH"));
}

export function nextPending(visible, current) {
  // Do not lead someone reviewing their own submission into a fictional case.
  return visible.find(item => item.review_status === "PENDING_REVIEW" &&
    (!current || (item.is_synthetic === current.is_synthetic && item.case_id !== current.case_id)));
}

// Pair the short queue labels with the checks for the person reviewing the case.
// Preserve unfamiliar messages in full if a rule changes.
const checks = new Map([
  ["Medical certification is not recorded: review medical-dependent grant routes. An existing disability-grant recipient needs no duplicate medical report for TATT Option 1.", {
    label: "Missing medical certificate",
    instruction: "No medical certificate was recorded. Check which grants require one. An existing disability grant recipient needs no second report for TATT Option 1.",
  }],
  ["Verify adult GMO certification, inability to earn a livelihood, and Local Board assessment.", {
    label: "Adult grant evidence",
    instruction: "Check the Local Board assessment and whether a Government Medical Officer confirmed that the disability prevents the applicant from earning a living.",
  }],
  ["Verify the minor's permanent residence, parent/guardian age and legal status, programme-specific medical report, and any similar child benefit exceeding TT$1,500.", {
    label: "Child and guardian evidence",
    instruction: "Check the child’s permanent residence and medical report, the parent’s or guardian’s age and legal status, and whether a similar benefit for the child exceeds TT$1,500 a month.",
  }],
  ["Public Assistance requires an official household Means Test and qualifying-category review.", {
    label: "Household means test",
    instruction: "For Public Assistance, check the qualifying category and the household’s official Means Test.",
  }],
  ["TATT Option 1 cross-qualification is preliminary: confirm actual MSDFS disability-grant receipt before TATT approves the subsidy.", {
    label: "Grant receipt for TATT",
    instruction: "TATT must confirm the applicant receives the disability grant before approving the phone subsidy.",
  }],
]);

export function reviewInstruction(message) {
  return checks.get(message)?.instruction ?? message.replace("The photo pre-check failed.", "The photo did not pass the check.");
}

export function documentName(type) {
  if (type === "national_id") return "National ID";
  const name = type.replaceAll("_", " ");
  return name[0].toUpperCase() + name.slice(1);
}

export function reviewLabels(item) {
  const alerts = [...new Set(item.failed_documents)].map(type => documentName(type) + " photo");
  if (item.has_policy_contradiction) alerts.push("Policy conflict");
  const rules = item.rule_triggers.map(message => checks.get(message)?.label ?? message);
  return {alerts, rules};
}
