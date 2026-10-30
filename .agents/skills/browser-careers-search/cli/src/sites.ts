// Site registry (07-markets/<cc>/sites.json, or --sites <path>) and the three generic
// adapters that turn a declarative site config into postings:
//   json-api  - call the site's own JSON search endpoint directly (no browser)
//   intercept - open the search page in headless Chrome and read the JSON the page loads
//   dom       - open the search page and read the rendered job cards with CSS selectors
// No site-specific code: a new site is a new sites.json entry.

import { existsSync, readFileSync } from "fs"
import { dirname, join, resolve } from "path"
import { gotoPolite, newContext, type Browser, type Page } from "./browser.js"
import { clean, getPath, jsonFetch, parseDate } from "./helpers.js"
import type { Market, Matcher } from "./market.js"

export const STRATEGIES = ["json-api", "intercept", "dom"] as const
export type Strategy = (typeof STRATEGIES)[number]

export interface Pagination {
  /** `offset` fills {offset} with start + i*pageSize; `page` fills {page} with start + i. */
  kind: "offset" | "page"
  start?: number
  pageSize: number
  maxPages: number
  /** intercept/dom only: CSS selector of a "next page" / "load more" control to click instead of templated URLs. */
  next?: string
}

export interface FieldMap {
  /** Path to the array of postings in the JSON response. */
  list: string
  total?: string
  id: string
  title: string
  /** One path, or several joined with ", ". */
  location?: string | string[]
  date?: string
  /** Path to the posting URL (absolute or relative to urlBase)... */
  url?: string
  urlBase?: string
  /** ...or a template with {path} placeholders, e.g. "https://x.com/jobs/{id}". */
  urlTemplate?: string
  employmentType?: string
  department?: string
}

/** Field specs: "selector" (text), "selector@attr", "@attr" (card's own attribute), "" (card text). */
export interface DomMap {
  card: string
  title: string
  link?: string
  location?: string
  date?: string
  id?: string
  employmentType?: string
  /** Selector shown when a search has no results, so an empty page is not reported as a broken site. */
  empty?: string
}

/** Evidence that the employer supports work permits (same shape as ats-boards-search's employers.json). */
export interface Sponsor {
  source: string
  period?: string
  detail?: string
}

export interface Site {
  key: string
  name: string
  careersUrl: string
  strategy: Strategy
  enabled?: boolean
  request?: { url: string; method?: "GET" | "POST"; headers?: Record<string, string>; body?: unknown }
  pageUrl?: string
  match?: string
  map?: FieldMap
  dom?: DomMap
  pagination?: Pagination
  /** `server`: {query} is sent to the site. `client`: the site lists everything and titles are filtered locally. */
  query: "server" | "client"
  /** The request/page is already restricted to the market's country (trust it even when a row's location is vague). */
  inCountryOnly?: boolean
  tags?: string[]
  sponsor?: Sponsor | null
  robots?: string
  verified?: boolean
  notes?: string
}

export interface Posting {
  id: string
  title: string
  company: string
  location: string | null
  date: string | null
  url: string | null
  site: string
  strategy: Strategy
  employmentType: string | null
  department: string | null
  inCountry: boolean | null // null when no market is known
  sponsor: boolean
  tags: string[]
}

/** The workspace root: five levels above cli/src (.agents/skills/browser-careers-search/cli/src). */
export const WORKSPACE_ROOT = resolve(import.meta.dir, "..", "..", "..", "..", "..")

function siteError(message: string, code = "NO_SITES"): Error {
  return Object.assign(new Error(message), { code })
}

/** --sites wins, then BROWSER_CAREERS_SITES, then 07-markets/<cc>/sites.json. */
export function sitesPath(opts: { country?: string; sites?: string } = {}): string {
  if (opts.sites) return resolve(opts.sites)
  if (process.env.BROWSER_CAREERS_SITES) return resolve(process.env.BROWSER_CAREERS_SITES)
  if (opts.country) return join(WORKSPACE_ROOT, "07-markets", opts.country.trim().toLowerCase(), "sites.json")
  throw siteError("pass --country <cc> (reads 07-markets/<cc>/sites.json) or --sites <path>")
}

export interface SiteFile {
  path: string
  sites: Site[]
  /** The file's own market block, else the one in employers.json next to it; null when neither exists. */
  market: Market | null
}

