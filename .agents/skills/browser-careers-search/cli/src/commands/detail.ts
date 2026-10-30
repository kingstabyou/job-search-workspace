import { mkdirSync, writeFileSync } from "fs"
import { join } from "path"
import { gotoPolite, launchBrowser, newContext, type Browser, type Page } from "../browser.js"
import { BlockedError, clean, htmlToText, isHttpUrl, looksNonPermanent, parseDate, permitMentions, writeError } from "../helpers.js"
import type { Matcher } from "../market.js"

export interface DetailOpts {
  urls: string[]
  outDir?: string
  format: "json" | "plain"
  /** The market to judge inCountry against; null leaves inCountry null. */
  matcher: Matcher | null
}

export interface Detail {
  url: string
  finalUrl: string
  status: number | null
  source: "json-ld" | "page-text"
  title: string | null
  company: string | null
  location: string | null
  date: string | null
  validThrough: string | null
  employmentType: string | null
  inCountry: boolean | null
  nonPermanent: boolean
  permitMentions: string[]
  description: string | null
  descriptionChars: number
  file?: string
}

type Json = Record<string, unknown>

/** Find a schema.org JobPosting in JSON-LD blocks (top level, arrays or @graph). */
export function findJobPosting(blocks: unknown[]): Json | null {
  const stack = [...blocks]
  while (stack.length) {
    const b = stack.shift()
    if (!b || typeof b !== "object") continue
    if (Array.isArray(b)) {
      stack.push(...b)
      continue
    }
    const o = b as Json
    const t = o["@type"]
    if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return o
    if (o["@graph"]) stack.push(o["@graph"])
  }
  return null
}

function ldLocation(loc: unknown): string | null {
  const one = (l: unknown): string | null => {
    if (!l || typeof l !== "object") return clean(l)
    const a = ((l as Json).address ?? l) as Json
    if (typeof a === "string") return clean(a)
    return clean([a.addressLocality, a.addressRegion, a.addressCountry && typeof a.addressCountry === "object" ? (a.addressCountry as Json).name : a.addressCountry].filter(Boolean).join(", "))
  }
  if (Array.isArray(loc)) return clean([...new Set(loc.map(one).filter(Boolean))].join("; "))
  return one(loc)
}

export function fromJsonLd(jp: Json, m: Matcher | null = null): Omit<Detail, "url" | "finalUrl" | "status" | "file"> {
  const description = htmlToText(typeof jp.description === "string" ? jp.description : null)
  const org = jp.hiringOrganization
  const employmentType = Array.isArray(jp.employmentType) ? jp.employmentType.join(", ") : clean(jp.employmentType)
  const remote = jp.jobLocationType === "TELECOMMUTE" ? "Remote" : null
  const applicant = ldLocation(jp.applicantLocationRequirements)
  const location = clean([ldLocation(jp.jobLocation), remote, applicant].filter(Boolean).join("; "))
  return {
    source: "json-ld",
    title: clean(jp.title),
    company: org && typeof org === "object" ? clean((org as Json).name) : clean(org),
    location,
    date: parseDate(jp.datePosted),
    validThrough: parseDate(jp.validThrough),
    employmentType,
    inCountry: location && m ? m.text(location) : null,
    nonPermanent: looksNonPermanent(employmentType) || looksNonPermanent(clean(jp.title)),
    permitMentions: permitMentions(description),
    description,
    descriptionChars: description?.length ?? 0,
  }
}

