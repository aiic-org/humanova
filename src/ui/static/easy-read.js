// SPDX-License-Identifier: Apache-2.0
// Keep the same fields, units and Yes/No meanings when displaying the questions.
export const questions = {
  age: {
    picture: "birthday",
    label: "How old are you now?",
    hint: "Use your age in years. For a child, put the child’s age.",
    placeholder: "Your age",
  },
  is_tt_citizen_or_resident: {
    picture: "id-card",
    label: "Are you a citizen or legal resident of Trinidad and Tobago?",
    hint: "A legal resident has permission to live here. Choose Yes if you are a citizen or a legal resident.",
  },
  years_residing_in_tt: {
    picture: "home",
    label: "How long have you lived in T&T?",
    hint: "Count the years you have lived here in a row. For 2 years and 6 months, put 2.5.",
    placeholder: "Years",
  },
  months_abroad_last_3_years: {
    picture: "travel",
    label: "In the last 3 years, how many months were you away from T&T?",
    hint: "Add up all your trips outside T&T. If you did not go away, put 0.",
    placeholder: "Months",
  },
  medical_absence_exception: {
    picture: "hospital",
    label: "Did you stay away longer than 6 months for medical care?",
    hint: "Choose Yes if you needed the extra time away for treatment.",
  },
  disability_type: {
    picture: "access",
    label: "What kind of disability do you have?",
    hint: "For a child, choose the child’s disability. If you are a caregiver with no disability, choose Other or caregiver.",
  },
  is_permanent_and_severe: {
    picture: "calendar",
    label: "Is the disability permanent and either severe or complete?",
    hint: "Permanent means it will last for life. Severe means it makes daily life very hard. Choose No if you are only applying as a caregiver.",
  },
  has_gmo_or_paediatric_certification: {
    picture: "report",
    label: "Do you have a medical certificate for the disability?",
    hint: "This is a doctor’s report. For adults, it must come from a Government Medical Officer. For children, it can come from a paediatrician (a children’s doctor) or another approved doctor.",
  },
  annual_income_ttd: {
    picture: "money",
    label: "How much income do you get in a year?",
    hint: "Count only your own income for 12 months. Use TT dollars. If you have no income, put 0.",
    placeholder: "TT dollars",
  },
  household_size: {
    picture: "people",
    label: "How many people live in your home?",
    hint: "Count yourself too. If you live alone, put 1.",
    placeholder: "People",
  },
  household_income_inadequate: {
    picture: "food",
    label: "Is there too little money at home for things like food and rent?",
    hint: "Choose Yes if you cannot pay for basic needs. An officer will check how much money everyone at home gets.",
  },
  is_caregiver_for_disabled_child: {
    picture: "care",
    label: "Do you look after a child with a disability?",
    hint: "A child is someone under 18.",
  },
  existing_grants: {
    picture: "checklist",
    label: "Which of these do you get now?",
    hint: "Tick each one you get. If you get none, leave the boxes empty.",
  },
  previous_device: {
    picture: "mobile",
    label: "Has TATT helped you pay for a phone before?",
    hint: "This help is called the TATT mobile device subsidy. Choose No if you paid for the phone yourself or only got help from someone else.",
  },
  years_since_last_tatt_device: {
    picture: "calendar",
    label: "How many years ago did TATT last help you buy a phone?",
    hint: "Count full years. If it was less than a year ago, put 0.",
    placeholder: "Full years",
  },
};

// The review service uses the original option names. Show the same labels
// when a person requests help and when a reviewer reads the case.
export const visitOptions = new Map([
  ["Large print", "Big letters"],
  ["Sign language interpreter", "Sign language interpreter"],
  ["Step-free access", "A way in without steps"],
  ["Wheelchair access", "Wheelchair access"],
  ["Quiet waiting area", "A quiet place to wait"],
  ["Plain-language guidance", "Simple words"],
  ["Screen reader", "Screen reader"],
  ["Reading assistance", "Help with reading"],
]);

