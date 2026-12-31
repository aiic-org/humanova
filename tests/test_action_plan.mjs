// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {planSteps, showPlan} from "../src/ui/static/action-plan.js";

const profile = {age: 36, disability_type: "visual", existing_grants: []};
const decision = (programme_code, status = "ELIGIBLE", reasons = []) => ({
  programme_code, status, reasons,
  missing_requirements: status === "CONDITIONALLY_ELIGIBLE" ? ["Missing evidence"] : [],
});
const text = step => [step.title, step.intro, ...step.items].join(" ");
const possiblePhone = decision("TATT", "ELIGIBLE", ["Option 1: disability grant", "New DAGA/DAGM eligibility"]);

test("two grants share paperwork and come before a phone referral that needs actual grant receipt", () => {
  const decisions = [possiblePhone, decision("DAGA"), decision("PAG"), decision("DAGM", "INELIGIBLE")];
  const before = structuredClone(decisions);
  const plan = planSteps(decisions, {...profile, medical_absence_exception: true});
  assert.equal(plan.length, 2);
  const grant = text(plan[0]);
  assert.match(grant, /adults.*Public Assistance Grant/);
  assert.match(grant, /medical care/);
  assert.match(grant, /Means Test/);
  assert.match(grant, /Check the report/);
  for (const item of ["Government Medical Officer", "national ID", "bank passbook"]) {
    assert.equal(grant.split(item).length, 2, item);
  }
  assert.match(text(plan[1]), /First, apply.*confirm you receive.*does not need another doctor/);
  assert.deepEqual(decisions, before);
});

test("missing certificates, child applications and caregiver checks use the correct evidence", () => {
  const missing = code => decision(code, "CONDITIONALLY_ELIGIBLE");
  const [adult] = planSteps([missing("DAGA"), missing("PAG")], profile);
  assert.match(text(adult), /Get a report from a Government Medical Officer.*permanent/);
  const [child] = planSteps([missing("DAGM"), missing("PAG")], {...profile, age: 9});
  assert.match(text(child), /paediatrician.*parent or legal guardian.*custodian.*child’s birth certificate.*receipt/);
  assert.doesNotMatch(text(child), /Government Medical Officer|passport/);
  const [carer] = planSteps([decision("PAG")], {...profile, is_caregiver_for_disabled_child: true});
  assert.match(text(carer), /care for the child.*Means Test.*child’s birth certificate/);
  assert.doesNotMatch(text(carer), /Government Medical Officer|doctor/);
  const [assistance] = planSteps([missing("PAG")], profile);
  assert.match(text(assistance), /Government Medical Officer.*earning a living/);
  assert.doesNotMatch(text(assistance), /permanent|passport/);
});

test("current adult and child grant recipients have no reapplication or extra TATT medical task", () => {
  for (const [age, code] of [[32, "DAGA"], [10, "DAGM"]]) {
    const phone = decision("TATT", "ELIGIBLE", ["Option 1: disability grant"]);
    const plan = planSteps([decision(code), phone], {...profile, age, existing_grants: ["DAGA"]});
    assert.equal(plan.length, 1);
    assert.equal(plan[0].phone, phone);
    assert.match(text(plan[0]), /already receive.*does not need another/);
    assert.doesNotMatch(plan[0].items.join(" "), /doctor|medical|Local Board/i);
  }
});

test("the other phone route requires benefit proof and the right medical evidence", () => {
  for (const [type, status, instruction] of [
    ["hearing", "CONDITIONALLY_ELIGIBLE", /Get a doctor’s report confirming your hearing/],
    ["visual", "ELIGIBLE", /Make a copy of a doctor’s report confirming your sight/],
  ]) {
    const phone = decision("TATT", status, ["Option 2: sight or hearing"]);
    const plan = planSteps([decision("PAG"), phone], {...profile, existing_grants: ["PAG"], disability_type: type});
    assert.equal(plan.length, 1);
    assert.match(text(plan[0]), instruction);
    assert.match(text(plan[0]), /proof of your Public Assistance Grant.*photo ID/);
    assert.doesNotMatch(text(plan[0]), /disability grant/i);
  }
});

test("no new matches still give next steps, without documents or links to apply for a blocked programme", () => {
  const blocked = decision("TATT", "INELIGIBLE", ["TATT requires at least 4 years since a previous device subsidy redemption."]);
  blocked.submission_channels = ["WhatsApp (Trinidad): 688-8363"];
  const adult = decision("DAGA", "INELIGIBLE", ["Absence exceeds 6 months in the last 3 years without the medical-treatment exception."]);
  adult.missing_requirements = ["Medical report"];
  const [none] = planSteps([adult, blocked], profile);
  assert.match(text(none), /away for more than 6 months.*4 years.*Edit answers.*Ask for a review/);
  assert.doesNotMatch(text(none), /report|certificate|ID/);
  assert.equal(none.phone, undefined);
  const [existing] = planSteps([decision("DAGA"), blocked], {...profile, existing_grants: ["DAGA"]});
  assert.match(text(existing), /already get.*4 years/);
  assert.equal(existing.phone, undefined);
});

test("plan checkboxes update the count locally and contact links contain no answers", t => {
  const elements = [];
  globalThis.document = {
    createElement(tag) {
      const element = {
        tag, append() {},
        setAttribute(key, value) { this[key] = value; },
        addEventListener(name, callback) { this[name] = callback; },
      };
      elements.push(element);
      return element;
    },
  };
  t.after(() => { delete globalThis.document; });
  const url = "https://tatt.org.tt/universal-service/persons-with-disabilities-initiative/";
  const phone = {...possiblePhone, submission_channels: ["Email: PWDs@tatt.org.tt", "WhatsApp (Tobago): 722-1274", url]};
  const steps = planSteps([decision("DAGA"), phone], profile);
  const print = t.mock.fn();
  showPlan({append() {}}, steps, {TATT: [{url}]}, print);
  const boxes = elements.filter(el => el.type === "checkbox");
  const count = elements.find(el => el.role === "status");
  assert.equal(count.textContent, "0 of " + boxes.length + " tasks done");
  boxes[0].checked = true;
  elements.find(el => el.id === "action-plan").change();
  assert.equal(count.textContent, "1 of " + boxes.length + " tasks done");
  assert.equal(print.mock.callCount(), 0);
  elements.find(el => el.id === "print-plan").onclick();
  assert.equal(print.mock.callCount(), 1);
  assert.deepEqual(elements.filter(el => el.tag === "a").map(el => el.href), [
    "tel:8001673", "mailto:info@social.gov.tt", "https://www.social.gov.tt/contact-us/",
    url, "mailto:PWDs@tatt.org.tt", "https://wa.me/18687221274",
  ]);
});
