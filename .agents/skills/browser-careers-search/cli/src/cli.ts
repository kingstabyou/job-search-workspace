#!/usr/bin/env bun
// Search one country's job postings on employers' custom career sites (the ones
// without a public ATS API) with headless Chrome. Each site is a declarative entry in
// 07-markets/<cc>/sites.json (or --sites <path>); `capture` records what a new entry
// needs. Runtime dependency: playwright-core (drives the installed Chrome/Edge).

import { runSearch, runSites, type SearchOpts } from "./commands/search.js"
import { runDetail } from "./commands/detail.js"
import { runCapture } from "./commands/capture.js"
import { makeMatcher } from "./market.js"
import { loadSiteFile, sitesPath } from "./sites.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", l: "location", s: "site", n: "limit" }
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

const HELP = `browser-careers-cli - search one country's jobs on employers' custom career sites (headless Chrome)

USAGE
  bun run src/cli.ts search --country <cc> [flags]
  bun run src/cli.ts detail <url> [--country <cc>] [--format json|plain]
  bun run src/cli.ts detail <url> [<url> ...] --out-dir <dir> [--country <cc>]
  bun run src/cli.ts capture <url> [--out-dir <dir>] [--wait <ms>] [--click <selector>] [--scroll]
  bun run src/cli.ts sites --country <cc> [--format table|json]

SITES FILE
  --country <cc>          ISO code; reads 07-markets/<cc>/sites.json, and the country (market
                          block) from that file or the employers.json beside it.
  --sites <path>          Use this sites file instead (also BROWSER_CAREERS_SITES).

SEARCH FLAGS (results are always limited to the market's country)
  --query, -q <text>      Title keywords. Comma-separated alternatives; all words of an
                          alternative must appear: "software engineer, backend developer".
                          Server-side sites are queried once per alternative (max 4).
  --location, -l <text>   Location substring, e.g. "Manchester", "Remote".
  --site, -s <keys>       Comma-separated site keys or names (default: every enabled site).
                          Naming a disabled site runs it anyway (for testing a new config).
  --tag <tags>            Only sites with these tags (e.g. bank, fintech).
  --sponsor               Only sites whose employer has recorded sponsorship evidence.
  --jobage <days>         Posted within N days (undated postings are kept).
  --include-contract      Keep contract / temporary / intern / co-op / part-time roles
                          (excluded by default).
  --include-disabled      Also run sites with "enabled": false.
  --limit, -n <n>         Cap results emitted.
  --concurrency <n>       Sites searched in parallel (default 3, max 6).
  --format <fmt>          json (default) | table | plain.

DETAIL
  Renders any posting URL and extracts it (schema.org JobPosting JSON-LD first, else
  the page's main text), with permitMentions for the work-authorization gate. With --out-dir,
  full texts go to one file per URL and stdout carries a summary without descriptions.

CAPTURE (recon for adding a site)
  Records JSON responses, job-card DOM candidates, job links, JSON-LD, ATS hosts and
  robots.txt for one page into a folder (default: system temp). stdout is a summary.

ENVIRONMENT
  BROWSER_CHANNEL=chrome|msedge   BROWSER_PATH=<exe>   BROWSER_HEADFUL=1
  BROWSER_LOCALE=<e.g. en-GB>     BROWSER_TIMEZONE=<e.g. Europe/London> (default: the machine's)
  BROWSER_CAREERS_SITES=<path>    BROWSER_CAREERS_GAP_MS=<ms between loads of one host, default 2000>

EXAMPLES
  bun run src/cli.ts search --country gb -q "software engineer, backend" --jobage 14 --format table
  bun run src/cli.ts search --country gb -q "software developer" -s acme -l London --format table
  bun run src/cli.ts detail "https://careers.example.com/jobs/12345" --country gb --format plain
  bun run src/cli.ts capture "https://careers.example.com/search?q=software" --scroll
`

const FILE_FLAGS = ["country", "sites"]
const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set([...FILE_FLAGS, "query", "location", "site", "tag", "sponsor", "jobage", "include-contract", "include-disabled", "limit", "concurrency", "format", "help", "h"]),
  detail: new Set([...FILE_FLAGS, "format", "out-dir", "help", "h"]),
  capture: new Set(["out-dir", "wait", "click", "scroll", "help", "h"]),
  sites: new Set([...FILE_FLAGS, "format", "help", "h"]),
}

function fail(error: string, code: string): number {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
  return 1
}

