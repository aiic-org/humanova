// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {setupAccessibility} from "../src/ui/static/accessibility.js";
import {clearDraft, restoreDraft, saveDraft} from "../src/ui/static/answers.js";

function stubGlobal(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {configurable: true, value});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, name, previous);
    else delete globalThis[name];
  });
}

function storage(t, name) {
  const items = new Map();
  stubGlobal(t, name, {
    setItem: (key, value) => items.set(key, value),
    getItem: key => items.get(key) ?? null,
    removeItem: key => items.delete(key),
  });
  return items;
}

function page(t) {
  const root = {dataset: {}, classList: {toggle(name, active) { this[name] = active; }}};
  const button = size => ({
    dataset: {size}, scrollIntoView() {},
    setAttribute(name, value) { this[name] = value; },
  });
  const sizes = ["100", "150", "200"].map(button);
  const controls = {
    "access-toggle": button(), "access-close": button(), "access-status": {},
    "contrast-toggle": button(), "access-panel": {querySelectorAll: () => sizes},
  };
  stubGlobal(t, "window", new EventTarget());
  stubGlobal(t, "document", {
    documentElement: root, addEventListener() {}, querySelector: () => ({}),
    getElementById: id => controls[id],
  });
  setupAccessibility();
  return {root, sizes, contrast: controls["contrast-toggle"], status: controls["access-status"]};
}

test("both pages restore text size and contrast, including on cached Back navigation", t => {
  const prefs = storage(t, "localStorage");
  const first = page(t);
  first.sizes[2].onclick();
  first.contrast.onclick();
  const portal = page(t);
  assert.equal(portal.root.dataset.size, "200");
  assert.equal(portal.root.classList.contrast, true);
  assert.deepEqual(portal.sizes.map(b => b["aria-pressed"]), ["false", "false", "true"]);
  assert.equal(portal.contrast["aria-pressed"], "true");
  portal.sizes[1].onclick();
  assert.deepEqual(JSON.parse([...prefs.values()][0]), {size: "150", contrast: true});
  prefs.clear();
  window.dispatchEvent(Object.assign(new Event("pageshow"), {persisted: true}));
  assert.equal(portal.root.dataset.size, "100");
  assert.equal(portal.contrast["aria-pressed"], "false");
});

test("old reading preferences are ignored on load and across tabs and omitted on save", t => {
  const prefs = storage(t, "localStorage");
  const key = "humanova.accessibility.v1";
  prefs.set(key, JSON.stringify({size: "150", contrast: true, easy: false}));
  const {root, contrast} = page(t);
  assert.equal(root.dataset.size, "150");
  assert.equal(root.classList.contrast, true);
  prefs.set(key, JSON.stringify({size: "200", contrast: false, easy: true}));
  window.dispatchEvent(Object.assign(new Event("storage"), {key}));
  assert.equal(root.dataset.size, "200");
  assert.equal(root.classList.contrast, false);
  contrast.onclick();
  assert.deepEqual(JSON.parse(prefs.get(key)), {size: "200", contrast: true});
});

function eligibilityForm() {
  return {elements: [
    {name: "age", value: ""}, {name: "annual_income_ttd", value: ""},
    {name: "previous_device", type: "radio", value: "true", checked: false},
    {name: "previous_device", type: "radio", value: "false", checked: false},
    {name: "existing_grants", type: "checkbox", value: "PAG", checked: false},
    {name: "existing_grants", type: "checkbox", value: "Food Support Card", checked: false},
    {name: "disability_type", value: "", options: [{value: "visual"}], dispatchEvent() {}},
  ]};
}

test("a tab's draft preserves unfinished answers, explicit No, zero and multiple benefits", t => {
  const tab = storage(t, "sessionStorage");
  const local = storage(t, "localStorage");
  const form = eligibilityForm();
  form.elements[1].value = "0";
  form.elements[3].checked = form.elements[4].checked = form.elements[5].checked = true;
  form.elements[6].value = "visual";
  assert.equal(saveDraft(form, 4), true);
  const restored = eligibilityForm();
  assert.equal(restoreDraft(restored, 5), 4);
  assert.deepEqual(restored.elements.map(input => input.checked ?? input.value),
    ["", "0", false, true, true, true, "visual"]);
  assert.equal(local.size, 0);
  restored.elements[3].checked = restored.elements[4].checked = false;
  saveDraft(restored, 0);
  const edited = eligibilityForm();
  assert.equal(restoreDraft(edited, 5), 0);
  assert.deepEqual(edited.elements.slice(2, 6).map(input => input.checked), [false, false, false, true]);
  assert.equal(clearDraft(), true);
  assert.equal(tab.size, 0);
});

test("malformed and stale data cannot supply unknown choices or an out-of-range step", t => {
  const tab = storage(t, "sessionStorage");
  const local = storage(t, "localStorage");
  const form = eligibilityForm();
  saveDraft(form, 0);
  const key = [...tab.keys()][0];
  tab.set(key, "{");
  assert.equal(restoreDraft(form, 5), 0);
  tab.set(key, JSON.stringify({step: 5, answers: {age: {}, previous_device: false,
    existing_grants: "PAG", disability_type: "unknown"}}));
  assert.equal(restoreDraft(form, 5), 0);
  assert.deepEqual(form.elements.map(input => input.checked ?? input.value),
    ["", "", false, false, false, false, ""]);
  local.set("humanova.accessibility.v1", JSON.stringify({size: "400", contrast: "true"}));
  const {root} = page(t);
  assert.equal(root.dataset.size, "100");
  assert.equal(root.classList.contrast, false);
});

test("storage failures leave controls usable and a failed save drops the stale draft", t => {
  const tab = storage(t, "sessionStorage");
  const form = eligibilityForm();
  saveDraft(form, 1);
  sessionStorage.setItem = () => { throw new Error("Full"); };
  assert.equal(saveDraft(form, 2), false);
  assert.equal(tab.size, 0);
  stubGlobal(t, "localStorage", undefined);
  const {root, sizes, contrast, status} = page(t);
  sizes[1].onclick();
  contrast.onclick();
  assert.equal(root.dataset.size, "150");
  assert.equal(root.classList.contrast, true);
  assert.match(status.textContent, /current page/);
});
