// SPDX-License-Identifier: Apache-2.0
import {easyDecision, explain, grants, phoneRoute, programmes} from "./easy-read.js";
import {add, link, showApplication} from "./programme-details.js";

// The intake has one checkbox for either adult or child disability assistance.
export function alreadyReceiving(code, profile) {
  return profile.existing_grants.includes(code === "DAGM" ? "DAGA" : code);
}

function grantStep(adult, child, assistance, profile) {
  const applyingForChild = profile.age < 18;
  const caregiver = !applyingForChild && profile.is_caregiver_for_disabled_child;
  const items = [];
  if (child) {
    items.push(child.missing_requirements.length
      ? "Get the medical form from the Local Board. Ask a paediatrician or another approved doctor to fill it in."
      : "Check that a paediatrician or another approved doctor filled in the child’s medical report.");
    items.push("Have a parent or legal guardian aged 18 or older complete the child’s application.");
  } else if (adult || (assistance && !applyingForChild && !caregiver)) {
    const report = (adult || assistance).missing_requirements.length
      ? "Get a report from a Government Medical Officer."
      : "Check the report from your Government Medical Officer.";
    items.push(report + (adult
      ? " It must say the disability is permanent and stops you earning a living."
      : " It must say the disability stops you earning a living."));
  }
  if (adult) {
    items.push("Fill in the adult disability grant form.");
    if (profile.medical_absence_exception) {
      items.push("Ask the Board how to show that you were away from T&T for medical care.");
    }
  }
  if (assistance) {
    if (applyingForChild) items.push("Confirm which adult parent, guardian or custodian will apply for Public Assistance for the child.");
    if (caregiver) items.push("Ask how to show that you care for the child and how this affects your work.");
    items.push("Gather details of everyone’s income at home. The Board calls this income check a Means Test.");
  }
  // A single visit can involve more than one grant. List shared papers once.
  if (adult || assistance) {
    items.push(assistance
      ? "Bring the applicant’s national ID and computerised birth certificate. Ask when you can use an affidavit."
      : "Bring your national ID and birth certificate. Ask if you also need an affidavit.");
    items.push(adult ? "Pack your passport, bank passbook and National Insurance details."
      : "Bring a bank passbook or recent bank statement.");
    if (assistance && (applyingForChild || caregiver)) items.push("Bring the child’s birth certificate.");
  }
  if (adult) items.push("Ask the Local Board when to attend your disability assessment.");
  if (child) items.push("Take the application and medical report to the Local Board. Keep the receipt.");
  const titles = [adult, child, assistance].filter(Boolean).map(d => programmes[d.programme_code].title);
  const access = {
    visual: "If you want help reading the forms, ask before your visit.",
    hearing: "If you use sign language, ask if an interpreter is available.",
    physical: "If you need step-free access, ask about the entrance.",
  }[profile.disability_type];
  return {
    title: titles.join(" and "),
    intro: "Apply at your Local Board office. Before you travel, ask which forms and papers you need." + (access ? " " + access : ""),
    checklist: "What to bring and do", items, board: true,
  };
}

function phoneStep(phone, profile) {
  const route = phoneRoute(phone);
  const items = [];
  let intro;
  if (route === "new-grant" || route === "current-grant") {
    intro = route === "new-grant"
      ? "First, apply for the disability grant. TATT needs to confirm you receive it before it can approve phone help."
      : "Use the Disability Assistance Grant you already receive.";
    intro += " TATT does not need another doctor’s report.";
    items.push("Gather proof that you receive the Disability Assistance Grant.");
  } else if (route === "sight-hearing") {
    const type = profile.disability_type === "hearing" ? "hearing" : "sight";
    intro = "TATT will check your benefit and your " + type + " report.";
    items.push((phone.missing_requirements.length ? "Get" : "Make a copy of") + " a doctor’s report confirming your " + type + " disability.");
    const benefits = grants.filter(([value]) => profile.existing_grants.includes(value)).map(([, label]) => label);
    items.push(benefits.length ? "Gather proof of your " + benefits.join(" or ") + "." : "Gather proof of the benefit you receive.");
  } else {
    intro = "Ask TATT which option and documents apply to you.";
  }
  items.push("Fill in TATT’s application form and copy your national photo ID.");
  items.push("If you get a grant by cheque, include a copy of your latest cheque stub.");
  return {title: programmes.TATT.title, intro, checklist: "What to send", items, phone};
}

