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
