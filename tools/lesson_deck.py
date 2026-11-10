#!/usr/bin/env python3
"""Lesson decks: phone-friendly courses that teach from zero, then test.

One deck = one folder under study/lessons/<name>/ holding deck.js (the content).
The engine (study/lessons/_engine/template.html) is shared: Learn / Cards / Words tabs, tap-to-define terms,
lesson ratings and card ratings saved to the artifact's db (`lessons`, `reviews`).

  python tools/lesson_deck.py check [name]     validate one deck or all of them
  python tools/lesson_deck.py build <name>     check, then write study/lessons/<name>/index.html (open or publish that file)
  python tools/lesson_deck.py list             decks, with step / term / card counts

deck.js defines five constants (see study/lessons/README.md for the authoring rules):
  DECK   {key, title, eyebrow, h1, search, intro:[html], more:[{h, items:[html]}], desk:{h, p, href, label}}
  MODS   [{id, name, short, min, sum}]            lessons in teaching order
  LESSONS {modId: [{h, b:[string | {ul:[]} | {ex:""} | {code:""}], w:[glossary ids]}]}
  GLOSS  [[id, label, regex, plain meaning, modId, caseSensitive?]]
  CARDS  [{id, m, q, a:[string | {code:""}]}]
"""
import json, pathlib, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
LESSONS = ROOT / "study" / "lessons"
TEMPLATE = LESSONS / "_engine" / "template.html"

NODE_CHECK = r"""
const fs = require("fs");
const src = fs.readFileSync(process.argv[1], "utf8");
let d;
try { d = new Function(src + ";return {DECK, MODS, LESSONS, GLOSS, CARDS};")(); }
catch (e) { console.log(JSON.stringify({errors: ["deck.js does not run: " + e.message]})); process.exit(0); }
const {DECK, MODS, LESSONS, GLOSS, CARDS} = d, errors = [], warn = [];
for (const k of ["key", "title", "eyebrow", "h1", "search", "intro"]) if (!DECK[k]) errors.push("DECK." + k + " is missing");
const mods = new Set(MODS.map(m => m.id)), gl = new Map();
if (mods.size !== MODS.length) errors.push("duplicate lesson id in MODS");
for (const g of GLOSS) {
  if (gl.has(g[0])) errors.push("duplicate glossary id " + g[0]);
  gl.set(g[0], g);
  if (!mods.has(g[4])) errors.push("glossary " + g[0] + ": unknown lesson " + g[4]);
  try { new RegExp("\b(?:" + g[2] + ")\b"); } catch (e) { errors.push("glossary " + g[0] + ": bad pattern"); }
  if (!g[3] || g[3].length > 220) warn.push("glossary " + g[0] + ": meaning is empty or over 220 characters");
}
let steps = 0; const usedWords = new Set();
for (const m of MODS) {
  const ls = LESSONS[m.id];
  if (!ls || !ls.length) { errors.push("lesson " + m.id + " has no steps"); continue; }
  ls.forEach((s, i) => {
    steps++;
    if (!s.h || !Array.isArray(s.b) || !Array.isArray(s.w)) errors.push(m.id + " step " + (i + 1) + ": needs h, b and w");
    (s.w || []).forEach(w => { usedWords.add(w); if (!gl.has(w)) errors.push(m.id + " step " + (i + 1) + ": word '" + w + "' is not in GLOSS"); });
    const words = (s.b || []).map(b => typeof b === "string" ? b : b.ul ? b.ul.join(" ") : b.ex || "").join(" ").replace(/<[^>]+>/g, "").split(/\s+/).length;
    if (words > 190) warn.push(m.id + " step " + (i + 1) + ": " + words + " words; split it (one idea per screen)");
  });
  if (!CARDS.some(c => c.m === m.id)) warn.push("lesson " + m.id + " has no cards");
}
for (const k of Object.keys(LESSONS)) if (!mods.has(k)) errors.push("LESSONS." + k + " is not in MODS");
for (const g of GLOSS) if (!usedWords.has(g[0])) warn.push("glossary " + g[0] + " is never a step's word (w)");
const ids = new Set();
for (const c of CARDS) {
  if (ids.has(c.id)) errors.push("duplicate card id " + c.id); ids.add(c.id);
  if (!mods.has(c.m)) errors.push("card " + c.id + ": unknown lesson " + c.m);
  if (!c.q || !Array.isArray(c.a) || !c.a.length) errors.push("card " + c.id + ": needs q and a");
}
console.log(JSON.stringify({errors, warn, key: DECK.key, title: DECK.title, eyebrow: DECK.eyebrow, h1: DECK.h1, search: DECK.search,
  lessons: MODS.length, steps, terms: GLOSS.length, cards: CARDS.length}));
"""


def decks():
    return sorted(p.parent.name for p in LESSONS.glob("*/deck.js"))


def check(name, quiet=False):
    path = LESSONS / name / "deck.js"
    if not path.exists():
        sys.exit(f"No deck at {path}")
    out = subprocess.run(["node", "-e", NODE_CHECK, str(path)], capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0 or not out.stdout.strip():
        sys.exit(f"{name}: node failed: {out.stderr.strip()}")
    r = json.loads(out.stdout)
    for e in r.get("errors", []):
        print(f"  ERROR {name}: {e}")
    if not quiet:
        for w in r.get("warn", []):
            print(f"  note  {name}: {w}")
    if not r.get("errors"):
        print(f"OK {name}: {r['lessons']} lessons, {r['steps']} steps, {r['terms']} terms, {r['cards']} cards")
    return r


def build(name):
    r = check(name)
    if r.get("errors"):
        sys.exit(1)
    html = TEMPLATE.read_text(encoding="utf-8")
    data = (LESSONS / name / "deck.js").read_text(encoding="utf-8").strip()
    for k, v in (("__TITLE__", r["title"]), ("__EYEBROW__", r["eyebrow"]), ("__H1__", r["h1"]), ("__SEARCH__", r["search"])):
        html = html.replace(k, v.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;"))
    if "</script" in data.lower():
        sys.exit(f"{name}: deck.js must not contain a closing script tag")
    html = html.replace("__DATA__", data)
    out = LESSONS / name / "index.html"
    out.write_text(html, encoding="utf-8", newline="\n")
    print(f"Wrote {out.relative_to(ROOT)} ({len(html) // 1024} KB). Open it in a browser, or publish it as an artifact with a db so ratings are saved.")


def main():
    a = sys.argv[1:]
    if not a or a[0] not in ("check", "build", "list"):
        sys.exit(__doc__)
    if a[0] == "build":
        if len(a) < 2:
            sys.exit("build needs a deck name")
        build(a[1])
    else:
        bad = False
        for n in ([a[1]] if len(a) > 1 else decks()):
            bad |= bool(check(n, quiet=(a[0] == "list")).get("errors"))
        sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
