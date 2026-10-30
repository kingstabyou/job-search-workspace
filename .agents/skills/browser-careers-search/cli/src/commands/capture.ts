// Recon for a new career site: load a search page in headless Chrome and record
// what a site config needs - the JSON responses the page loads (bodies saved to
// files, arrays of job-like objects pre-ranked), repeated job-card DOM structures,
// job-like links, any JSON-LD JobPosting, known ATS hosts, and robots.txt.
// The bundle is meant to be read by the careers-recon agent (Haiku), not pasted
// into the main session; stdout carries only a compact summary.

import { mkdirSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { gotoPolite, launchBrowser, newContext, pageBlock, type Browser } from "../browser.js"
import { checkRobots, isHttpUrl, writeError } from "../helpers.js"

export interface CaptureOpts {
  url: string
  outDir?: string
  waitMs: number
  click?: string
  scroll: boolean
}

export const ATS_PATTERNS: Array<[string, RegExp]> = [
  ["greenhouse", /greenhouse\.io/i],
  ["lever", /lever\.co/i],
  ["ashby", /ashbyhq\.com/i],
  ["workday", /myworkdayjobs\.com|myworkdaysite\.com|wd\d+\.myworkday/i],
  ["smartrecruiters", /smartrecruiters\.com/i],
  ["icims", /icims\.com/i],
  ["taleo", /taleo\.net/i],
  ["successfactors", /successfactors\.(com|eu)|sapsf\.(com|eu)|jobs\.sap\.com/i],
  ["phenom", /phenompeople\.com|phenom\.com/i],
  ["avature", /avature\.net/i],
  ["njoyn", /njoyn\.com/i],
  ["eightfold", /eightfold\.ai/i],
  ["oracle-hcm", /oraclecloud\.com\/hcmRestApi|oraclecloud\.com\/hcmUI\/CandidateExperience/i],
  ["jobvite", /jobvite\.com/i],
  ["workable", /workable\.com/i],
  ["dayforce", /dayforcehcm\.com/i],
  ["ukg", /ultipro\.com|ukg\.net/i],
  ["bamboohr", /bamboohr\.com/i],
  ["teamtailor", /teamtailor\.com/i],
]

export function atsHints(urls: string[]): Array<{ ats: string; example: string }> {
  const out = new Map<string, string>()
  for (const u of urls) {
    for (const [name, re] of ATS_PATTERNS) if (re.test(u) && !out.has(name)) out.set(name, u)
  }
  return [...out.entries()].map(([ats, example]) => ({ ats, example: example.slice(0, 200) }))
}

export interface ArrayCandidate {
  path: string
  length: number
  keys: string[]
  score: number
}

/** Find arrays of objects in a JSON body and score how much they look like job postings. */
export function findJobArrays(json: unknown, maxDepth = 7): ArrayCandidate[] {
  const out: ArrayCandidate[] = []
  const walk = (v: unknown, path: string, depth: number) => {
    if (depth > maxDepth || v === null || typeof v !== "object") return
    if (Array.isArray(v)) {
      const objs = v.filter((x) => x && typeof x === "object" && !Array.isArray(x)) as Array<Record<string, unknown>>
      if (objs.length >= 1) {
        const keys = [...new Set(objs.slice(0, 5).flatMap((o) => Object.keys(o)))].slice(0, 40)
        const has = (re: RegExp) => keys.some((k) => re.test(k))
        // A job list needs a title-like key plus at least one other posting-like key
        // (cookie and tag lists also have "name", but nothing else).
        let score = 0
        const support =
          (has(/location|city|country|region|state/i) ? 2 : 0) +
          (has(/^id$|_id$|Id$|req|requisition|jobid|job_?code/i) ? 2 : 0) +
          (has(/date|posted|published|created|updated/i) ? 1 : 0) +
          (has(/url|path|link|slug/i) ? 1 : 0)
        if (has(/title|jobtitle|posting_?name|^name$/i) && support > 0) score = 3 + support
        score += Math.min(3, Math.log10(objs.length + 1) * 2)
        out.push({ path, length: v.length, keys, score: Math.round(score * 10) / 10 })
        walk(objs[0], path ? `${path}.0` : "0", depth + 1)
      }
      return
    }
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, path ? `${path}.${k}` : k, depth + 1)
  }
  walk(json, "", 0)
  return out.filter((c) => c.score >= 3).sort((a, b) => b.score - a.score).slice(0, 5)
}