function intFlag(name: string, raw: string | boolean | string[], min = 1): number | null {
  const val = typeof raw === "string" ? Number(raw.trim()) : NaN
  if (!Number.isInteger(val) || val < min) {
    fail(`--${name} must be a whole number of at least ${min}, got "${raw}"`, "BAD_ARG")
    return null
  }
  return val
}

function strFlag(flags: Flags, name: string): string | undefined | null {
  const v = flags[name]
  if (v === undefined) return undefined
  if (typeof v !== "string") {
    fail(`--${name} needs a value`, "BAD_ARG")
    return null
  }
  return v
}

/** The sites file from --country / --sites / BROWSER_CAREERS_SITES; null when none given (and not required). */
function sitesFrom(flags: Flags, required: boolean): string | null | undefined {
  const country = strFlag(flags, "country")
  const sites = strFlag(flags, "sites")
  if (country === null || sites === null) return undefined
  if (country !== undefined && !/^[a-z]{2}$/i.test(country.trim())) {
    fail(`--country must be an ISO 3166-1 alpha-2 code such as gb, de or ca, got "${country}"`, "BAD_ARG")
    return undefined
  }
  if (!country && !sites && !process.env.BROWSER_CAREERS_SITES) {
    if (!required) return null
    fail("pass --country <cc> (reads 07-markets/<cc>/sites.json) or --sites <path>", "NO_SITES")
    return undefined
  }
  return sitesPath({ country, sites })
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
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG")
    const values: Record<string, string | undefined> = {}
    for (const k of ["query", "location", "site", "tag"]) {
      const v = strFlag(flags, k)
      if (v === null) return 1
      values[k] = v
    }
    let jobage: number | undefined
    if (flags.jobage !== undefined) {
      const v = intFlag("jobage", flags.jobage)
      if (v === null) return 1
      jobage = v
    }
    let limit: number | undefined
    if (flags.limit !== undefined) {
      const v = intFlag("limit", flags.limit)
      if (v === null) return 1
      limit = v
    }
    let concurrency = 3
    if (flags.concurrency !== undefined) {
      const v = intFlag("concurrency", flags.concurrency)
      if (v === null) return 1
      concurrency = Math.min(v, 6)
    }
    const path = sitesFrom(flags, true)
    if (!path) return 1
    const opts: SearchOpts = {
      sitesPath: path,
      query: values.query,
      location: values.location,
      site: values.site,
      tag: values.tag,
      sponsorOnly: flags.sponsor === true,
      jobage,
      includeContract: flags["include-contract"] === true,
      includeDisabled: flags["include-disabled"] === true,
      limit,
      concurrency,
      format: fmt as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  if (cmd === "detail") {
    const urls = (flags._ as string[]).slice(1)
    if (urls.length === 0) return fail("detail requires at least one posting URL", "NO_ID")
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "plain"].includes(fmt)) return fail(`--format must be one of json|plain, got "${fmt}"`, "BAD_ARG")
    const outDir = strFlag(flags, "out-dir")
    if (outDir === null) return 1
    const path = sitesFrom(flags, false)
    if (path === undefined) return 1
    let matcher = null
    if (path) {
      try {
        const market = loadSiteFile(path).market
        matcher = market ? makeMatcher(market) : null
      } catch (e) {
        const err = e as Error & { code?: string }
        return fail(err.message, err.code ?? "NO_SITES")
      }
    }
    return runDetail({ urls, outDir, format: fmt as "json" | "plain", matcher })
  }

  if (cmd === "capture") {
    const url = (flags._ as string[])[1]
    if (!url) return fail("capture requires a URL", "NO_URL")
    const outDir = strFlag(flags, "out-dir")
    const click = strFlag(flags, "click")
    if (outDir === null || click === null) return 1
    let waitMs = 3000
    if (flags.wait !== undefined) {
      const v = intFlag("wait", flags.wait, 0)
      if (v === null) return 1
      waitMs = Math.min(v, 60000)
    }
    return runCapture({ url, outDir, waitMs, click, scroll: flags.scroll === true })
  }

  if (cmd === "sites") {
    const fmt = flags.format !== undefined ? String(flags.format) : "table"
    if (!["json", "table"].includes(fmt)) return fail(`--format must be one of json|table, got "${fmt}"`, "BAD_ARG")
    const path = sitesFrom(flags, true)
    if (!path) return 1
    return runSites(path, fmt as "json" | "table")
  }

  return fail(`Unknown command "${cmd}"`, "BAD_CMD")
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    process.stderr.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e), code: "INTERNAL_ERROR" }) + "\n")
    process.exit(1)
  })