function otherHelp(decisions, profile, currentOnly) {
  const items = [];
  let intro = "";
  if (currentOnly) {
    intro = "You already get the grant support that matched your answers. Ask your Local Board if anything has changed.";
  } else {
    // Pick a relevant reason without showing the adult age rule to a child.
    const code = profile.age < 18 ? "DAGM" : profile.is_caregiver_for_disabled_child ? "PAG" : "DAGA";
    const grant = decisions.find(item => item.programme_code === code);
    const reason = grant && easyDecision(grant).why[0];
    if (reason) intro = programmes[code].title + " — " + reason;
  }
  const wait = decisions.find(item => item.programme_code === "TATT")?.reasons
    .find(reason => reason.startsWith("TATT requires at least 4 years"));
  if (wait) items.push("Check the date TATT last helped you buy a phone. " + explain(wait));
  items.push("Check the reasons under each result. Choose Edit answers if something is wrong.");
  items.push("Ask the Ministry about other support. You can also choose Ask for a review.");
  return {title: currentOnly ? "Check your current support" : "Explore other help", intro, items, board: true};
}

// Decisions determine what to pursue. The submitted answers distinguish the
// applicant from a caregiver and avoid asking people to reapply for a grant.
export function planSteps(decisions, profile) {
  const matches = decisions.filter(item => item.status === "ELIGIBLE" || item.status === "CONDITIONALLY_ELIGIBLE");
  const applying = code => matches.find(item => item.programme_code === code && !alreadyReceiving(code, profile));
  const adult = applying("DAGA");
  const child = applying("DAGM");
  const assistance = applying("PAG");
  const phone = applying("TATT");
  const steps = [];
  if (adult || child || assistance) steps.push(grantStep(adult, child, assistance, profile));
  if (phone) steps.push(phoneStep(phone, profile));
  if (!steps.length) steps.push(otherHelp(decisions, profile, matches.length > 0));
  return steps;
}

function boardContacts(group) {
  const contacts = add(group, "div", "", "board-contacts");
  add(contacts, "a", "Call the Ministry on 800-1673 (free)").href = "tel:8001673";
  add(contacts, "a", "Email info@social.gov.tt").href = "mailto:info@social.gov.tt";
  link(contacts, "Find your Local Board office", "https://www.social.gov.tt/contact-us/");
}

export function showPlan(parent, steps, citations, print) {
  const plan = add(parent, "div");
  plan.id = "action-plan";
  const toolbar = add(plan, "div", "", "plan-toolbar");
  const progress = add(toolbar, "div");
  const count = add(progress, "strong");
  count.setAttribute("role", "status");
  add(progress, "p", "Save a copy to keep your ticks when you leave.", "hint");
  const button = add(toolbar, "button", "Print or save as PDF", "secondary");
  button.id = "print-plan";
  button.onclick = print;
  const boxes = [];
  for (const step of steps) {
    const group = add(plan, "section", "", "plan-step");
    add(group, "h3", step.title);
    if (step.intro) add(group, "p", step.intro);
    if (step.board) boardContacts(group);
    if (step.checklist) add(group, "h4", step.checklist);
    const list = add(group, "ul");
    list.setAttribute("role", "list");
    for (const text of step.items) {
      const label = add(add(list, "li"), "label");
      const box = add(label, "input");
      box.type = "checkbox";
      box.autocomplete = "off";
      add(label, "span", text);
      boxes.push(box);
    }
    if (step.phone) {
      link(group, "Find TATT’s application form", citations.TATT[0]?.url);
      add(group, "h4", "Contact TATT");
      add(group, "p", "Apply by email or WhatsApp without an appointment. You choose what to send.");
      showApplication(group, step.phone.submission_channels, citations.TATT);
    }
  }
  function updateCount() {
    const done = boxes.filter(box => box.checked).length;
    count.textContent = done + " of " + boxes.length + " tasks done";
  }
  plan.addEventListener("change", updateCount);
  updateCount();
}
