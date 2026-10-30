// Shared helpers: errors, JSON fetching, text cleanup, date parsing, dotted-path
// lookup for site mappings, and robots.txt checks. Country matching is in market.ts
// (a copy of ats-boards-search's), and the title / contract / permit helpers mirror
// ats-boards-search so both skills filter the same way.

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

export const UA = "Mozilla/5.0 (compatible; browser-careers-cli/1.0)"

/** Fetch JSON with exponential backoff on 429/5xx. Throws on other failures. */
export async function jsonFetch<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const maxRetries = 4
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      ...init,
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        "Accept-Language": "en;q=0.9",
        ...(init.headers as Record<string, string> | undefined),
      },
      redirect: "follow",
      signal: AbortSignal.timeout(30000),
    })
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) throw new Error(`Request failed: ${response.status} ${response.statusText} (${url})`)
      await new Promise((r) => setTimeout(r, delay + Math.floor(Math.random() * 400)))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (!response.ok) {
      const block = response.status === 403 ? detectBlock({ url: response.url || url, status: response.status, title: "", html: (await response.text()).slice(0, 30000) }) : null
      if (block) throw new BlockedError(url, block)
      throw new Error(`Request failed: ${response.status} ${response.statusText} (${url})`)
    }
    const text = await response.text()
    try {
      return JSON.parse(text) as T
    } catch {
      throw new Error(`Response was not JSON (${url})`)
    }
  }
  throw new Error("Request failed after max retries")
}

/** Run async tasks with a concurrency cap, preserving input order in the output. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  })
  await Promise.all(workers)
  return out
}

function numericEntity(cp: number): string {
  return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, dec) => numericEntity(parseInt(dec, 10)))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_, hex) => numericEntity(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
}

/** HTML (possibly entity-escaped) to readable text with paragraph breaks. */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null
  let s = html
  if (/&lt;\w/.test(s)) s = decodeHtmlEntities(s)
  s = s
    .replace(/<\s*(script|style)[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "\n- ")
    .replace(/<\/(p|div|ul|ol|h\d|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
  s = decodeHtmlEntities(s)
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return s || null
}

/** Collapse whitespace in a one-line field (titles, locations). */
export function clean(text: unknown): string | null {
  if (text === null || text === undefined) return null
  const s = String(text).replace(/\s+/g, " ").trim()
  return s || null
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  janv: 0, févr: 1, fevr: 1, mars: 2, avr: 3, mai: 4, juin: 5, juil: 6, août: 7, aout: 7, sept: 8, déc: 11,
}

/**
 * Normalise a posting date to YYYY-MM-DD. Accepts ISO strings, epoch seconds/ms,
 * "October 14, 2026", "14 Oct 2026", "Posted 3 days ago", "today", "yesterday".
 */
export function parseDate(value: unknown, today = new Date()): string | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "number") {
    const ms = value < 1e11 ? value * 1000 : value
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
  }
  const s = String(value).trim()
  if (/^\d{10,13}$/.test(s)) return parseDate(Number(s), today)
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const t = s.toLowerCase()
  const daysAgo = (n: number) => new Date(today.getTime() - n * 86400000).toISOString().slice(0, 10)
  if (/\b(today|just posted|aujourd)/.test(t)) return daysAgo(0)
  if (/\b(yesterday|hier)\b/.test(t)) return daysAgo(1)
  const rel = t.match(/(\d+)\+?\s*(day|days|jour|jours|week|weeks|semaine|semaines|month|months|mois|hour|hours|heure|heures)\b/)
  if (rel) {
    const n = parseInt(rel[1], 10)
    const unit = rel[2]
    if (unit.startsWith("h")) return daysAgo(0)
    if (unit.startsWith("w") || unit.startsWith("sem")) return daysAgo(n * 7)
    if (unit.startsWith("mo")) return daysAgo(n * 30)
    return daysAgo(n + (t.includes("+") ? 1 : 0))
  }
  // "October 14, 2026" / "Oct 14 2026" / "14 October 2026" / "14 oct. 2026"
  const mdy = t.match(/([a-zéû]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})/)
  const dmy = t.match(/(\d{1,2})\s+([a-zéû]{3,9})\.?,?\s+(\d{4})/)
  const pick = (mon: string, day: string, year: string) => {
    const m = MONTHS[mon] ?? MONTHS[mon.slice(0, 4)] ?? MONTHS[mon.slice(0, 3)]
    if (m === undefined) return null
    return `${year}-${String(m + 1).padStart(2, "0")}-${String(parseInt(day, 10)).padStart(2, "0")}`
  }
  if (mdy) {
    const r = pick(mdy[1], mdy[2], mdy[3])
    if (r) return r
  }
  if (dmy) {
    const r = pick(dmy[2], dmy[1], dmy[3])
    if (r) return r
  }
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

