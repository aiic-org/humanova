// SPDX-License-Identifier: Apache-2.0
// Optional publication tool. See docs/audit-report.md for setup.
const fs = require("node:fs");
const path = require("node:path");
const {chromium} = require("playwright-core");
const {Converter} = require("showdown");

const root = path.resolve(__dirname, "..");
const markdown = fs.readFileSync(path.join(root, "docs/solution-brief.md"), "utf8");
const sections = markdown.split(/^<!-- Page \d+: .*? -->$/m).slice(1);
if (sections.length !== 3) throw Error("Expected three marked pages");
const parser = new Converter({tables: true, noHeaderId: true, literalMidWordUnderscores: true});
const artwork = name => "data:image/svg+xml;base64," +
  fs.readFileSync(path.join(root, "src/ui/static", name + ".svg")).toString("base64");
const headings = ["The access barrier", "The personal action plan", "Oversight and deployment"];
const pages = sections.map((section, i) => `
  <article>
    <header><img alt="" src="${artwork("icon")}">Humanova<span>INCLUDE-TT &nbsp; / &nbsp; Track 01</span></header>
    <main>${parser.makeHtml(section.trim())}</main>
    <footer>Solution brief &nbsp; / &nbsp; ${headings[i]} <span>${i+1} &nbsp; / &nbsp; 3</span></footer>
  </article>`).join("");
const html = `<!doctype html><html lang="en-TT"><meta charset="utf-8">
<title>Humanova · Social grants and assistive phones in Trinidad and Tobago</title>
<style>
@page { size: A4; margin: 0 }
* { box-sizing: border-box }
body { margin: 0; font: 12pt/1.46 Arial, sans-serif; color: #253f55; print-color-adjust: exact }
article { width: 210mm; height: 296.8mm; position: relative; padding: 10mm 15mm 17mm; break-after: page }
article:last-child { break-after: auto }
header, footer { display: flex; align-items: center; font-size: 10pt; font-weight: bold }
header { color: #152f46; margin-bottom: 6mm; font-size: 15pt; letter-spacing: -.4pt }
header img { margin-right: 2mm; width: 9mm; height: 9mm }
span { margin-left: auto; letter-spacing: 1pt; font-size: 10pt; color: #a31934; text-transform: uppercase }
footer { color: #38566a; position: absolute; left: 15mm; right: 15mm; bottom: 9mm; padding-top: 3mm; border-top: 1px solid #b7c9d2 }
h1, h2, h3, strong { color: #142e45 }
h1, h2, h3 { margin: 5.5mm 0 2mm; line-height: 1.12; letter-spacing: -.45pt }
h1, h2:first-child { font-size: 25pt; margin: 0 0 4mm; letter-spacing: -.8pt }
h1 { font-size: 31pt; padding: 7mm 7mm 23mm; border-radius: 4mm;
     background: linear-gradient(90deg, #fff6e9 44%, #fff6e9eb 50%, transparent 69%),
       #fff6e9 url("${artwork("coast")}") right center / 70% 100% no-repeat }
h1 + p { height: 23mm; margin: -25.5mm 0 6mm 7mm; width: 83mm; line-height: 1.25; font-size: 14pt }
h2, h3 { font-size: 16pt }
p, ul, ol, table, blockquote { margin: 0 0 3.3mm }
a { color: #005b65; text-underline-offset: 2px }
code { font: 10.8pt Menlo, monospace; color: #125851 }
p, li, td { text-wrap: pretty }
ul, ol { padding-left: 6mm }
li { padding-left: 1.5mm; margin-bottom: 2.5mm }
li::marker { color: #a31934; font-weight: bold }
table { border-collapse: collapse; width: 100%; font-size: 11pt; line-height: 1.36 }
th { text-align: left; background: #17364d; color: white }
th, td { padding: 2.6mm 3.4mm }
td { border-bottom: 1px solid #cad9df }
tr:nth-child(even) { background: #f2f6f8 }
td:first-child { width: 31%; font-weight: bold }
article:first-child td:first-child { width: 40% }
blockquote { margin-top: 5mm; background: #e6f5f0; border-left: 1.2mm solid #127363; padding: 4mm 5mm; font-size: 11.4pt }
blockquote p { margin: 0 }
blockquote p + p { margin-top: 1.5mm }
blockquote strong { color: #08554a; font-size: 12pt }
article:last-child main > p:last-child { border-left: 1mm solid #b9203c; padding-left: 4mm; margin-top: 6mm; font-size: 10.5pt }
</style><body>${pages}</body></html>`;

async function build() {
  const browser = await chromium.launch({channel: "chrome", chromiumSandbox: true});
  try {
    const page = await browser.newPage({javaScriptEnabled: false});
    await page.route("**/*", route => route.abort());
    await page.emulateMedia({media: "print"});
    await page.setContent(html);
    const gaps = await page.evaluate(() => Array.from(document.querySelectorAll("article"), article => {
      const main = article.querySelector("main");
      if (main.scrollWidth > main.clientWidth) throw Error("Horizontal overflow");
      return Math.floor(article.querySelector("footer").getBoundingClientRect().top - main.getBoundingClientRect().bottom);
    }));
    console.log("Space before each footer in CSS pixels", gaps);
    if (gaps.some(gap => gap < 10)) throw Error("Content too close to footer");
    const pdf = await page.pdf({preferCSSPageSize: true, printBackground: true, tagged: true, outline: true});
    const count = (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length;
    if (count !== 3) throw Error("Expected 3 PDF pages, found " + count);
    fs.writeFileSync(path.join(root, "docs/solution-brief.pdf"), pdf);
    console.log("Wrote three pages to docs/solution-brief.pdf");
  } finally {
    await browser.close();
  }
}
build().catch(error => { console.error(error); process.exitCode = 1; });
