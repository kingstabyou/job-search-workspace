#!/usr/bin/env python3
"""Lesson decks: phone-friendly offline courses that teach from zero, then test.

Pure-Python validator & offline HTML compiler (ZERO Node.js runtime required!).
One deck = one folder under `study/lessons/<name>/` holding `deck.js`.
The shared engine (`study/lessons/_engine/template.html`) provides Learn / Cards / Words tabs,
tap-to-define glossary terms, and local browser storage persistence.

Usage:
  python tools/lesson_deck.py list             list decks with lesson / step / term / card counts
  python tools/lesson_deck.py check [name]     validate one deck or all decks (pure Python)
  python tools/lesson_deck.py build <name>     validate, then compile study/lessons/<name>/index.html
  python tools/lesson_deck.py build --all      validate and compile every deck offline
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
from typing import Any

ROOT = pathlib.Path(__file__).resolve().parent.parent
LESSONS = ROOT / "study" / "lessons"
TEMPLATE = LESSONS / "_engine" / "template.html"


class _JSLiteralParser:
    """Pure-Python parser for deck.js top-level JS object/array literals."""

    def __init__(self, src: str):
        self.src = src
        self.n = len(src)
        self.pos = 0

    def _skip_ws_and_comments(self) -> None:
        s, n = self.src, self.n
        while self.pos < n:
            c = s[self.pos]
            if c in " \t\r\n":
                self.pos += 1
            elif s.startswith("//", self.pos):
                nl = s.find("\n", self.pos)
                self.pos = n if nl == -1 else nl + 1
            elif s.startswith("/*", self.pos):
                end = s.find("*/", self.pos + 2)
                if end == -1:
                    raise ValueError("Unterminated /* comment")
                self.pos = end + 2
            else:
                break

    def _parse_string(self) -> str:
        s, n = self.src, self.n
        quote = s[self.pos]
        self.pos += 1
        out: list[str] = []
        while self.pos < n:
            c = s[self.pos]
            self.pos += 1
            if c == quote:
                return "".join(out)
            if c == "\\" and self.pos < n:
                esc = s[self.pos]
                self.pos += 1
                mapping = {"n": "\n", "r": "\r", "t": "\t", "\\": "\\", '"': '"', "'": "'", "`": "`", "/": "/"}
                if esc in mapping:
                    out.append(mapping[esc])
                elif esc == "u" and self.pos + 4 <= n:
                    hex4 = s[self.pos : self.pos + 4]
                    try:
                        out.append(chr(int(hex4, 16)))
                        self.pos += 4
                    except ValueError:
                        out.append("\\u")
                elif esc == "\n":
                    pass
                else:
                    out.append(esc)
            else:
                out.append(c)
        raise ValueError(f"Unterminated string starting with {quote}")

    def _parse_ident(self) -> str:
        s, n = self.src, self.n
        start = self.pos
        while self.pos < n and (s[self.pos].isalnum() or s[self.pos] in "_$-"):
            self.pos += 1
        return s[start : self.pos]

    def _parse_number(self) -> int | float:
        m = re.match(r"-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?", self.src[self.pos :])
        if not m:
            raise ValueError(f"Invalid number at offset {self.pos}")
        self.pos += len(m.group(0))
        txt = m.group(0)
        return float(txt) if ("." in txt or "e" in txt.lower()) else int(txt)

    def parse_value(self) -> Any:
        self._skip_ws_and_comments()
        if self.pos >= self.n:
            raise ValueError("Unexpected EOF")
        c = self.src[self.pos]
        if c == "{":
            return self._parse_object()
        if c == "[":
            return self._parse_array()
        if c in ('"', "'", "`"):
            return self._parse_string()
        if c == "-" or c.isdigit():
            return self._parse_number()
        ident = self._parse_ident()
        if ident == "true":
            return True
        if ident == "false":
            return False
        if ident in ("null", "undefined"):
            return None
        raise ValueError(f"Unexpected token {ident!r} at offset {self.pos}")

    def _parse_array(self) -> list[Any]:
        self.pos += 1
        items: list[Any] = []
        while True:
            self._skip_ws_and_comments()
            if self.pos < self.n and self.src[self.pos] == "]":
                self.pos += 1
                return items
            items.append(self.parse_value())
            self._skip_ws_and_comments()
            if self.pos < self.n and self.src[self.pos] == ",":
                self.pos += 1
                continue
            if self.pos < self.n and self.src[self.pos] == "]":
                self.pos += 1
                return items
            raise ValueError(f"Expected ',' or ']' at offset {self.pos}")

    def _parse_object(self) -> dict[str, Any]:
        self.pos += 1
        obj: dict[str, Any] = {}
        while True:
            self._skip_ws_and_comments()
            if self.pos < self.n and self.src[self.pos] == "}":
                self.pos += 1
                return obj
            c = self.src[self.pos]
            if c in ('"', "'", "`"):
                key = self._parse_string()
            else:
                key = self._parse_ident()
                if not key:
                    raise ValueError(f"Expected object key at offset {self.pos}")
            self._skip_ws_and_comments()
            if self.pos >= self.n or self.src[self.pos] != ":":
                raise ValueError(f"Expected ':' after key {key!r} at offset {self.pos}")
            self.pos += 1
            obj[key] = self.parse_value()
            self._skip_ws_and_comments()
            if self.pos < self.n and self.src[self.pos] == ",":
                self.pos += 1
                continue
            if self.pos < self.n and self.src[self.pos] == "}":
                self.pos += 1
                return obj
            raise ValueError(f"Expected ',' or '}}' at offset {self.pos}")


def parse_deck_js(src: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    p = _JSLiteralParser(src)
    while p.pos < p.n:
        p._skip_ws_and_comments()
        if p.pos >= p.n:
            break
        m = re.match(r"(?:const|let|var)\s+(DECK|MODS|LESSONS|GLOSS|CARDS)\s*=", src[p.pos :])
        if not m:
            nxt = src.find("\n", p.pos)
            p.pos = p.n if nxt == -1 else nxt + 1
            continue
        name = m.group(1)
        p.pos += len(m.group(0))
        out[name] = p.parse_value()
        p._skip_ws_and_comments()
        if p.pos < p.n and src[p.pos] == ";":
            p.pos += 1
    return out


def decks() -> list[str]:
    return sorted(p.parent.name for p in LESSONS.glob("*/deck.js"))


def validate_deck(data: dict[str, Any]) -> dict:
    errors: list[str] = []
    warn: list[str] = []
    for req in ("DECK", "MODS", "LESSONS", "GLOSS", "CARDS"):
        if req not in data:
            errors.append(f"Missing top-level constant {req}")
    if errors:
        return {"errors": errors, "warn": warn, "lessons": 0, "steps": 0, "terms": 0, "cards": 0}

    deck, mods, lessons, gloss, cards = data["DECK"], data["MODS"], data["LESSONS"], data["GLOSS"], data["CARDS"]
    for k in ("key", "title", "eyebrow", "h1", "search", "intro"):
        if not deck.get(k):
            errors.append(f"DECK.{k} is missing")

    mod_ids: set[str] = set()
    for m in mods:
        mid = m.get("id", "")
        if mid in mod_ids:
            errors.append(f"duplicate lesson id in MODS: {mid}")
        mod_ids.add(mid)

    gl: dict[str, list] = {}
    for g in gloss:
        gid = g[0]
        if gid in gl:
            errors.append(f"duplicate glossary id {gid}")
        gl[gid] = g
        if g[4] not in mod_ids:
            errors.append(f"glossary {gid}: unknown lesson {g[4]}")
        try:
            re.compile(r"\b(?:" + str(g[2]) + r")\b")
        except re.error:
            errors.append(f"glossary {gid}: bad pattern")
        if not g[3] or len(str(g[3])) > 220:
            warn.append(f"glossary {gid}: meaning is empty or over 220 characters")

    steps = 0
    used_words: set[str] = set()
    for m in mods:
        mid = m["id"]
        ls = lessons.get(mid)
        if not ls:
            errors.append(f"lesson {mid} has no steps")
            continue
        for i, s in enumerate(ls, 1):
            steps += 1
            if not s.get("h") or not isinstance(s.get("b"), list) or not isinstance(s.get("w"), list):
                errors.append(f"{mid} step {i}: needs h, b and w")
            for w in s.get("w", []):
                used_words.add(w)
                if w not in gl:
                    errors.append(f"{mid} step {i}: word '{w}' is not in GLOSS")
            parts = []
            for blk in s.get("b", []):
                if isinstance(blk, str):
                    parts.append(blk)
                elif isinstance(blk, dict):
                    parts.append(" ".join(str(x) for x in blk["ul"]) if "ul" in blk else str(blk.get("ex", "")))
            wcnt = len(re.sub(r"<[^>]+>", " ", " ".join(parts)).split())
            if wcnt > 190:
                warn.append(f"{mid} step {i}: {wcnt} words; split it (one idea per screen)")
        if not any(c.get("m") == mid for c in cards):
            warn.append(f"lesson {mid} has no cards")

    for k in lessons:
        if k not in mod_ids:
            errors.append(f"LESSONS.{k} is not in MODS")
    for gid in gl:
        if gid not in used_words:
            warn.append(f"glossary {gid} is never a step's word (w)")

    ids: set[str] = set()
    for c in cards:
        cid = c.get("id", "")
        if cid in ids:
            errors.append(f"duplicate card id {cid}")
        ids.add(cid)
        if c.get("m") not in mod_ids:
            errors.append(f"card {cid}: unknown lesson {c.get('m')}")
        if not c.get("q") or not isinstance(c.get("a"), list) or not c["a"]:
            errors.append(f"card {cid}: needs q and a")

    return {
        "errors": errors, "warn": warn,
        "key": deck.get("key", ""), "title": deck.get("title", ""),
        "eyebrow": deck.get("eyebrow", ""), "h1": deck.get("h1", ""),
        "search": deck.get("search", ""),
        "lessons": len(mods), "steps": steps, "terms": len(gloss), "cards": len(cards),
    }


def check(name: str, quiet: bool = False) -> dict:
    path = LESSONS / name / "deck.js"
    if not path.exists():
        sys.exit(f"No deck at {path}")
    try:
        data = parse_deck_js(path.read_text(encoding="utf-8"))
        r = validate_deck(data)
    except Exception as exc:
        r = {"errors": [f"deck.js parse error: {exc}"], "warn": [], "lessons": 0, "steps": 0, "terms": 0, "cards": 0}
    for e in r.get("errors", []):
        print(f"  ERROR {name}: {e}")
    if not quiet:
        for w in r.get("warn", []):
            print(f"  note  {name}: {w}")
    if not r.get("errors"):
        print(f"OK {name}: {r['lessons']} lessons, {r['steps']} steps, {r['terms']} terms, {r['cards']} cards")
    return r


def build(name: str) -> pathlib.Path:
    r = check(name, quiet=True)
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
    print(f"Wrote {out.relative_to(ROOT)} ({len(html) // 1024} KB)")
    return out


def main() -> int:
    a = sys.argv[1:]
    if not a or a[0] not in ("check", "build", "list"):
        sys.exit(__doc__)
    if a[0] == "build":
        if len(a) < 2:
            sys.exit("build needs a deck name or --all")
        targets = decks() if a[1] == "--all" else [a[1]]
        for t in targets:
            build(t)
        return 0
    if a[0] == "list":
        for name in decks():
            check(name, quiet=True)
        return 0
    targets = [a[1]] if len(a) > 1 else decks()
    bad = sum(bool(check(n).get("errors")) for n in targets)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