export const grants = [
  ["DAGA", "Disability Assistance Grant (adult or child)"],
  ["PAG", "Public Assistance Grant"],
  ["NIB Invalidity Grant", "NIB Invalidity Grant"],
  ["Food Support Card", "Food Support Card"],
  ["Senior Citizens' Pension", "Senior Citizens’ Pension"],
];

export const programmes = {
  DAGA: {title: "Disability grant for adults", picture: "adult"},
  DAGM: {title: "Disability grant for children", picture: "care"},
  PAG: {title: "Public Assistance Grant", picture: "home"},
  TATT: {title: "Help from TATT to buy a phone", picture: "mobile"},
};

export const sourceLabels = {
  "msdfs-adult-disability-assistance": "Read the adult grant rules on the Ministry’s website",
  "msdfs-minor-disability-assistance": "Read the rules for the children’s grant",
  "msdfs-public-assistance": "Read the Public Assistance Grant rules",
  "tatt-assistive-mobile-device": "Read how to apply for phone help from TATT",
};

export function easySummary(decisions) {
  const matches = decisions.filter(d => d.status === "ELIGIBLE").length;
  const pending = decisions.some(d => d.status === "CONDITIONALLY_ELIGIBLE");
  const lines = [];
  if (matches) lines.push(matches === 1 ? "We found one kind of help you may get." : `We found ${matches} kinds of help you may get.`);
  if (pending) lines.push("Some results need more details. See what you need below.");
  if (!matches && !pending) lines.push("We found no match with these answers. You can check your answers or ask a person for help.");
  lines.push("This is a guide. The Local Board decides on grants. TATT decides on phone help.");
  return lines.join(" ");
}

// The report combines reasons for a decision with checks and general information.
// Match whole sentences so changes to limits or exceptions stay visible.
// Each line of a check becomes a separate point on the result card.
const programmeChecks = new Map([
  ["The Local Board checks your evidence and decides your application.",
    "The Local Board checks your papers and decides."],
  ["The Board must verify that a Government Medical Officer has certified that your disability prevents you from earning a living.",
    "The Board checks that a Government Medical Officer wrote the report. It must say the disability stops the person earning a living."],
  ["The profile cannot establish permanent residence, an eligible parent/guardian aged 18+, or whether another similar child benefit exceeds TT$1,500; verify these before award.",
    "The child must live in T&T permanently.\n" +
    "The parent or legal guardian must be at least 18 and a citizen or resident.\n" +
    "The child cannot get this grant if another similar benefit pays more than TT$1,500 a month for them."],
  ["A child can be supported through an eligible adult custodian's application.",
    "An adult who has care of the child can apply for them. The Board checks whether the adult meets the rules."],
  ["Declared caregiver route: the Local Board must verify the qualifying parent/guardian/custodian relationship or inability to earn while caring for the child.",
    "The Board checks if you are the child’s parent, guardian or custodian. A single parent may also qualify if caring for the child stops them earning a living."],
  ["Adult disability route requires GMO confirmation of disability-related inability to earn; the combined medical flag does not establish those details.",
    "A Government Medical Officer must confirm that your disability stops you earning a living. The Board still needs to check what your report says."],
  ["An official household Means Test and Local Board review are required.",
    "The Local Board must review your case and check your household income. This check is called a Means Test."],
  ["Option 1: an MSDFS disability-grant route covers any disability; no separate or duplicate medical report is required.",
    "Option 1 covers any disability if you get a Disability Assistance Grant. You do not need another doctor’s report."],
  ["New DAGA/DAGM eligibility creates a preliminary Option 1 referral; actual grant receipt must be confirmed by TATT before approval.",
    "This check alone cannot prove you get a grant. TATT must check that you get it."],
  ["Option 2: visual/hearing impairment plus a declared qualifying existing grant; TATT must verify the grant and medical evidence.",
    "For Option 2, TATT checks your sight or hearing report and proof of your benefit. It accepts the Public Assistance Grant, the NIB Invalidity Grant, the Food Support Card or the Senior Citizens’ Pension."],
]);

