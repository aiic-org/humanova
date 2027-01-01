// SPDX-License-Identifier: Apache-2.0
import {sourceLabels} from "./easy-read.js";

// Keep report and policy text out of HTML templates, including unfamiliar messages.
export function add(parent, tag, text = "", className = "") {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = className;
  parent.append(item);
  return item;
}

export function link(parent, label, url) {
  if (!url?.startsWith("https://")) return;
  const a = add(parent, "a", label);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.setAttribute("aria-label", label + " (opens in a new tab)");
}

// Applicants and reviewers see the same complete, attributed policy summaries.
export function showSource(parent, source) {
  const block = add(parent, "div", "", "policy-source");
  add(block, "p", source.agency + " · " + source.section, "source-info");
  add(block, "p", "Humanova’s summary of the rules", "source-label");
  const points = add(block, "ul");
  for (const sentence of source.content.split(/(?<=\.)\s+(?=[A-Z])/)) {
    add(points, "li", sentence);
  }
  if (source.id === "msdfs-adult-disability-assistance" && source.content.includes("90 days")) {
    add(block, "p", "The 90 days were an earlier estimate. Ask the Board how long it takes now.", "source-note");
  }
  if (source.checked_at) add(block, "p", "Source checked on " + source.checked_at + ".", "source-info");
  link(block, sourceLabels[source.id] || "Read the official rules for " + source.title, source.url);
  for (const [index, url] of (source.supporting_urls || []).entries()) {
    const page = url.match(/#page=(\d+)$/)?.[1];
    const label = url.includes("Guide-for-Social-Services") ? "Guide for Social Services"
      : url.includes("Social-Assistance-Grants") ? "Older grant brochure"
      : url.includes("printery.gov.tt/e-gazette/2026/Acts/") ? (page === "46"
        ? "Finance (No. 2) Act 2026, start date for the new rates" : "Finance (No. 2) Act 2026, new disability grant rates")
      : source.id === "tatt-assistive-mobile-device" ? "TATT’s plan for phone help"
      : "Supporting document " + (index + 1);
    link(block, label + (page ? " (PDF, page " + page + ")" : " (PDF)"), url);
  }
}

// Use only published contact details. Never put answers or documents in a link.
export function showApplication(card, channels, sources) {
  for (const channel of channels) {
    if (channel === "MSDFS Local Board Office") {
      add(card, "p", "Apply at your Local Board office.");
    } else if (channel.startsWith("https://")) {
      if (!sources.some(source => source.url === channel)) link(card, "How to apply", channel);
    } else if (/^Email: [\w.-]+@tatt\.org\.tt$/.test(channel)) {
      const address = channel.slice(7);
      add(card, "a", "Email " + address, "contact").href = "mailto:" + address;
    } else {
      const numbers = channel.match(/^WhatsApp \((Trinidad|Tobago)\): (\d{3}-\d{4}(?: \/ \d{3}-\d{4})*)$/);
      if (!numbers) {
        add(card, "p", channel);
        continue;
      }
      const row = add(card, "div", "", "contact");
      const region = "WhatsApp in " + numbers[1];
      add(row, "span", region);
      for (const number of numbers[2].split(" / ")) {
        const a = add(row, "a", number);
        a.href = "https://wa.me/1868" + number.replace("-", "");
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.setAttribute("aria-label", region + " " + number + " (opens in a new tab)");
      }
    }
  }
}
