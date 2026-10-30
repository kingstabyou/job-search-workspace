import { launchBrowser, type Browser } from "../browser.js"
import { BlockedError, looksNonPermanent, mapLimit, titleMatches, withinDays, writeError } from "../helpers.js"
import { makeMatcher } from "../market.js"
import { listSite, loadSiteFile, needsBrowser, type Posting, type Site } from "../sites.js"

export interface SearchOpts {
  sitesPath: string
  query?: string
  location?: string
  site?: string
  tag?: string
  jobage?: number
  includeContract: boolean
  includeDisabled: boolean
  sponsorOnly?: boolean
  limit?: number
  concurrency: number
  format: "json" | "table" | "plain"
}

export function selectSites(all: Site[], opts: Pick<SearchOpts, "site" | "tag" | "includeDisabled"> & { sponsorOnly?: boolean }): Site[] {
  const names = opts.site?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
  const tags = opts.tag?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
  return all.filter((s) => {
    // Naming a site explicitly runs it even when disabled (that is how a new config is tested).
    if (names) return names.some((n) => s.key.toLowerCase() === n || s.name.toLowerCase().includes(n))
    if (s.enabled === false && !opts.includeDisabled) return false
    if (opts.sponsorOnly && !s.sponsor) return false
    if (tags && !tags.some((t) => (s.tags ?? []).map((x) => x.toLowerCase()).includes(t))) return false
    return true
  })
}

export function filterPostings(postings: Posting[], opts: Pick<SearchOpts, "query" | "location" | "jobage" | "includeContract">): Posting[] {
  const loc = opts.location?.toLowerCase()
  return postings.filter((p) => {
    if (p.inCountry !== true) return false
    if (!titleMatches(p.title, opts.query)) return false
    if (loc && !(p.location ?? "").toLowerCase().includes(loc)) return false
    if (!withinDays(p.date, opts.jobage)) return false
    if (!opts.includeContract && (looksNonPermanent(p.employmentType) || looksNonPermanent(p.title))) return false
    return true
  })
}

function renderTable(rows: Posting[]): string {
  if (rows.length === 0) return "No results."
  const header = "COMPANY".padEnd(18) + " " + "TITLE".padEnd(46) + " " + "LOCATION".padEnd(28) + " SPON DATE"
  const lines = rows.map((p) =>
    [
      p.company.slice(0, 18).padEnd(18),
      p.title.slice(0, 46).padEnd(46),
      (p.location ?? "-").slice(0, 28).padEnd(28),
      (p.sponsor ? "yes" : "-").padEnd(4),
      p.date ?? "-",
    ].join(" "),
  )
  return [header, "-".repeat(header.length), ...lines].join("\n")
}

function renderPlain(rows: Posting[]): string {
  if (rows.length === 0) return "No results."
  return rows
    .map((p) => [`${p.title} - ${p.company}`, `  ${p.location ?? "location unknown"} | ${p.date ?? "date unknown"}${p.sponsor ? " | sponsorship evidence" : ""}`, `  ${p.url ?? "-"}`, `  id: ${p.id}`].join("\n"))
    .join("\n\n")
}

/** Query alternatives a server-side site is searched with (max 4); client-side sites list once. */
export function queriesFor(site: Site, query: string | undefined): string[] {
  if (site.query === "client") return [""]
  const alts = (query ?? "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 4)
  return alts.length ? alts : [""]
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  let browser: Browser | null = null
  try {
    const file = loadSiteFile(opts.sitesPath)
    if (!file.market) {
      writeError(
        `${opts.sitesPath} has no market block and there is no employers.json beside it: add "market": {"country": "<CC>", ...} (see SKILL.md)`,
        "NO_MARKET",
      )
      return 1
    }
    const m = makeMatcher(file.market)
    const sites = selectSites(file.sites, opts)
    if (sites.length === 0) {
      writeError("no sites match --site/--tag/--sponsor (disabled sites only run when named with --site)", "NO_SITES")
      return 1
    }
    if (sites.some(needsBrowser)) browser = await launchBrowser()
    const failed: Array<{ site: string; error: string; blocked?: string }> = []
    const started = Date.now()
    const lists = await mapLimit(sites, opts.concurrency, async (site) => {
      const seen = new Map<string, Posting>()
      try {
        for (const q of queriesFor(site, opts.query)) {
          for (const p of await listSite(site, q, browser, m)) seen.set(p.id, p)
        }
      } catch (e) {
        const error = (e instanceof Error ? e.message : String(e)).split("\n")[0]
        failed.push(e instanceof BlockedError ? { site: site.key, error, blocked: e.block.vendor } : { site: site.key, error })
      }
      return [...seen.values()]
    })
    const all = lists.flat()
    let results = filterPostings(all, opts)
    results.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    if (opts.limit) results = results.slice(0, opts.limit)

    if (opts.format === "table") {
      process.stdout.write(renderTable(results) + "\n")
      if (failed.length) process.stdout.write(`\nFailed: ${failed.map((f) => `${f.site} (${f.error})`).join("; ")}\n`)
    } else if (opts.format === "plain") {
      process.stdout.write(renderPlain(results) + "\n")
    } else {
      const meta = {
        query: opts.query ?? null,
        country: m.country,
        sitesSearched: sites.map((s) => s.key),
        fetched: all.length,
        total: results.length,
        failed,
        elapsedMs: Date.now() - started,
      }
      process.stdout.write(JSON.stringify({ meta, results }, null, 2) + "\n")
    }
    return 0
  } catch (e) {
    const err = e as Error & { code?: string }
    writeError(err.message.split("\n")[0], err.code ?? "SEARCH_FAILED")
    return 1
  } finally {
    if (browser) await browser.close()
  }
}

export function runSites(sitesPath: string, format: "json" | "table"): number {
  try {
    const { sites, market } = loadSiteFile(sitesPath)
    if (format === "json") {
      process.stdout.write(JSON.stringify({ country: market?.country ?? null, sites }, null, 2) + "\n")
      return 0
    }
    const header = "KEY".padEnd(14) + " " + "NAME".padEnd(22) + " " + "STRATEGY".padEnd(10) + " " + "QUERY".padEnd(7) + " ON   VERIFIED SPONSOR"
    const lines = sites.map((s) =>
      [
        s.key.padEnd(14),
        s.name.slice(0, 22).padEnd(22),
        s.strategy.padEnd(10),
        s.query.padEnd(7),
        (s.enabled === false ? "no" : "yes").padEnd(4),
        (s.verified ? "yes" : "no").padEnd(8),
        s.sponsor ? s.sponsor.source.slice(0, 30) : "-",
      ].join(" "),
    )
    process.stdout.write(
      [header, "-".repeat(header.length), ...lines, "", `${sites.length} sites; country ${market?.country ?? "unknown (no market block)"}`].join("\n") + "\n",
    )
    return 0
  } catch (e) {
    const err = e as Error & { code?: string }
    writeError(err.message, err.code ?? "BAD_SITES")
    return 1
  }
}
