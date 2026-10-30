#!/usr/bin/env bun
// Indeed / Glassdoor (and optionally ZipRecruiter / Google Jobs) search for any country
// python-jobspy supports, via the open-source python-jobspy scraper (https://github.com/speedyapply/JobSpy).
// The bun side keeps the portal-skill contract (flags, JSON shape, stderr errors);
// py/bridge.py does the scraping in a separate Python environment.
//
// Personal use only: Indeed's and Glassdoor's terms prohibit automated access.
// Keep volume low and do not use it commercially or for bulk collection.

import { SITES, cacheJobs, cachedJob, normalize, normalizeId, runBridge, writeError, type JobDetail, type Site } from "./helpers.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", c: "country", l: "location", n: "limit", s: "sites" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("--") || a.startsWith("-")) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "")
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-")) {
        flags[key] = true
      } else {
        flags[key] = next
        i++
      }
    } else {
      ;(flags._ as string[]).push(a)
    }
  }
  return flags
}

const HELP = `jobspy-cli - search Indeed and Glassdoor in one country (via python-jobspy)

USAGE
  bun run src/cli.ts search -q "<keywords>" -c <country> [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]

SEARCH FLAGS
  --query, -q <text>      Keywords. REQUIRED.
  --country, -c <name>    Indeed / Glassdoor country, as python-jobspy names it: canada, usa,
                          uk, germany, india, australia, ... REQUIRED.
  --location, -l <text>   Place within the country, e.g. "Manchester", "Berlin". Default: the country.
  --sites, -s <list>      Comma list of ${SITES.join(", ")}. Default indeed,glassdoor.
  --jobage <days>         Posted within N days.
  --remote                Remote roles only.
  --job-type <type>       fulltime | parttime | contract | internship.
  --fetch-description     Also fetch descriptions where search results lack them (Glassdoor); slower.
  --limit, -n <n>         Results wanted per site (default 20, max 50).
  --format <fmt>          json (default) | table | plain.

EXAMPLES
  bun run src/cli.ts search -q "software developer" -c uk -l "Manchester" --jobage 14 --format table
  bun run src/cli.ts search -q "java developer" -c germany -l "Berlin" -s indeed --job-type fulltime --format table
  bun run src/cli.ts detail in-08d8bf62cb788db3 --format plain

Personal use only: Indeed and Glassdoor terms prohibit automated access. Keep volume low.
`

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "country", "location", "sites", "jobage", "remote", "job-type", "fetch-description", "limit", "format", "help", "h"]),
  detail: new Set(["format", "help", "h"]),
}

function fail(error: string, code: string): number {
  writeError(error, code)
  return 1
}

