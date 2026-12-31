// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {showApplication, showSource} from "../src/ui/static/programme-details.js";

// Capture the text and URLs written to the page without launching a browser.
function page(t) {
  const elements = [];
  globalThis.document = {
    createElement(tag) {
      const el = {tag, append() {}, setAttribute(name, value) { this[name] = value; }};
      elements.push(el);
      return el;
    },
  };
  t.after(() => { delete globalThis.document; });
  return {
    append() {},
    elements,
    links: () => elements.filter(el => el.tag === "a").map(el => el.href),
    points: () => elements.filter(el => el.tag === "li").map(el => el.textContent),
  };
}

test("all four policy summaries keep every sentence, the agency and every source link", async t => {
  const records = JSON.parse(await readFile(new URL("../data/policy_corpus.json", import.meta.url)));
  const sources = records.filter(row => row.id.startsWith("msdfs-") || row.id.startsWith("tatt-"));
  assert.equal(sources.length, 4);
  const root = page(t);
  for (const source of sources) {
    root.elements.length = 0;
    showSource(root, source);
    assert.equal(root.points().join(" "), source.content);
    assert.deepEqual(root.links(), [source.url, ...source.supporting_urls]);
    for (const field of ["agency", "section", "checked_at"]) {
      assert.ok(root.elements.some(el => el.textContent.includes(source[field])), field);
    }
    assert.ok(root.elements.every(el => !el.innerHTML));
  }
});

test("applicants can use each island’s contacts, with no prefilled message or private data", t => {
  const root = page(t);
  const url = "https://tatt.org.tt/universal-service/persons-with-disabilities-initiative/";
  showApplication(root, [
    "Email: PWDs@tatt.org.tt",
    "WhatsApp (Trinidad): 688-8363 / 688-8136",
    "WhatsApp (Tobago): 722-1274 / 722-1502",
    url,
  ], [{url}]);
  assert.deepEqual(root.links(), [
    "mailto:PWDs@tatt.org.tt",
    "https://wa.me/18686888363", "https://wa.me/18686888136",
    "https://wa.me/18687221274", "https://wa.me/18687221502",
  ]);
  const names = root.elements.filter(el => el.tag === "a").slice(1).map(el => el["aria-label"]);
  assert.match(names[0], /Trinidad.*688-8363/);
  assert.match(names[3], /Tobago.*722-1502/);
});

test("unrecognised application instructions stay visible as text", t => {
  const root = page(t);
  const instruction = "Ask the officer for the new application form.";
  showApplication(root, ["MSDFS Local Board Office", instruction, "Email: invalid?subject=test"], []);
  assert.deepEqual(root.links(), []);
  assert.ok(root.elements.some(el => el.textContent.includes("Local Board office")));
  assert.ok(root.elements.some(el => el.textContent === instruction));
});