interface CardCandidate {
  selector: string
  count: number
  withJobLinks: number
  sample: string[]
}

function stamp(): string {
  return new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14)
}

export async function runCapture(opts: CaptureOpts): Promise<number> {
  if (!isHttpUrl(opts.url)) {
    writeError(`not an http(s) URL: "${opts.url}"`, "BAD_URL")
    return 1
  }
  const host = new URL(opts.url).host
  const outDir = opts.outDir ?? join(tmpdir(), "browser-careers-capture", `${host.replace(/[^a-z0-9.-]/gi, "_")}-${stamp()}`)
  mkdirSync(join(outDir, "responses"), { recursive: true })
  let browser: Browser | null = null
  try {
    const robots = await checkRobots(opts.url)
    browser = await launchBrowser()
    const ctx = await newContext(browser)
    const page = await ctx.newPage()
    const requestUrls: string[] = []
    const responses: Array<Record<string, unknown>> = []
    const pending: Array<Promise<void>> = []
    page.on("request", (r) => requestUrls.push(r.url()))
    page.on("response", (r) => {
      const ct = r.headers()["content-type"] ?? ""
      const type = r.request().resourceType()
      if (!/json/i.test(ct) && !(type === "xhr" || type === "fetch")) return
      pending.push(
        (async () => {
          let text: string
          try {
            text = await r.text()
          } catch {
            return
          }
          if (text.length > 3_000_000) return
          let json: unknown
          try {
            json = JSON.parse(text)
          } catch {
            return
          }
          const n = responses.length + 1
          const file = join("responses", `${String(n).padStart(3, "0")}.json`)
          writeFileSync(join(outDir, file), JSON.stringify(json, null, 1), "utf8")
          const req = r.request()
          responses.push({
            n,
            url: r.url(),
            method: req.method(),
            status: r.status(),
            contentType: ct,
            bytes: text.length,
            postData: req.postData()?.slice(0, 4000) ?? null,
            requestHeaders: Object.fromEntries(
              Object.entries(req.headers()).filter(([k]) => /^(content-type|accept|x-|authorization$)/i.test(k)).map(([k, v]) => [k, k === "authorization" ? "(present)" : v]),
            ),
            file,
            arrays: findJobArrays(json),
          })
        })(),
      )
    })

    const status = await gotoPolite(page, opts.url, 45000, false)
    if (opts.click) {
      await page.click(opts.click, { timeout: 10000 }).catch((e) => process.stderr.write(`click failed: ${String(e).split("\n")[0]}\n`))
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => null)
    }
    if (opts.scroll) {
      for (let i = 0; i < 5; i++) {
        await page.mouse.wheel(0, 4000)
        await page.waitForTimeout(700)
      }
    }
    await page.waitForTimeout(opts.waitMs)
    await Promise.all(pending)
    // Recorded, not thrown: the bundle is still evidence of what the site served.
    const blocked = await pageBlock(page, status)

    const dom = await page.evaluate(() => {
      const JOB_HREF = /job|career|posting|requisition|position|opening|vacanc|emploi|offre|req=|jobid/i
      const anchors = [...document.querySelectorAll("a[href]")] as HTMLAnchorElement[]
      const jobLinks = anchors
        .map((a) => ({ text: (a.innerText || a.textContent || "").replace(/\s+/g, " ").trim(), href: a.href }))
        .filter((l) => l.text.length >= 5 && l.text.length <= 160 && JOB_HREF.test(l.href))
      const iframes = [...document.querySelectorAll("iframe[src]")].map((f) => (f as HTMLIFrameElement).src)
      const sigOf = (el: Element) => {
        const cls = [...el.classList].filter((c) => !/\d{3,}/.test(c)).slice(0, 2)
        return el.tagName.toLowerCase() + cls.map((c) => "." + CSS.escape(c)).join("")
      }
      const counts = new Map<string, number>()
      for (const a of anchors) {
        if (!JOB_HREF.test(a.href)) continue
        let el: Element | null = a
        for (let depth = 0; el && depth < 6; depth++, el = el.parentElement) {
          const parent: Element | null = el.parentElement
          if (!parent) break
          const sig = sigOf(el)
          const siblings = [...parent.children].filter((c) => sigOf(c) === sig).length
          if (siblings >= 3 && (el.classList.length > 0 || ["li", "tr", "article"].includes(el.tagName.toLowerCase()))) {
            counts.set(sig, (counts.get(sig) ?? 0) + 1)
            break
          }
        }
      }
      const cards = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([selector, withJobLinks]) => {
          const els = [...document.querySelectorAll(selector)] as HTMLElement[]
          return {
            selector,
            count: els.length,
            withJobLinks,
            sample: els.slice(0, 3).map((e) => (e.innerText || "").replace(/\s+/g, " ").trim().slice(0, 240)),
            sampleHtml: els[0]?.outerHTML.slice(0, 1500) ?? "",
          }
        })
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? "")
      return { title: document.title, text: document.body?.innerText ?? "", jobLinks, iframes, cards, ld, anchorsAll: anchors.map((a) => a.href) }
    })

    writeFileSync(join(outDir, "page.txt"), dom.text.slice(0, 150_000), "utf8")
    writeFileSync(join(outDir, "links.json"), JSON.stringify(dom.jobLinks.slice(0, 500), null, 1), "utf8")
    const jsonLdJobPostings = dom.ld.filter((s) => /"JobPosting"/.test(s)).length
    const cardCandidates: CardCandidate[] = dom.cards
    const summary = {
      url: opts.url,
      finalUrl: page.url(),
      status,
      title: dom.title,
      capturedAt: new Date().toISOString(),
      robots,
      blocked,
      atsHints: atsHints([page.url(), ...requestUrls, ...dom.anchorsAll, ...dom.iframes]),
      iframes: dom.iframes.slice(0, 10),
      jsonLdJobPostings,
      responses: responses.sort((a, b) => (a.n as number) - (b.n as number)),
      cardCandidates: dom.cards,
      jobLinksCount: dom.jobLinks.length,
      jobLinksSample: dom.jobLinks.slice(0, 15),
      files: { pageText: "page.txt", links: "links.json", responses: "responses/" },
    }
    writeFileSync(join(outDir, "capture.json"), JSON.stringify(summary, null, 2), "utf8")

    // Compact stdout: enough for the session to decide what to delegate, not the bundle itself.
    const topArrays = responses
      .flatMap((r) => (r.arrays as ArrayCandidate[]).map((a) => ({ n: r.n, url: String(r.url).slice(0, 160), method: r.method, path: a.path, length: a.length, score: a.score })))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
    process.stdout.write(
      JSON.stringify(
        {
          outDir,
          finalUrl: summary.finalUrl,
          status,
          robots,
          blocked,
          atsHints: summary.atsHints,
          jsonResponses: responses.length,
          topArrays,
          cardCandidates: cardCandidates.map((c) => ({ selector: c.selector, count: c.count, withJobLinks: c.withJobLinks, first: c.sample[0]?.slice(0, 120) })),
          jobLinksCount: dom.jobLinks.length,
          jsonLdJobPostings,
        },
        null,
        2,
      ) + "\n",
    )
    return 0
  } catch (e) {
    const err = e as Error & { code?: string }
    writeError(err.message.split("\n")[0], err.code ?? "CAPTURE_FAILED")
    return 1
  } finally {
    if (browser) await browser.close()
  }
}