/** Load and validate a sites file; throws with every problem listed. */
export function loadSiteFile(path: string): SiteFile {
  if (!existsSync(path)) throw siteError(`no sites file at ${path}: add sites with the career-site-onboarder agent, or pass --sites <path>`)
  const raw = JSON.parse(readFileSync(path, "utf8")) as { sites?: Site[]; market?: Market }
  let market: Market | null = raw.market?.country ? raw.market : null
  if (!market) {
    const sibling = join(dirname(path), "employers.json")
    if (existsSync(sibling)) {
      const reg = JSON.parse(readFileSync(sibling, "utf8")) as { market?: Market }
      if (reg.market?.country) market = reg.market
    }
  }
  return { path, sites: validateSites(raw.sites ?? []), market }
}

export function validateSites(sites: Site[]): Site[] {
  const problems: string[] = []
  const keys = new Set<string>()
  for (const s of sites) {
    const where = `site "${s.key ?? "?"}"`
    if (!s.key || !s.name || !s.careersUrl) problems.push(`${where}: key, name and careersUrl are required`)
    if (keys.has(s.key)) problems.push(`${where}: duplicate key`)
    keys.add(s.key)
    if (!(STRATEGIES as readonly string[]).includes(s.strategy)) problems.push(`${where}: strategy must be one of ${STRATEGIES.join(", ")}`)
    if (s.query !== "server" && s.query !== "client") problems.push(`${where}: query must be "server" or "client"`)
    if (s.strategy === "json-api" && !s.request?.url) problems.push(`${where}: json-api needs request.url`)
    if (s.strategy !== "json-api" && !s.pageUrl) problems.push(`${where}: ${s.strategy} needs pageUrl`)
    if (s.strategy === "intercept" && !s.match) problems.push(`${where}: intercept needs match (regex on the response URL)`)
    if (s.strategy !== "dom" && (s.map?.list === undefined || !s.map?.id || !s.map?.title)) problems.push(`${where}: map.list, map.id and map.title are required`)
    if (s.strategy !== "dom" && s.map && !s.map.url && !s.map.urlTemplate) problems.push(`${where}: map.url or map.urlTemplate is required`)
    if (s.strategy === "dom" && (!s.dom?.card || s.dom.title === undefined)) problems.push(`${where}: dom.card and dom.title are required`)
    if (s.match) {
      try {
        new RegExp(s.match)
      } catch {
        problems.push(`${where}: match is not a valid regex`)
      }
    }
  }
  if (problems.length) throw Object.assign(new Error(`sites.json is invalid: ${problems.join("; ")}`), { code: "BAD_SITES" })
  return sites
}

interface Vars {
  query: string
  offset: number
  page: number
  pageSize: number
}

/** Fill {query}/{offset}/{page}/{pageSize} in a URL (query is URL-encoded). */
export function fillUrl(template: string, v: Vars): string {
  return template
    .replace(/\{query\}/g, encodeURIComponent(v.query))
    .replace(/\{offset\}/g, String(v.offset))
    .replace(/\{page\}/g, String(v.page))
    .replace(/\{pageSize\}/g, String(v.pageSize))
}

/** Fill placeholders in a JSON body; a string that is exactly "{offset}" etc. becomes a number. */
export function fillBody(body: unknown, v: Vars): unknown {
  if (typeof body === "string") {
    const exact = body.match(/^\{(offset|page|pageSize)\}$/)
    if (exact) return v[exact[1] as "offset" | "page" | "pageSize"]
    return body
      .replace(/\{query\}/g, v.query)
      .replace(/\{offset\}/g, String(v.offset))
      .replace(/\{page\}/g, String(v.page))
      .replace(/\{pageSize\}/g, String(v.pageSize))
  }
  if (Array.isArray(body)) return body.map((x) => fillBody(x, v))
  if (body && typeof body === "object") {
    return Object.fromEntries(Object.entries(body as Record<string, unknown>).map(([k, x]) => [k, fillBody(x, v)]))
  }
  return body
}

function pageVars(site: Site, i: number, query: string): Vars {
  const p = site.pagination ?? { kind: "offset", pageSize: 0, maxPages: 1 }
  const start = p.start ?? (p.kind === "page" ? 1 : 0)
  return {
    query,
    offset: p.kind === "offset" ? start + i * p.pageSize : i * p.pageSize,
    page: p.kind === "page" ? start + i : i + 1,
    pageSize: p.pageSize,
  }
}

function resolveUrl(value: string | null, base: string): string | null {
  if (!value) return null
  try {
    return new URL(value, base).toString()
  } catch {
    return null
  }
}