const programmeNotes = new Map([
  ["The fixed minor grant rate is TT$1,500 monthly; submit the application and qualifying medical report to a Local Board Office.",
    "The grant pays TT$1,500 a month. A parent or legal guardian takes the form and the child’s medical report to a Local Board office."],
  ["The one-time subsidy is up to TT$900; the applicant pays any remaining device cost.",
    "If TATT approves, it pays up to TT$900 once towards the phone. You pay the rest."],
  ["Applications may be submitted remotely by email or WhatsApp for TATT verification.",
    "TATT can check your application by email or WhatsApp. You do not need an appointment to apply this way."],
]);

const explanations = new Map([
  // Adult grant
  ["Adult Disability Assistance requires age 18 or older.",
    "This grant is for people aged 18 or older."],
  ["Adult grant citizenship or legal residency is not affirmed.",
    "You must be a citizen of T&T or have legal permission to live here."],
  ["You must have lived in T&T for the 3 years immediately before applying.",
    "You must have lived in T&T for the last 3 years before you apply."],
  ["Absence exceeds 6 months in the last 3 years without the medical-treatment exception.",
    "You were away for more than 6 months in the last 3 years. Extra time away can count differently if you needed medical care."],
  ["Annual income exceeds the adult grant ceiling of TT$12,000.",
    "This grant is for people who get TT$12,000 or less in a year."],
  ["The profile does not affirm the modeled permanent-disability condition.",
    "This check looks for a severe or complete disability that will last for life."],
  ["You must be 18 or older and have lived in T&T for the 3 years immediately before applying.",
    "You must be 18 or older. You must have lived in T&T for the last 3 years before you apply."],
  ["Government Medical Officer certification of permanent disability and inability to earn a livelihood.",
    "An adult needs a report from a Government Medical Officer. It must say the disability will last for life and prevent the person from earning a living."],

  // Child grant
  ["Minor Disability Assistance requires age under 18.",
    "This grant is for children under 18."],
  ["The child's citizenship or legal residency is not affirmed.",
    "The child must be a citizen of T&T or have legal permission to live here."],
  ["The child must have a severe or complete disability that is permanent.",
    "The child’s disability must be severe or complete and last for life."],
  ["Paediatrician or CMO-authorized practitioner certification of the child's qualifying disability.",
    "The child needs a report from a paediatrician, an approved private children’s specialist or a public health doctor approved by the Chief Medical Officer."],

  // Public Assistance
  ["Household income has not been declared inadequate under the means-test condition.",
    "This grant helps when the money coming into your home is too little for basic needs."],
  ["Confirmation of an adult parent, guardian or custodian applying for the child.",
    "The Board needs to check that an adult parent, guardian or custodian is applying for the child."],
  ["Government Medical Officer certification of disability-related inability to earn.",
    "You need a report from a Government Medical Officer. It must say your disability stops you earning a living."],

  // Phone help
  ["TATT requires residence in Trinidad and Tobago.",
    "You must live in Trinidad and Tobago to get this help."],
  ["TATT requires at least 4 years since a previous device subsidy redemption.",
    "You must wait at least 4 years after TATT last helped you buy a phone."],
  ["No modeled TATT route is established: Option 1 needs a disability grant; Option 2 needs visual/hearing impairment and an existing qualifying grant.",
    "For Option 1, you need a Disability Assistance Grant. For Option 2, you need a sight or hearing disability and another benefit that TATT accepts."],
  ["Medical certificate supporting visual or hearing impairment for TATT Option 2.",
    "You need a doctor’s report about your sight or hearing."],

  // Checks a person still needs to make
  ["Medical certification is not recorded: review medical-dependent grant routes. An existing disability-grant recipient needs no duplicate medical report for TATT Option 1.",
    "Your answers say you do not have a medical certificate. An officer will check which grants need one. If you already get a disability grant, TATT does not need another report."],
  ["Verify adult GMO certification, inability to earn a livelihood, and Local Board assessment.",
    "The Local Board must check the government doctor’s report and whether your disability stops you earning a living."],
  ["Verify the minor's permanent residence, parent/guardian age and legal status, programme-specific medical report, and any similar child benefit exceeding TT$1,500.",
    "The Board checks that the child lives here permanently. It checks the parent’s or guardian’s age and legal status, the child’s medical report and whether another similar benefit pays over TT$1,500 a month."],
  ["Public Assistance requires an official household Means Test and qualifying-category review.",
    "For Public Assistance, the Board checks who can apply and does a Means Test to check the household’s income."],
  ["TATT Option 1 cross-qualification is preliminary: confirm actual MSDFS disability-grant receipt before TATT approves the subsidy.",
    "TATT must check that you get the disability grant before it can help pay for a phone."],
]);

