// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {numericFields} from "../src/ui/static/answers.js";
import {
  documentWords, easyDecision, easySummary, explain, programmes, questions, sourceLabels, visitOptions,
} from "../src/ui/static/easy-read.js";

test("both pages start in plain language with only size and contrast settings", async () => {
  for (const file of ["index.html", "caseworker.html"]) {
    const html = await readFile(new URL("../src/ui/static/" + file, import.meta.url), "utf8");
    assert.doesNotMatch(html, /id="easy-toggle"|data-easy/);
    assert.match(html, /id="contrast-toggle"/);
    assert.match(html, /data-size="200"/);
    assert.match(html, />Find help<\/a>/);
    assert.match(html, />Check a document<\/a>/);
    if (file === "index.html") {
      assert.match(html, />Find help<\/h1>/);
      assert.match(html, />Send my results for a person to check<\/button>/);
      assert.match(html, /data-page="Show the page the doctor filled in/);
      assert.match(html, /aria-describedby="page-hint file-hint photo-limits /);
      const limits = html.match(/<ul id="photo-limits">([\s\S]+?)<\/ul>/)[1];
      assert.equal(limits.match(/class="hint"/g).length, 4);
      assert.match(limits, /JPG[\s\S]*16 megapixels[\s\S]*10 MiB[\s\S]*500 pixels[\s\S]*400 pixels/);
      assert.match(html, /both options automatically/);
      assert.match(html, /caregivers who look after a child/);
    } else {
      assert.match(html, />Case list<\/h2>/);
      assert.match(html, />Help requested for the visit<\/h3>/);
    }
  }
  assert.equal(visitOptions.get("Step-free access"), "A way in without steps");
  assert.equal(visitOptions.get("Reading assistance"), "Help with reading");
});

test("all 15 questions and four results have local pictures and plain wording", async () => {
  const html = await readFile(new URL("../src/ui/static/index.html", import.meta.url), "utf8");
  const people = JSON.parse(await readFile(new URL("../data/synthetic_personas.json", import.meta.url)));
  const fields = [...Object.keys(people[0].profile), "previous_device"];
  assert.deepEqual(Object.keys(questions).sort(), fields.sort());
  assert.deepEqual(Object.keys(programmes).sort(), ["DAGA", "DAGM", "PAG", "TATT"]);
  for (const {picture} of [...Object.values(questions), ...Object.values(programmes)]) {
    assert.ok(html.includes(`<symbol id="easy-${picture}"`), picture);
  }
  for (const [field, {label, hint, placeholder}] of Object.entries(questions)) {
    assert.ok(label && hint, field);
    if (Object.hasOwn(numericFields, field)) assert.ok(placeholder, field);
  }
  assert.match(questions.years_residing_in_tt.hint, /2\.5/);
  assert.match(questions.months_abroad_last_3_years.label, /3 years/);
  assert.match(questions.medical_absence_exception.label, /6 months/);
  assert.match(questions.is_tt_citizen_or_resident.label, /legal resident/);
  assert.match(questions.is_permanent_and_severe.label, /permanent.*severe or complete/);
  assert.match(questions.has_gmo_or_paediatric_certification.hint, /Government Medical Officer.*paediatrician/);
  assert.match(questions.annual_income_ttd.hint, /12 months.*TT dollars.*0/);
  assert.match(questions.household_income_inadequate.hint, /Yes if you cannot pay/);
  assert.match(questions.years_since_last_tatt_device.hint, /full years.*0/);
});

test("the summary distinguishes pending evidence from no match and names the decision makers", () => {
  const pending = {status: "CONDITIONALLY_ELIGIBLE"};
  const missed = {status: "INELIGIBLE"};
  const possible = {status: "ELIGIBLE"};
  assert.match(easySummary([missed]), /no match/i);
  assert.doesNotMatch(easySummary([missed, pending]), /no match/i);
  assert.match(easySummary([missed, pending, possible]), /one kind.*more details.*Local Board.*TATT/);
  assert.match(easySummary([possible, possible]), /2 kinds/);
});

test("phone help distinguishes a possible grant, a current grant and the sight or hearing route", () => {
  const item = {programme_code: "TATT", status: "ELIGIBLE", reasons: ["Option 1: an MSDFS disability-grant route covers any disability; no separate or duplicate medical report is required."],
    missing_requirements: []};
  assert.match(easyDecision(item).next, /Show TATT.*do not need another doctor/);
  item.reasons.push("New DAGA/DAGM eligibility creates a preliminary Option 1 referral; actual grant receipt must be confirmed by TATT before approval.");
  const referral = easyDecision(item);
  assert.match(referral.next, /must check.*getting the Disability Assistance Grant/);
  assert.match(referral.next, /Option 1/);
  assert.doesNotMatch(JSON.stringify(referral), /MSDFS|DAGA|preliminary|referral/);
  assert.match(explain("TATT Option 1 cross-qualification is preliminary: confirm actual MSDFS disability-grant receipt before TATT approves the subsidy."), /TATT must check.*get the disability grant/);
  item.reasons = ["Option 2: visual/hearing impairment plus a declared qualifying existing grant; TATT must verify the grant and medical evidence."];
  item.status = "CONDITIONALLY_ELIGIBLE";
  item.missing_requirements = ["Medical certificate supporting visual or hearing impairment for TATT Option 2."];
  const copy = easyDecision(item);
  assert.equal(copy.question, "What will TATT check?");
  assert.match(copy.next, /proof of the benefit/);
  assert.match(copy.next, /Option 2/);
  assert.match(copy.missing[0], /doctor’s report.*sight or hearing/);
  assert.match(copy.reasons[0], /Food Support Card/);
  assert.ok(item.missing_requirements[0].includes("Option 2"));
});

test("a child sees every reason for no match, with adult paperwork kept out of next steps", () => {
  const item = {programme_code: "DAGA", status: "INELIGIBLE",
    reasons: ["Adult Disability Assistance requires age 18 or older.",
      "You must have lived in T&T for the 3 years immediately before applying.",
      "The Local Board checks your evidence and decides your application."],
    missing_requirements: ["Government Medical Officer certification of permanent disability and inability to earn a livelihood."]};
  const before = structuredClone(item);
  const copy = easyDecision(item);
  assert.equal(copy.question, "How does this programme work?");
  assert.deepEqual(copy.why, item.reasons.slice(0, 2).map(explain));
  assert.match(copy.why[0], /18 or older/);
  assert.match(copy.why[1], /3 years/);
  assert.deepEqual(copy.reasons, [explain(item.reasons[2])]);
  assert.deepEqual(copy.missing, []);
  assert.match(copy.otherRequirements.join(" "), /Government Medical Officer/);
  assert.deepEqual(item, before);
});

test("payment and application information stays separate from checks and reasons for no match", () => {
  const reason = "Minor Disability Assistance requires age under 18.";
  const note = "The fixed minor grant rate is TT$1,500 monthly; submit the application and qualifying medical report to a Local Board Office.";
  const check = "The profile cannot establish permanent residence, an eligible parent/guardian aged 18+, or whether another similar child benefit exceeds TT$1,500; verify these before award.";
  const item = {programme_code: "DAGM", status: "ELIGIBLE", reasons: [note, check], missing_requirements: []};
  const match = easyDecision(item);
  assert.equal(match.question, "What will the Local Board check?");
  assert.equal(match.reasons.length, 3);
  assert.equal(match.reasons.join("\n"), explain(check));
  assert.deepEqual(match.notes, [explain(note)]);
  const noMatch = easyDecision({...item, status: "INELIGIBLE", reasons: [reason, "A new rule", note, check]});
  assert.deepEqual(noMatch.why, [explain(reason), "A new rule"]);
  assert.deepEqual(noMatch.reasons, match.reasons);
  assert.deepEqual(noMatch.notes, match.notes);
});

test("the adult grant uses the current age and residence rules in Easy Read", () => {
  const rule = explain("You must be 18 or older and have lived in T&T for the 3 years immediately before applying.");
  assert.match(rule, /18 or older.*T&T.*3 years before you apply/);
  assert.match(explain("You must have lived in T&T for the 3 years immediately before applying."), /3 years before you apply/);
  assert.match(sourceLabels["msdfs-adult-disability-assistance"], /website/);
});

test("document labels keep the titles of medical professionals", () => {
  assert.doesNotMatch(documentWords.get("medical practitioner, GMO or paediatrician"), /GMO/);
  assert.match(documentWords.get("medical practitioner, GMO or paediatrician"), /Government Medical Officer.*paediatrician/);
});

test("new rules and additions to known rules remain visible", () => {
  for (const message of ["A future rule", "Adult Disability Assistance requires age 18 or older. New exception."]) {
    assert.equal(explain(message), message);
  }
});
