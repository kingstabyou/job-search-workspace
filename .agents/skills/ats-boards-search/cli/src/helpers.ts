// Shared helpers: polite JSON fetching, HTML-to-text, date normalisation and
// posting-text checks for the ATS adapters in ats.ts. Country matching is in market.ts.

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

const UA = "Mozilla/5.0 (compatible; ats-boards-cli/1.0)"

/**
 * Fetch JSON with exponential backoff on 429/5xx. Returns null on 404 (board
 * or posting does not exist). Throws on other failures.
 */
export async function jsonFetch<T = unknown>(url: string, init: RequestInit = {}): Promise<T | null> {
  const text = await textFetch(url, { ...init, headers: { Accept: "application/json", ...(init.headers as Record<string, string> | undefined) } })
  if (text === null) return null
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`Response was not JSON (${url})`)
  }
}

/** Fetch a response body as text, with the same retries as jsonFetch. Returns null on 404/410. */
export async function textFetch(url: string, init: RequestInit = {}): Promise<string | null> {
  const maxRetries = 5
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      ...init,
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en;q=0.9",
        ...(init.headers as Record<string, string> | undefined),
      },
      redirect: "follow",
      signal: AbortSignal.timeout(30000),
    })
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) throw new Error(`Request failed: ${response.status} ${response.statusText} (${url})`)
      const jitter = Math.floor(Math.random() * 400)
      await new Promise((r) => setTimeout(r, delay + jitter))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (response.status === 404 || response.status === 410) return null
    if (!response.ok) throw new Error(`Request failed: ${response.status} ${response.statusText} (${url})`)
    return await response.text()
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

/** HTML (possibly entity-escaped, as Greenhouse returns it) to readable text with paragraph breaks. */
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
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  return s || null
}

/** Normalise an ISO timestamp or epoch-ms value to YYYY-MM-DD. */
export function toIsoDate(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null
  const d = typeof value === "number" ? new Date(value) : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

/** Workday "Posted Today" / "Posted Yesterday" / "Posted 18 Days Ago" / "Posted 30+ Days Ago" to a date. */
export function workdayPostedToDate(text: string | null | undefined, today = new Date()): string | null {
  if (!text) return null
  const t = text.toLowerCase()
  let days: number | null = null
  if (t.includes("today")) days = 0
  else if (t.includes("yesterday")) days = 1
  else {
    const m = t.match(/(\d+)\+?\s*days?\s*ago/)
    if (m) days = parseInt(m[1], 10) + (t.includes("+") ? 1 : 0)
  }
  if (days === null) return null
  return new Date(today.getTime() - days * 86400000).toISOString().slice(0, 10)
}

export function withinDays(date: string | null, days: number | undefined, today = new Date()): boolean {
  if (!days || !date) return true
  const cutoff = new Date(today.getTime() - days * 86400000).toISOString().slice(0, 10)
  return date >= cutoff
}

/**
 * Coarse window for rows that only carry a requisition month ("YYYY-MM", Njoyn). A
 * requisition can be posted after the month it was opened, so allow one extra month:
 * keep it unless it was opened more than a month before the window starts.
 */
export function withinRequisitionWindow(month: string | undefined, days: number | undefined, today = new Date()): boolean {
  if (!days || !month) return true
  const cutoff = new Date(today.getTime() - days * 86400000)
  const earliest = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() - 1, 1)).toISOString().slice(0, 7)
  return month >= earliest
}

/**
 * Title query: comma-separated alternatives, each a set of words that must all
 * appear in the title (case-insensitive). "software engineer, backend developer"
 * matches either phrase's words.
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

const CONTRACT_RE = /\b(contract|contractor|temporary|temp|fixed[- ]term|freelance|intern(ship)?|co-?op|seasonal|part[- ]time)\b/i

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