/** Map one JSON item to a posting with the site's field map. */
export function mapItem(site: Site, item: unknown, mk: Matcher | null): Posting | null {
  const m = site.map!
  const rawId = clean(getPath(item, m.id))
  const title = clean(getPath(item, m.title))
  if (!rawId || !title) return null
  const locPaths = m.location === undefined ? [] : Array.isArray(m.location) ? m.location : [m.location]
  const location =
    clean(
      [...new Set(locPaths.map((p) => clean(getPath(item, p))).filter(Boolean))].join(", "),
    ) ?? null
  let url: string | null = null
  if (m.urlTemplate) {
    url = m.urlTemplate.replace(/\{([^}]+)\}/g, (_, p: string) => encodeURI(String(getPath(item, p) ?? "")))
  } else if (m.url) {
    url = resolveUrl(clean(getPath(item, m.url)), m.urlBase ?? site.careersUrl)
  }
  return {
    id: `${site.key}:${rawId}`,
    title,
    company: site.name,
    location,
    date: m.date ? parseDate(getPath(item, m.date)) : null,
    url,
    site: site.key,
    strategy: site.strategy,
    employmentType: m.employmentType ? clean(getPath(item, m.employmentType)) : null,
    department: m.department ? clean(getPath(item, m.department)) : null,
    inCountry: inCountry(site, location, mk),
    sponsor: !!site.sponsor,
    tags: site.tags ?? [],
  }
}

function inCountry(site: Site, location: string | null, m: Matcher | null): boolean | null {
  if (site.inCountryOnly) return true
  return m ? m.text(location) : null
}

function itemsFrom(site: Site, json: unknown): unknown[] {
  const list = getPath(json, site.map!.list)
  return Array.isArray(list) ? list : []
}

function totalFrom(site: Site, json: unknown): number | null {
  if (!site.map?.total) return null
  const t = Number(getPath(json, site.map.total))
  return Number.isFinite(t) ? t : null
}

async function listJsonApi(site: Site, query: string, m: Matcher | null): Promise<Posting[]> {
  const req = site.request!
  const p = site.pagination ?? { kind: "offset" as const, pageSize: 0, maxPages: 1 }
  const out: Posting[] = []
  for (let i = 0; i < p.maxPages; i++) {
    const v = pageVars(site, i, query)
    const init: RequestInit = { method: req.method ?? "GET", headers: { ...(req.headers ?? {}) } }
    if (req.body !== undefined) {
      init.body = JSON.stringify(fillBody(req.body, v))
      ;(init.headers as Record<string, string>)["Content-Type"] ??= "application/json"
    }
    const json = await jsonFetch(fillUrl(req.url, v), init)
    const items = itemsFrom(site, json)
    for (const it of items) {
      const posting = mapItem(site, it, m)
      if (posting) out.push(posting)
    }
    const total = totalFrom(site, json)
    if (items.length === 0 || (p.pageSize && items.length < p.pageSize) || (total !== null && v.offset + items.length >= total)) break
    if (!req.url.match(/\{(offset|page)\}/) && !JSON.stringify(req.body ?? "").match(/\{(offset|page)\}/)) break
  }
  return out
}

/** Collect JSON bodies of responses whose URL matches `re` while `action` runs. */
async function collectJson(page: Page, re: RegExp, action: () => Promise<unknown>): Promise<unknown[]> {
  const pending: Array<Promise<unknown>> = []
  const onResponse = (r: import("playwright-core").Response) => {
    if (re.test(r.url()) && r.status() >= 200 && r.status() < 300) pending.push(r.json().catch(() => null))
  }
  page.on("response", onResponse)
  try {
    await action()
    if (pending.length === 0) {
      await page.waitForResponse((r) => re.test(r.url()), { timeout: 10000 }).catch(() => null)
      await page.waitForTimeout(500)
    }
    return (await Promise.all(pending)).filter((x) => x !== null)
  } finally {
    page.off("response", onResponse)
  }
}

async function listIntercept(site: Site, page: Page, query: string, m: Matcher | null): Promise<Posting[]> {
  const re = new RegExp(site.match!)
  const p = site.pagination ?? { kind: "offset" as const, pageSize: 0, maxPages: 1 }
  const templated = /\{(offset|page)\}/.test(site.pageUrl!)
  const out = new Map<string, Posting>()
  for (let i = 0; i < p.maxPages; i++) {
    const v = pageVars(site, i, query)
    const bodies = await collectJson(page, re, async () => {
      if (i === 0 || templated) await gotoPolite(page, fillUrl(site.pageUrl!, v))
      else await page.click(p.next!, { timeout: 10000 })
      if (i > 0 && !templated) await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => null)
    })
    let added = 0
    for (const json of bodies) {
      for (const it of itemsFrom(site, json)) {
        const posting = mapItem(site, it, m)
        if (posting && !out.has(posting.id)) {
          out.set(posting.id, posting)
          added++
        }
      }
    }
    if (added === 0) break
    if (!templated && !(p.next && (await page.$(p.next)))) break
  }
  return [...out.values()]
}