function renderTable(rows: JobDetail[]): string {
  if (rows.length === 0) return "No results."
  const header = "ID".padEnd(22) + " " + "TITLE".padEnd(40) + " " + "COMPANY".padEnd(24) + " " + "LOCATION".padEnd(20) + " DATE"
  const lines = rows.map((r) =>
    [r.id.slice(0, 22).padEnd(22), r.title.slice(0, 40).padEnd(40), (r.company ?? "-").slice(0, 24).padEnd(24), (r.location ?? "-").slice(0, 20).padEnd(20), r.date ?? "-"].join(" "),
  )
  return [header, "-".repeat(header.length), ...lines].join("\n")
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2))
  const cmd = (flags._ as string[])[0]
  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }
  const known = KNOWN_FLAGS[cmd]
  if (known) {
    for (const key of Object.keys(flags)) {
      if (key === "_" || known.has(key)) continue
      return fail(
        `unknown flag --${key} for '${cmd}' - flags are never silently ignored, because a discarded filter changes what the search returns; see --help for the supported flags`,
        "UNKNOWN_FLAG",
      )
    }
  }

  if (cmd === "search") {
    if (typeof flags.query !== "string" || !flags.query.trim()) return fail('--query/-q is required, e.g. -q "software developer"', "NO_QUERY")
    if (typeof flags.country !== "string" || !flags.country.trim()) {
      return fail('--country/-c is required, e.g. -c uk (python-jobspy country names: canada, usa, uk, germany, india, ...)', "NO_COUNTRY")
    }
    const country = flags.country.trim().toLowerCase()
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG")
    if (flags.location === true) return fail('--location needs a value, e.g. -l "Manchester"', "BAD_ARG")

    let sites: Site[] = ["indeed", "glassdoor"]
    if (flags.sites !== undefined) {
      const list = String(flags.sites).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
      const bad = list.filter((s) => !(SITES as readonly string[]).includes(s))
      if (bad.length || list.length === 0) return fail(`--sites must be a comma list of ${SITES.join(", ")}, got "${flags.sites}"`, "BAD_ARG")
      sites = list as Site[]
    }
    const int = (name: string, max?: number): number | null | undefined => {
      if (flags[name] === undefined) return undefined
      const v = typeof flags[name] === "string" ? Number(String(flags[name]).trim()) : NaN
      if (!Number.isInteger(v) || v < 1) {
        fail(`--${name} must be a whole number of at least 1, got "${flags[name]}"`, "BAD_ARG")
        return null
      }
      return max ? Math.min(v, max) : v
    }
    const jobage = int("jobage")
    const limit = int("limit", 50)
    if (jobage === null || limit === null) return 1
    let jobType: string | undefined
    if (flags["job-type"] !== undefined) {
      jobType = String(flags["job-type"]).toLowerCase()
      if (!["fulltime", "parttime", "contract", "internship"].includes(jobType)) {
        return fail(`--job-type must be fulltime|parttime|contract|internship, got "${flags["job-type"]}"`, "BAD_ARG")
      }
    }

    try {
      const raw = await runBridge({
        query: flags.query.trim(),
        country,
        location: typeof flags.location === "string" ? flags.location : undefined,
        sites,
        limit: limit ?? 20,
        hours_old: jobage ? jobage * 24 : undefined,
        is_remote: flags.remote === true || undefined,
        job_type: jobType,
        fetch_description: flags["fetch-description"] === true || undefined,
      })
      const rows = raw.map(normalize).filter((r) => r.title && r.url)
      cacheJobs(rows)
      const summary = rows.map(({ description: _d, ...rest }) => rest)
      if (fmt === "table") process.stdout.write(renderTable(rows) + "\n")
      else if (fmt === "plain") {
        process.stdout.write(
          rows
            .map((r) => `${r.title}\n  ${r.company ?? "-"} · ${r.location ?? "-"} · ${r.date ?? "-"} · ${r.site}${r.salary ? ` · ${r.salary}` : ""}\n  id: ${r.id}\n  ${r.url}${r.applyUrl ? `\n  employer page: ${r.applyUrl}` : ""}`)
            .join("\n\n") + "\n",
        )
      } else {
        process.stdout.write(JSON.stringify({ meta: { count: summary.length, page: 1, sites, country }, results: summary }, null, 2) + "\n")
      }
      return 0
    } catch (e) {
      const code = (e as Error & { code?: string }).code ?? "SEARCH_FAILED"
      return fail(e instanceof Error ? e.message : String(e), code)
    }
  }

  if (cmd === "detail") {
    const input = (flags._ as string[])[1]
    if (!input) return fail("detail requires an <id|url>", "NO_ID")
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "plain"].includes(fmt)) return fail(`--format must be one of json|plain, got "${fmt}"`, "BAD_ARG")
    const id = normalizeId(input)
    if (!id) return fail(`Could not parse a JobSpy id or Indeed/Glassdoor URL from "${input}"`, "BAD_ID")
    const job = cachedJob(id)
    if (!job) {
      return fail(
        `No cached posting for ${id}. JobSpy has no single-posting lookup: run a search that returns it first, or open the URL directly.`,
        "NOT_FOUND",
      )
    }
    if (fmt === "plain") {
      const lines = [
        job.title,
        `${job.company ?? "-"} · ${job.location ?? "-"} · ${job.date ?? "-"} · ${job.site}`,
        "",
        job.salary ? `Salary: ${job.salary}` : "",
        job.jobType ? `Type: ${job.jobType}` : "",
        job.remote !== null ? `Remote: ${job.remote ? "yes" : "no"}` : "",
        job.sponsored ? "Sponsored listing" : "",
        "",
        job.description ?? "(no description in search results; rerun search with --fetch-description, or open the URL)",
        "",
        `URL: ${job.url}`,
        job.applyUrl ? `Employer page: ${job.applyUrl}` : "",
      ].filter((l) => l !== "")
      process.stdout.write(lines.join("\n") + "\n")
    } else {
      process.stdout.write(JSON.stringify(job, null, 2) + "\n")
    }
    return 0
  }

  return fail(`Unknown command "${cmd}"`, "BAD_CMD")
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    writeError(e instanceof Error ? e.message : String(e), "INTERNAL_ERROR")
    process.exit(1)
  })
