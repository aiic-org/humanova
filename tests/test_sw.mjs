// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {runInNewContext} from "node:vm";

const origin = "https://humanova.test";
const source = await readFile(new URL("../src/ui/static/sw.js", import.meta.url), "utf8");

async function offlineWorker() {
  const handlers = {};
  const shell = new Set();
  const cache = {
    addAll: async urls => urls.forEach(url => shell.add(url)),
    match: async url => shell.has(url) && url,
  };
  runInNewContext(source, {
    URL, Response,
    self: {
      location: {origin},
      addEventListener: (name, callback) => { handlers[name] = callback; },
      skipWaiting: async () => {},
    },
    caches: {open: async () => cache},
    fetch: async () => { throw new Error("Offline"); },
  });
  let installed;
  handlers.install({waitUntil: promise => { installed = promise; }});
  await installed;
  return (path, method = "GET") => {
    let result;
    handlers.fetch({
      request: {url: new URL(path, origin).href, method},
      respondWith: promise => { result = promise; },
    });
    return result;
  };
}

test("both navigation fragments use the same cached page offline", async () => {
  const request = await offlineWorker();
  for (const path of ["/", "/#eligibility", "/#documents"]) {
    assert.equal(await request(path), origin + "/");
  }
  for (const asset of ["index.html", "app.js", "action-plan.js", "applicant-review.js", "review-page.js", "easy-read.js", "programme-details.js", "answers.js", "camera.js", "framing.js", "accessibility.js", "voice.js", "voice-check.js", "manifest.json", "styles.css", "coast.svg", "icon.svg"]) {
    assert.equal(await request("/static/" + asset), origin + "/static/" + asset);
  }
});

test("the worker ignores submissions, API routes, queries and other origins", async () => {
  const request = await offlineWorker();
  for (const path of ["/api/evaluate", "/api/validate-document", "/api/cases",
    "/api/cases/CASE-7A53FBCE/update", "/api/cases/CASE-7A53FBCE/update?summary=true",
    "/api/cases?has_contradiction=true", "/api/cases/SYNTH-CASE-001", "/?test=1#documents",
    "/static/index.html?test=1", "https://example.org/"]) {
    assert.equal(request(path), undefined);
  }
  assert.equal(request("/", "POST"), undefined);
  assert.equal(request("/api/validate-document", "POST"), undefined);
  assert.equal(request("/api/cases", "POST"), undefined);
  assert.equal(request("/api/cases/SYNTH-CASE-001/decision", "POST"), undefined);
});
