// SPDX-License-Identifier: Apache-2.0
const preferenceKey = "humanova.accessibility.v1";

function readPreferences() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(preferenceKey));
  } catch {
    // Storage can be unavailable or contain an invalid value.
  }
  return {
    size: ["100", "150", "200"].includes(saved?.size) ? saved.size : "100",
    contrast: saved?.contrast === true,
  };
}

// Shared keyboard and display controls for the navigator and review portal.
export function setupAccessibility({stopAudio = () => {}} = {}) {
  // Keep the current view's hash and history entry when skipping navigation.
  document.querySelector(".skip").onclick = event => {
    event.preventDefault();
    document.getElementById("main").focus();
  };
  const accessButton = document.getElementById("access-toggle");
  const panel = document.getElementById("access-panel");
  const sizes = panel.querySelectorAll("button[data-size]");
  const contrast = document.getElementById("contrast-toggle");
  let preferences;

  function apply(next) {
    document.documentElement.dataset.size = next.size;
    document.documentElement.classList.toggle("contrast", next.contrast);
    for (const button of sizes) button.setAttribute("aria-pressed", String(button.dataset.size === next.size));
    contrast.setAttribute("aria-pressed", String(next.contrast));
    preferences = next;
  }

  function change(update) {
    apply({...preferences, ...update});
    const status = document.getElementById("access-status");
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(preferences));
      status.textContent = "";
    } catch {
      // Keep the controls usable even when this browser blocks storage.
      status.textContent = "This browser can only use these settings on the current page.";
    }
  }

  apply(readPreferences());
  window.addEventListener("pageshow", event => {
    if (event.persisted) apply(readPreferences());
  });
  window.addEventListener("storage", event => {
    if (event.key === preferenceKey || event.key === null) apply(readPreferences());
  });

  function toggleAccess(open) {
    panel.hidden = !open;
    accessButton.setAttribute("aria-expanded", String(open));
  }
  accessButton.onclick = () => toggleAccess(panel.hidden);
  document.getElementById("access-close").onclick = () => {
    toggleAccess(false);
    accessButton.focus();
  };
  function dismissAccess(event) {
    if (!event.target.closest(".access-menu")) toggleAccess(false);
  }
  document.addEventListener("click", dismissAccess);
  document.addEventListener("focusin", dismissAccess);
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (!panel.hidden) document.getElementById("access-close").click();
    else stopAudio();
  });
  for (const button of sizes) {
    button.onclick = () => {
      change({size: button.dataset.size});
      button.scrollIntoView({block: "nearest"});
    };
  }
  contrast.onclick = () => change({contrast: !preferences.contrast});
}