export function withinDays(date: string | null, days: number | undefined, today = new Date()): boolean {
  if (!days || !date) return true
  const cutoff = new Date(today.getTime() - days * 86400000).toISOString().slice(0, 10)
  return date >= cutoff
}

/**
 * Title query: comma-separated alternatives, each a set of words that must all
 * appear in the title (case-insensitive).
 */
export function titleMatches(title: string, query: string | undefined): boolean {
  if (!query) return true
  const t = title.toLowerCase()
  return query
    .split(",")
    .map((alt) => alt.trim().toLowerCase())
    .filter(Boolean)
    .some((alt) => alt.split(/\s+/).every((w) => t.includes(w)))
}

const CONTRACT_RE = /\b(contract|contractor|temporary|temp|fixed[- ]term|freelance|intern(ship)?|co-?op|seasonal|part[- ]time|stage|stagiaire|temporaire|contractuel)\b/i

/** True when an employment-type label or title marks a non-permanent role. */
export function looksNonPermanent(label: string | null | undefined): boolean {
  return !!label && CONTRACT_RE.test(label)
}

// English phrases only; postings in other languages are screened from their full text instead.
const PERMIT_RE =
  /[^.\n]*\b(sponsor(ship|ed|s)?|work permits?|work visas?|visas?|right to work|authori[sz]ed to work|authori[sz]ation to work|eligible to work|legally entitled|citizens?|citizenship|permanent residen(t|ts|ce|cy)|green card|security clearance|clearance|lmia)\b[^.\n]*[.\n]?/gi

/** Sentences in a description that talk about work authorization, for the Work Permit Gate. */
export function permitMentions(text: string | null): string[] {
  if (!text) return []
  const found = text.match(PERMIT_RE) ?? []
  return [...new Set(found.map((s) => s.trim()).filter((s) => s.length > 10))].slice(0, 8)
}

/**
 * Look up a dotted path in parsed JSON. `a.b.0.c` indexes arrays; `a[].b` maps
 * over an array and joins the values with "; ". An empty path returns obj.
 */
export function getPath(obj: unknown, path: string): unknown {
  if (!path) return obj
  const parts = path.split(".")
  let cur: unknown = obj
  for (let i = 0; i < parts.length; i++) {
    if (cur === null || cur === undefined) return undefined
    const part = parts[i]
    if (part.endsWith("[]")) {
      const arr = (cur as Record<string, unknown>)[part.slice(0, -2)]
      if (!Array.isArray(arr)) return undefined
      const rest = parts.slice(i + 1).join(".")
      const vals = arr.map((x) => getPath(x, rest)).filter((v) => v !== undefined && v !== null && v !== "")
      return vals.length ? vals.map(String).join("; ") : undefined
    }
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

/**
 * Minimal robots.txt check for the `*` user agent: the longest matching
 * Allow/Disallow rule wins (Google semantics; `*` and `$` wildcards supported).
 */
export function robotsAllows(robotsTxt: string, path: string): { allowed: boolean; rule: string | null } {
  const groups: Array<{ agents: string[]; rules: Array<{ allow: boolean; pattern: string }> }> = []
  let current: (typeof groups)[number] | null = null
  let lastWasAgent = false
  for (const raw of robotsTxt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim()
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i)
    if (!m) continue
    const key = m[1].toLowerCase()
    const val = m[2].trim()
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] }
        groups.push(current)
      }
      current.agents.push(val.toLowerCase())
      lastWasAgent = true
    } else if ((key === "allow" || key === "disallow") && current) {
      if (val) current.rules.push({ allow: key === "allow", pattern: val })
      lastWasAgent = false
    } else {
      lastWasAgent = false
    }
  }
  const rules = groups.filter((g) => g.agents.includes("*")).flatMap((g) => g.rules)
  let best: { allow: boolean; pattern: string } | null = null
  for (const r of rules) {
    // Escape everything except `*` (any run) and a trailing `$` (end anchor).
    const body = r.pattern.endsWith("$") ? r.pattern.slice(0, -1) : r.pattern
    const re = new RegExp(
      "^" + body.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + (r.pattern.endsWith("$") ? "$" : ""),
    )
    if (re.test(path) && (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow))) {
      best = r
    }
  }
  return { allowed: best ? best.allow : true, rule: best ? `${best.allow ? "Allow" : "Disallow"}: ${best.pattern}` : null }
}

