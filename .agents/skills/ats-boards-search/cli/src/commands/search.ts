import { listPostings, type AtsName, type Posting } from "../ats.js"
import { looksNonPermanent, mapLimit, titleMatches, withinDays, withinRequisitionWindow, writeError } from "../helpers.js"
import { makeMatcher } from "../market.js"
import { loadRegistry, type Company } from "../registry.js"

export interface SearchOpts {
  registryPath: string
  query?: string
  location?: string
  employer?: string
  tag?: string
  ats?: AtsName
  sponsorOnly: boolean
  jobage?: number
  includeContract: boolean
  limit?: number
  concurrency: number
  format: "json" | "table" | "plain"
}

export function selectCompanies(all: Company[], opts: Pick<SearchOpts, "employer" | "tag" | "ats" | "sponsorOnly">): Company[] {
  const names = opts.employer?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
  const tags = opts.tag?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
  return all.filter((c) => {
    if (opts.ats && c.ats !== opts.ats) return false
    if (opts.sponsorOnly && !c.sponsor) return false
    if (names && !names.some((n) => c.name.toLowerCase().includes(n) || c.key.toLowerCase() === n)) return false
    if (tags && !tags.some((t) => (c.tags ?? []).map((x) => x.toLowerCase()).includes(t))) return false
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
    if (!p.date && !withinRequisitionWindow(p.requisitionMonth, opts.jobage)) return false
    if (!opts.includeContract && (looksNonPermanent(p.employmentType) || looksNonPermanent(p.title))) return false
    return true
  })
}

function renderTable(rows: Posting[]): string {
  if (rows.length === 0) return "No results."
  const header = "EMPLOYER".padEnd(22) + " " + "TITLE".padEnd(44) + " " + "LOCATION".padEnd(26) + " " + "ATS".padEnd(8) + " SPON DATE"
  const lines = rows.map((p) =>
    [
      p.company.slice(0, 22).padEnd(22),
      p.title.slice(0, 44).padEnd(44),
      (p.location ?? "-").slice(0, 26).padEnd(26),
      p.ats.slice(0, 8).padEnd(8),
      (p.sponsor ? "yes" : "-").padEnd(4),
      p.date ?? "-",
    ].join(" "),
  )
  return [header, "-".repeat(header.length), ...lines].join("\n")
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const reg = loadRegistry(opts.registryPath)
    const m = makeMatcher(reg.market)
    const companies = selectCompanies(reg.employers, opts)
    if (companies.length === 0) {
      writeError(`no employers in ${opts.registryPath} match the --employer/--tag/--ats/--sponsor filters`, "NO_COMPANIES")
      return 1
    }
    const failed: Array<{ company: string; error: string }> = []
    const lists = await mapLimit(companies, opts.concurrency, async (c) => {
      try {
        if (c.ats !== "workday" && c.ats !== "oracle") return await listPostings(c, m)
        // Workday and Oracle search server-side: one request set per comma alternative (max 4), deduped.
        const alts = (opts.query ?? "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 4)
        const seen = new Map<string, Posting>()
        for (const alt of alts.length ? alts : [undefined]) {
          for (const p of await listPostings(c, m, alt)) seen.set(p.id, p)
        }
        return [...seen.values()]
      } catch (e) {
        failed.push({ company: c.name, error: e instanceof Error ? e.message : String(e) })
        return [] as Posting[]
      }
    })
    let rows = filterPostings(lists.flat(), opts)
    rows.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    if (opts.limit !== undefined) rows = rows.slice(0, opts.limit)

    if (opts.format === "table") {
      process.stdout.write(renderTable(rows) + "\n")
      if (failed.length) process.stdout.write(`\n${failed.length} board(s) failed: ${failed.map((f) => f.company).join(", ")}\n`)
    } else if (opts.format === "plain") {
      process.stdout.write(
        rows
          .map((p) => `${p.title}\n  ${p.company} · ${p.location ?? "-"} · ${p.date ?? "-"}${p.sponsor ? " · sponsorship evidence" : ""}\n  id: ${p.id}\n  ${p.url}`)
          .join("\n\n") + "\n",
      )
    } else {
      process.stdout.write(
        JSON.stringify(
          { meta: { count: rows.length, page: 1, country: m.country, companiesSearched: companies.length, failed }, results: rows },
          null,
          2,
        ) + "\n",
      )
    }
    return 0
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), (e as { code?: string }).code ?? "SEARCH_FAILED")
    return 1
  }
}