/** Render one posting page and extract it: JSON-LD JobPosting first, else the main text. */
export async function readPosting(page: Page, url: string, m: Matcher | null = null): Promise<Detail> {
  const status = await gotoPolite(page, url)
  const ld = await page.$$eval('script[type="application/ld+json"]', (els) =>
    els.map((e) => {
      try {
        return JSON.parse(e.textContent ?? "null")
      } catch {
        return null
      }
    }),
  )
  const jp = findJobPosting(ld)
  if (jp) return { url, finalUrl: page.url(), status, ...fromJsonLd(jp, m) }

  const { title, text } = await page.evaluate(() => {
    const pick =
      document.querySelector("main") ??
      document.querySelector("article") ??
      document.querySelector('[class*="job-description" i], [class*="jobdescription" i], [id*="description" i]') ??
      document.body
    const h1 = (document.querySelector("h1")?.textContent ?? "").replace(/^\s*title:\s*/i, "").trim()
    const og = document.querySelector('meta[property="og:title"]')?.getAttribute("content") ?? ""
    // Some sites use a generic h1 ("Job details"); fall back to og:title, then the document title.
    const generic = h1.length < 4 || /^(job )?details?$|^job description$|^careers?$/i.test(h1)
    return { title: (generic ? og || document.title : h1).trim(), text: (pick as HTMLElement).innerText ?? "" }
  })
  const description = clean(text) ? text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : null
  return {
    url,
    finalUrl: page.url(),
    status,
    source: "page-text",
    title: clean(title),
    company: null,
    location: null,
    date: null,
    validThrough: null,
    employmentType: null,
    inCountry: null,
    nonPermanent: looksNonPermanent(clean(title)),
    permitMentions: permitMentions(description),
    description,
    descriptionChars: description?.length ?? 0,
  }
}

export function detailToText(d: Detail): string {
  return [
    `URL: ${d.finalUrl}`,
    `Title: ${d.title ?? "-"}`,
    `Company: ${d.company ?? "-"}`,
    `Location: ${d.location ?? "-"}`,
    `Posted: ${d.date ?? "-"}  Valid through: ${d.validThrough ?? "-"}`,
    `Employment type: ${d.employmentType ?? "-"}`,
    `Extracted from: ${d.source}`,
    "",
    d.description ?? "(no description text found)",
  ].join("\n")
}

function fileNameFor(url: string, i: number): string {
  const u = new URL(url)
  const slug = (u.host + u.pathname).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(-80)
  return `${String(i + 1).padStart(3, "0")}-${slug}.txt`
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const bad = opts.urls.find((u) => !isHttpUrl(u))
  if (bad) {
    writeError(`not an http(s) URL: "${bad}"`, "BAD_URL")
    return 1
  }
  if (opts.urls.length > 1 && !opts.outDir) {
    writeError("several URLs need --out-dir <dir> (full texts go to files, a summary to stdout)", "BAD_ARG")
    return 1
  }
  let browser: Browser | null = null
  try {
    browser = await launchBrowser()
    const ctx = await newContext(browser)
    const page = await ctx.newPage()
    if (opts.outDir) mkdirSync(opts.outDir, { recursive: true })
    const results: Array<Detail | { url: string; error: string; code: string }> = []
    for (const [i, url] of opts.urls.entries()) {
      try {
        const d = await readPosting(page, url, opts.matcher)
        if (opts.outDir) {
          d.file = join(opts.outDir, fileNameFor(url, i))
          writeFileSync(d.file, detailToText(d), "utf8")
        }
        results.push(d)
      } catch (e) {
        results.push({ url, error: (e instanceof Error ? e.message : String(e)).split("\n")[0], code: e instanceof BlockedError ? "BLOCKED" : "FETCH_FAILED" })
      }
    }
    if (opts.outDir) {
      // Summary only: the descriptions are in the files, for the posting-screener agent to read.
      const summary = results.map((r) => ("error" in r ? r : { ...r, description: undefined }))
      process.stdout.write(JSON.stringify({ meta: { count: results.length, outDir: opts.outDir }, results: summary }, null, 2) + "\n")
      return 0
    }
    const r = results[0]
    if ("error" in r) {
      writeError(r.error, r.code)
      return 1
    }
    if (opts.format === "plain") {
      process.stdout.write(detailToText(r) + (r.permitMentions.length ? `\n\nWork-authorization mentions:\n- ${r.permitMentions.join("\n- ")}` : "") + "\n")
    } else {
      process.stdout.write(JSON.stringify(r, null, 2) + "\n")
    }
    return 0
  } catch (e) {
    const err = e as Error & { code?: string }
    writeError(err.message.split("\n")[0], err.code ?? "DETAIL_FAILED")
    return 1
  } finally {
    if (browser) await browser.close()
  }
}