export function explain(message) {
  return explanations.get(message) ?? programmeChecks.get(message) ?? programmeNotes.get(message) ?? message;
}

// Use the route selected by the rules even when both options might apply.
export function phoneRoute(item) {
  if (item.reasons.some(reason => reason.startsWith("New DAGA/DAGM"))) return "new-grant";
  if (item.reasons.some(reason => reason.startsWith("Option 1:"))) return "current-grant";
  if (item.reasons.some(reason => reason.startsWith("Option 2:"))) return "sight-hearing";
}

export function easyDecision(item) {
  const noMatch = item.status === "INELIGIBLE";
  const reasons = [], notes = [], why = [];
  for (const message of item.reasons) {
    if (programmeNotes.has(message)) notes.push(explain(message));
    else if (noMatch && !programmeChecks.has(message)) why.push(explain(message));
    else reasons.push(...explain(message).split("\n"));
  }
  const missing = item.missing_requirements.map(explain);
  if (noMatch) {
    return {question: "How does this programme work?", why, reasons, notes, missing: [], otherRequirements: missing};
  }
  const code = item.programme_code;
  let next;
  if (code === "TATT") {
    const route = phoneRoute(item);
    if (route === "new-grant") {
      next = "You may qualify for Option 1. Before TATT can help, it must check that you are getting the Disability Assistance Grant. You do not need another doctor’s report for TATT.";
    } else if (route === "current-grant") {
      next = "Option 1. Show TATT that you get a Disability Assistance Grant. You do not need another doctor’s report.";
    } else if (route === "sight-hearing") {
      next = "Option 2. Show TATT proof of the benefit you get." + (missing.length ? "" : " Show your doctor’s report about your sight or hearing too.");
    } else next = "Ask TATT which papers you need for help with a phone.";
  } else {
    next = {
      DAGA: "Ask the Local Board to check your Government Medical Officer’s report. It must say the disability stops you earning a living.",
      DAGM: "A parent or legal guardian must bring the form and the child’s medical report. The child must live in T&T permanently.",
      PAG: "The Local Board checks your household income and who can apply. The income check is called a Means Test.",
    }[code];
  }
  const question = code === "TATT" ? "What will TATT check?" : "What will the Local Board check?";
  return {question, next, missing, reasons, notes, otherRequirements: []};
}

// The photo check returns fixed descriptions, never text from the photo.
export const documentWords = new Map([
  ["medical practitioner, GMO or paediatrician", "the doctor’s title, such as medical practitioner, Government Medical Officer or paediatrician"],
  ["permanent or disability wording", "words like permanent or disability"],
  ["ID heading or reverse-side details", "the ID heading or details on the back of the card"],
  ["date and country layout on the back of the ID", "the spaces for dates and country on the back of the card"],
  ["holder name", "name of the person who owns the account"],
  ["issued birth certificate", "the birth certificate itself"],
  ["The basic checks passed. An officer still needs to verify the document.",
    "The photo passed this check. An officer still needs to check the document."],
  ["Use a larger ID photo at least 500 by 400 pixels, in either orientation.",
    "Use a bigger photo of the ID. It needs to be at least 500 by 400 pixels or 400 by 500 pixels."],
  ["Show the page with the medical officer’s details. On the two-page children’s report, use page 2.",
    "Show the page with the doctor’s details. If the child’s report has 2 pages, use page 2."],
]);