/** Fetch and evaluate robots.txt for a URL. Unreachable robots.txt counts as allowed. */
export async function checkRobots(url: string): Promise<{ allowed: boolean; rule: string | null; robotsUrl: string }> {
  const u = new URL(url)
  const robotsUrl = `${u.origin}/robots.txt`
  try {
    const res = await fetch(robotsUrl, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) return { allowed: true, rule: null, robotsUrl }
    return { ...robotsAllows(await res.text(), u.pathname + u.search), robotsUrl }
  } catch {
    return { allowed: true, rule: null, robotsUrl }
  }
}

export interface BlockInfo {
  vendor: string
  evidence: string
}

// Signatures of bot-protection challenge / denial pages. Detection only: a blocked
// site is reported and skipped, never worked around. Script tags that vendors inject
// on normal pages are deliberately not matched; only challenge or denial pages are.
const BLOCK_SIGNATURES: Array<{ vendor: string; test: (p: { url: string; status: number | null; title: string; html: string }) => string | null }> = [
  { vendor: "radware", test: (p) => (/(^|\.)perfdrive\.com$/i.test(hostOf(p.url)) ? `redirected to ${hostOf(p.url)}` : /Radware Bot Manager/i.test(p.html) ? "Radware Bot Manager page" : null) },
  { vendor: "cloudflare", test: (p) => (/^(Just a moment\.\.\.|Attention Required! \| Cloudflare)/i.test(p.title) ? `title "${p.title}"` : (p.status === 403 || p.status === 503) && /cf-chl|challenge-platform\/h\/[bg]\/orchestrate/i.test(p.html) ? "Cloudflare challenge script on an error status" : null) },
  { vendor: "perimeterx", test: (p) => (/Access to this page has been denied/i.test(p.title) || /id="px-captcha"/i.test(p.html) ? "PerimeterX / HUMAN challenge" : null) },
  { vendor: "datadome", test: (p) => (/geo\.captcha-delivery\.com|ct\.captcha-delivery\.com/i.test(p.html) && (p.status === 403 || /captcha/i.test(p.title)) ? "DataDome captcha" : null) },
  { vendor: "imperva", test: (p) => (/Incapsula incident ID|_Incapsula_Resource\?SWUDNSAI/i.test(p.html) ? "Imperva / Incapsula incident page" : null) },
  { vendor: "akamai", test: (p) => (p.status === 403 && /Access Denied/i.test(p.title + p.html.slice(0, 2000)) && /Reference #|errors\.edgesuite\.net/i.test(p.html) ? "Akamai Access Denied" : null) },
  { vendor: "aws-waf", test: (p) => ((p.status === 403 || p.status === 405) && /awswaf|aws-waf-token/i.test(p.html) ? "AWS WAF challenge" : null) },
  { vendor: "captcha", test: (p) => ((p.status === 403 || p.status === 429) && /g-recaptcha|h-captcha|hcaptcha\.com|recaptcha\/api\.js/i.test(p.html) ? "captcha on an error status" : null) },
  { vendor: "http-403", test: (p) => (p.status === 403 ? "HTTP 403" : null) },
  { vendor: "http-429", test: (p) => (p.status === 429 ? "HTTP 429 (rate limited)" : null) },
]

function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ""
  }
}

/** Classify a loaded page as a bot-protection block (vendor + evidence), or null when it looks normal. */
export function detectBlock(page: { url: string; status: number | null; title: string; html: string }): BlockInfo | null {
  for (const sig of BLOCK_SIGNATURES) {
    const evidence = sig.test(page)
    if (evidence) return { vendor: sig.vendor, evidence }
  }
  return null
}

/** Error thrown when a site serves a bot-protection page; code BLOCKED, never retried. */
export class BlockedError extends Error {
  code = "BLOCKED"
  constructor(public url: string, public block: BlockInfo) {
    super(`blocked by ${block.vendor} (${block.evidence}) at ${url} - not retried; cover this employer through another source`)
  }
}

/** Accept only absolute http(s) URLs. */
export function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s)
    return u.protocol === "http:" || u.protocol === "https:"
  } catch {
    return false
  }
}
