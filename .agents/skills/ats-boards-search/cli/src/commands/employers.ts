import { probeSlug, slugCandidates, type DetectHit } from "../ats.js"
import { writeError } from "../helpers.js"
import { makeMatcher } from "../market.js"
import { loadRegistry, saveRegistry, type Company, type Registry } from "../registry.js"
import { selectCompanies } from "./search.js"
import { existsSync } from "fs"

export interface EmployersOpts {
  registryPath: string
  tag?: string
  sponsorOnly: boolean
  format: "json" | "table"
}

export function runEmployers(opts: EmployersOpts): number {
  try {
    const reg = loadRegistry(opts.registryPath)
    const rows = selectCompanies(reg.employers, { tag: opts.tag, sponsorOnly: opts.sponsorOnly })
    if (opts.format === "table") {
      const header = "KEY".padEnd(26) + " " + "NAME".padEnd(36) + " " + "ATS".padEnd(15) + " " + "SPON".padEnd(5) + " TAGS"
      const lines = rows.map((c) =>
        [c.key.slice(0, 26).padEnd(26), c.name.slice(0, 36).padEnd(36), c.ats.padEnd(15), (c.sponsor ? "yes" : "-").padEnd(5), (c.tags ?? []).join(",")].join(" "),
      )
      process.stdout.write(
        [header, "-".repeat(header.length), ...lines, "", `${rows.length} employers in ${reg.market.country} (registry updated ${reg.updated})`].join("\n") + "\n",
      )
    } else {
      process.stdout.write(JSON.stringify({ meta: { count: rows.length, country: reg.market.country, updated: reg.updated, sources: reg.sources }, results: rows }, null, 2) + "\n")
    }
    return 0
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), (e as { code?: string }).code ?? "EMPLOYERS_FAILED")
    return 1
  }
}

export interface DetectOpts {
  registryPath: string
  /** Used only when the registry file doesn't exist yet and --add creates it. */
  country?: string
  name: string
  slug?: string
  add: boolean
  tags?: string
}

/** Pick the hit to register: most postings in the market's country, then most postings overall. */
export function bestHit(hits: DetectHit[]): DetectHit | null {
  const ranked = [...hits].sort((a, b) => b.countryJobs - a.countryJobs || b.jobs - a.jobs)
  return ranked[0] ?? null
}

export async function runDetect(opts: DetectOpts): Promise<number> {
  try {
    const exists = existsSync(opts.registryPath)
    if (!exists && !(opts.add && opts.country)) {
      // Without a registry there is no market to count postings against; --add with --country starts one.
      loadRegistry(opts.registryPath)
    }
    const reg: Registry = exists
      ? loadRegistry(opts.registryPath)
      : { updated: "", sources: [], market: { country: opts.country!.toUpperCase() }, employers: [] }
    const m = makeMatcher(reg.market)
    const slugs = opts.slug ? [opts.slug] : slugCandidates(opts.name)
    const hits = (await Promise.all(slugs.map((s) => probeSlug(s, opts.name, m)))).flat()
    const best = bestHit(hits)
    const out: Record<string, unknown> = { name: opts.name, country: m.country, tried: slugs, hits, best }
    if (opts.add && best) {
      if (reg.employers.some((c) => c.key === best.slug && c.ats === best.ats)) {
        out.added = false
        out.reason = "already in the registry"
      } else {
        const entry: Company = {
          key: best.slug,
          name: opts.name,
          ats: best.ats,
          slug: best.slug,
          tags: opts.tags ? opts.tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
          sponsor: null,
          source: "detect",
          verified: false,
        }
        reg.employers.push(entry)
        saveRegistry(reg, opts.registryPath)
        out.added = true
        out.registry = opts.registryPath
      }
    }
    process.stdout.write(JSON.stringify(out, null, 2) + "\n")
    return 0
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), (e as { code?: string }).code ?? "DETECT_FAILED")
    return 1
  }
}
