// SPDX-License-Identifier: Apache-2.0
import {programmes} from "./easy-read.js";

export const outcome = {
  ELIGIBLE: ["You may get this help", ""],
  CONDITIONALLY_ELIGIBLE: ["We need more details", "conditional"],
  INELIGIBLE: ["No match for now", "unmatched"],
};

export function changedResults(decisions, overrides) {
  return decisions.filter(item => Object.hasOwn(overrides, item.programme_code)).map(item => ({
    programme: programmes[item.programme_code].title,
    original: outcome[item.status][0],
    current: outcome[overrides[item.programme_code]][0],
  }));
}

// These are also the words shown in the reviewer's preview.
export function reviewStatusCopy(status, mode) {
  const local = mode === "local";
  switch (status) {
    case "PENDING_REVIEW":
      return local ? {
        title: "Ready for someone to check",
        next: "Pass this device to a caseworker or someone you trust. Ask them to open the review and return the device to you when they finish.",
      } : {
        title: "Sent to the review team",
        next: "Your reviewer will check your results. Come back to this page in the same browser to see their reply. You don’t need to send anything again.",
      };
    case "NEEDS_INFO":
      return {
        title: "Your reviewer needs more information",
        next: "Show your reviewer the details they asked for. If you’re unsure what to bring, ask them first. You can check a photo here without sending it to your reviewer.",
      };
    case "DEFERRED":
      return {
        title: "Your review is on hold",
        next: local ? "Ask your reviewer when to check again. They can reopen this review on this device."
          : "Your reviewer needs more time. Check this page again later for an update.",
      };
    case "APPROVED_FOR_REFERRAL":
      return {
        title: "Your reviewer recommends applying",
        next: "Open your results below to see how to apply. You still need to apply to the Local Board or TATT. They make the final decision.",
      };
    case "OVERRIDDEN_BY_OFFICER":
      return {
        title: "Your reviewer changed a result",
        next: "Look at the change below. Ask your reviewer what it means for your application. The Local Board or TATT makes the final decision.",
      };
  }
  throw new Error("We couldn’t read this review. Check for updates again.");
}

// A reference lets this tab find the page again. Access requires the browser's
// HttpOnly cookie. Never store a message, report, review key or cookie here.
const receiptKey = "humanova.review.v1";
const validReference = /^CASE-[A-F0-9]{8}$/;

export function reviewReference(hash) {
  const reference = hash.match(/^#review-(CASE-[A-F0-9]{8})$/)?.[1];
  if (reference) return reference;
  try {
    const saved = sessionStorage.getItem(receiptKey);
    if (validReference.test(saved)) return saved;
  } catch { /* The direct link still works without tab storage. */ }
  return null;
}

export function rememberReview(reference) {
  if (!validReference.test(reference)) return;
  try {
    sessionStorage.setItem(receiptKey, reference);
  } catch { /* The page address still includes the reference. */ }
}

export function forgetReview() {
  try {
    sessionStorage.removeItem(receiptKey);
    return true;
  } catch {
    return false;
  }
}
