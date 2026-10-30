// Prints a PDF's text the way OpenResume's resume parser groups it
// (open-resume.com/resume-parser, steps 1-2): pdf.js text items, then
// adjacent items on a line merged with NO space when the gap between them is
// smaller than the average character width. Many ATS parsers group text
// the same way, so words a PDF separates only by a small gap get fused.
// Usage: bun tools/pdfjs/openresume_text.mjs <file.pdf>
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { readFileSync } from "node:fs";

const data = new Uint8Array(readFileSync(process.argv[2]));
const doc = await getDocument({ data, verbosity: 0 }).promise;
const out = [];
for (let p = 1; p <= doc.numPages; p++) {
  const page = await doc.getPage(p);
  const content = await page.getTextContent();
  let items = content.items
    .filter((it) => "str" in it)
    .map((it) => ({ text: it.str, x: it.transform[4], y: it.transform[5], width: it.width, eol: it.hasEOL }))
    .filter((it) => !(it.text.trim() === "" && it.width === 0));
  // OpenResume: average width of a typical character, from non-space items
  let w = 0, n = 0;
  for (const it of items) if (it.text.trim()) { w += it.width; n += it.text.length; }
  const avg = n ? w / n : 5;
  // group into lines by baseline
  const lines = [];
  for (const it of items) {
    const line = lines.find((l) => Math.abs(l.y - it.y) < 2);
    if (line) line.items.push(it); else lines.push({ y: it.y, items: [it] });
  }
  lines.sort((a, b) => b.y - a.y);
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    let text = "", prev = null;
    for (const it of l.items) {
      if (!it.text.trim()) { prev = it; text += it.text ? " " : ""; continue; }
      if (prev && prev.text.trim()) {
        const gap = it.x - (prev.x + prev.width);
        text += gap < avg ? "" : " ";   // merged when closer than a character
      }
      text += it.text;
      prev = it;
    }
    out.push(text.replace(/\s+/g, " ").trim());
  }
}
console.log(out.filter(Boolean).join("\n"));
