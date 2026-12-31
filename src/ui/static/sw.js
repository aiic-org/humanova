// SPDX-License-Identifier: Apache-2.0
// Only public, unparameterized shell URLs are eligible for offline storage.
const PREFIX = "humanova-shell-";
const VERSION = PREFIX + "v28";
const SHELL = new Set([
  "/",
  "/static/index.html",
  "/static/styles.css",
  "/static/app.js",
  "/static/action-plan.js",
  "/static/applicant-review.js",
  "/static/review-page.js",
  "/static/easy-read.js",
  "/static/programme-details.js",
  "/static/answers.js",
  "/static/camera.js",
  "/static/framing.js",
  "/static/accessibility.js",
  "/static/manifest.json",
  "/static/icon.svg",
  "/static/coast.svg",
  "/static/voice.js",
  "/static/voice-check.js",
].map(path => new URL(path, self.location.origin).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll([...SHELL]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith(PREFIX) && key !== VERSION)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function loadShell(request, cacheKey) {
  const cache = await caches.open(VERSION);
  const response = await fetch(request).catch(() => null);
  if (response?.status === 200 && !response.redirected) {
    // A full cache must not prevent a successful online page load.
    await cache.put(cacheKey, response.clone()).catch(() => {});
    return response;
  }
  return (await cache.match(cacheKey)) || response || Response.error();
}

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // Both navigation tabs use the same page. Keep query strings out of the cache.
  url.hash = "";
  if (SHELL.has(url.href)) event.respondWith(loadShell(event.request, url.href));
});