interface DomRow {
  title: string | null
  link: string | null
  location: string | null
  date: string | null
  id: string | null
  employmentType: string | null
}

/** Runs in the browser: read one field spec relative to a card element. */
function extractCards(cards: Element[], spec: DomMap): DomRow[] {
  const read = (el: Element, s: string | undefined): string | null => {
    if (s === undefined) return null
    let sel = s
    let attr: string | null = null
    const at = s.lastIndexOf("@")
    if (at >= 0) {
      sel = s.slice(0, at).trim()
      attr = s.slice(at + 1).trim()
    }
    const target = sel ? el.querySelector(sel) : el
    if (!target) return null
    if (attr === "href" && target instanceof HTMLAnchorElement) return target.href
    if (attr) return target.getAttribute(attr)
    return (target as HTMLElement).innerText ?? target.textContent
  }
  return cards.map((el) => {
    let link = spec.link !== undefined ? read(el, spec.link) : null
    if (link === null) {
      const a = el instanceof HTMLAnchorElement ? el : el.querySelector("a[href]")
      link = a instanceof HTMLAnchorElement ? a.href : null
    }
    return {
      title: read(el, spec.title),
      link,
      location: read(el, spec.location),
      date: read(el, spec.date),
      id: read(el, spec.id),
      employmentType: read(el, spec.employmentType),
    }
  })
}

export function domRowToPosting(site: Site, row: DomRow, pageUrl: string, m: Matcher | null): Posting | null {
  const title = clean(row.title)
  const url = resolveUrl(clean(row.link), pageUrl)
  const rawId = clean(row.id) ?? (url ? new URL(url).pathname.replace(/\/+$/, "").split("/").pop() + (new URL(url).search || "") : null)
  if (!title || !rawId) return null
  const location = clean(row.location)
  return {
    id: `${site.key}:${rawId}`,
    title,
    company: site.name,
    location,
    date: parseDate(clean(row.date)),
    url,
    site: site.key,
    strategy: "dom",
    employmentType: clean(row.employmentType),
    department: null,
    inCountry: inCountry(site, location, m),
    sponsor: !!site.sponsor,
    tags: site.tags ?? [],
  }
}

async function listDom(site: Site, page: Page, query: string, m: Matcher | null): Promise<Posting[]> {
  const spec = site.dom!
  const p = site.pagination ?? { kind: "page" as const, pageSize: 0, maxPages: 1 }
  const templated = /\{(offset|page)\}/.test(site.pageUrl!)
  const out = new Map<string, Posting>()
  for (let i = 0; i < p.maxPages; i++) {
    const v = pageVars(site, i, query)
    if (i === 0 || templated) await gotoPolite(page, fillUrl(site.pageUrl!, v))
    else {
      await page.click(p.next!, { timeout: 10000 })
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => null)
    }
    const found = await page
      .waitForSelector(spec.empty ? `${spec.card}, ${spec.empty}` : spec.card, { timeout: 20000 })
      .catch(() => null)
    if (!found) {
      if (i === 0) throw new Error(`no job cards matched "${spec.card}" on ${page.url()} - the site layout may have changed`)
      break
    }
    const rows = await page.$$eval(spec.card, extractCards, spec)
    let added = 0
    for (const row of rows) {
      const posting = domRowToPosting(site, row, page.url(), m)
      if (posting && !out.has(posting.id)) {
        out.set(posting.id, posting)
        added++
      }
    }
    if (added === 0) break
    if (!templated && !(p.next && (await page.$(p.next)))) break
  }
  return [...out.values()]
}

/** True when the site needs a browser (intercept or dom). */
export function needsBrowser(site: Site): boolean {
  return site.strategy !== "json-api"
}

/** List one site's postings for one query (no filtering beyond what the site does server-side). */
export async function listSite(site: Site, query: string, browser: Browser | null, m: Matcher | null): Promise<Posting[]> {
  if (site.strategy === "json-api") return listJsonApi(site, query, m)
  if (!browser) throw new Error(`${site.key} needs a browser`)
  const ctx = await newContext(browser)
  try {
    const page = await ctx.newPage()
    return site.strategy === "intercept" ? await listIntercept(site, page, query, m) : await listDom(site, page, query, m)
  } finally {
    await ctx.close()
  }
}
