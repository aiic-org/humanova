// SPDX-License-Identifier: Apache-2.0
// Shared keyboard and display controls for the navigator and review portal.
export function setupAccessibility(stopAudio = () => {}) {
  // Keep the current view's hash and history entry when skipping navigation.
  document.querySelector(".skip").onclick = event => {
    event.preventDefault();
    document.getElementById("main").focus();
  };
  const accessButton = document.getElementById("access-toggle");
  const panel = document.getElementById("access-panel");
  const sizes = panel.querySelectorAll("button[data-size]");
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
      document.documentElement.dataset.size = button.dataset.size;
      for (const other of sizes) other.setAttribute("aria-pressed", String(other === button));
      button.scrollIntoView({block: "nearest"});
    };
  }
  document.getElementById("contrast-toggle").onclick = event => {
    const active = document.documentElement.classList.toggle("contrast");
    event.currentTarget.setAttribute("aria-pressed", String(active));
  };
}
