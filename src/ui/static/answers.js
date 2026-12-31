// SPDX-License-Identifier: Apache-2.0
// A text field with a numeric keyboard lets screen readers distinguish an
// unanswered question from a declared zero. Validate before converting it.
export const numericFields = {
  age: {},
  years_residing_in_tt: {decimal: true},
  months_abroad_last_3_years: {decimal: true, max: 36},
  annual_income_ttd: {decimal: true},
  household_size: {min: 1},
  years_since_last_tatt_device: {},
};

export function isNumericField(name) {
  return Object.prototype.hasOwnProperty.call(numericFields, name);
}

export function numericAnswer(name, text) {
  const {decimal, min = 0, max} = numericFields[name];
  const raw = text.trim();
  if (!raw) return {error: "Enter a number to continue."};
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return {error: "Enter a number."};
  const value = Number(raw);
  if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) return {error: "Enter a smaller number."};
  if (value < min) return {error: "Enter " + min + " or more."};
  if (max !== undefined && value > max) return {error: "Enter " + max + " or less."};
  if (!decimal && !Number.isInteger(value)) return {error: "Enter a whole number."};
  return {value};
}

// Only the five eligibility steps belong in this tab's draft. Keep raw text
// and explicit choices so an unfinished answer never becomes zero or No.
const draftKey = "humanova.eligibility.v1";

export function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey);
    return true;
  } catch {
    return false;
  }
}

export function saveDraft(form, step) {
  const answers = {existing_grants: []};
  for (const input of form.elements) {
    const {name, value} = input;
    if (name === "existing_grants" && input.checked) answers.existing_grants.push(value);
    else if (name === "disability_type" || isNumericField(name)
      || (input.type === "radio" && input.checked)) answers[name] = value;
  }
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({step, answers}));
    return true;
  } catch {
    // A full store must not bring back an older set of answers.
    clearDraft();
    return false;
  }
}

export function restoreDraft(form, stepCount) {
  let draft;
  try {
    draft = JSON.parse(sessionStorage.getItem(draftKey));
  } catch {
    return 0;
  }
  const answers = draft?.answers;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return 0;
  for (const input of form.elements) {
    const value = answers[input.name];
    if (input.type === "radio") input.checked = input.value === value;
    else if (input.name === "existing_grants") input.checked = Array.isArray(value) && value.includes(input.value);
    else if (input.name === "disability_type" && value && Array.from(input.options).some(o => o.value === value)) {
      input.value = value;
      input.dispatchEvent(new Event("change"));
    } else if (isNumericField(input.name) && typeof value === "string") input.value = value;
  }
  return Number.isInteger(draft.step) && draft.step >= 0 && draft.step < stepCount ? draft.step : 0;
}
