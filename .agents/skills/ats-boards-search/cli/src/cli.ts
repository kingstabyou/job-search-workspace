#!/usr/bin/env bun
// Search job postings in one country straight from employers' own career boards, via
// the public job-board APIs of Greenhouse, Lever, Ashby, SmartRecruiters, Workday,
// Oracle Recruiting Cloud and Njoyn. The employer list and the country live in
// 07-markets/<cc>/employers.json (or --employers <path>). Zero runtime dependencies.

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail } from "./commands/detail.js"
import { runDetect, runEmployers } from "./commands/employers.js"
import { ATS_NAMES, type AtsName } from "./ats.js"
import { registryPath } from "./registry.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", l: "location", e: "employer", n: "limit" }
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

const HELP = `ats-boards-cli - search one country's jobs on employers' own career boards

USAGE
  bun run src/cli.ts search --country <cc> [flags]
  bun run src/cli.ts detail <id|url> [--country <cc>] [--format json|plain]
  bun run src/cli.ts employers --country <cc> [--tag <t>] [--sponsor] [--format json|table]
  bun run src/cli.ts detect "<employer name>" --country <cc> [--slug <slug>] [--add] [--tags a,b]

REGISTRY (every command)
  --country <cc>          ISO 3166-1 alpha-2 code; reads 07-markets/<cc>/employers.json.
  --employers <path>      Use this employers.json instead.

SEARCH FLAGS (results are always limited to the registry's country)
  --query, -q <text>      Title keywords. Comma-separated alternatives; all words of an
                          alternative must appear: "software engineer, backend developer".
  --location, -l <text>   Location substring, e.g. "Manchester", "Remote".
  --employer, -e <names>  Comma-separated employer names/keys to search (default: all).
  --tag <tags>            Only employers with these tags (e.g. fintech, bank).
  --ats <name>            Only one ATS: ${ATS_NAMES.join(", ")}.
  --sponsor               Only employers with recorded sponsorship evidence.
  --jobage <days>         Posted within N days (undated postings are kept).
  --include-contract      Keep contract / temporary / intern / co-op / part-time roles
                          (excluded by default).
  --limit, -n <n>         Cap results emitted.
  --concurrency <n>       Boards fetched in parallel (default 6).
  --format <fmt>          json (default) | table | plain.

EXAMPLES
  bun run src/cli.ts search --country gb -q "software engineer, backend" --tag fintech --format table
  bun run src/cli.ts search --country de -q "backend" -l Berlin --jobage 14 --format table
  bun run src/cli.ts search --country ca -q "ai engineer" --sponsor --format table
  bun run src/cli.ts detail https://jobs.ashbyhq.com/<board>/<job id> --format plain
  bun run src/cli.ts detect "Monzo" --country gb --add --tags fintech
`

const REGISTRY_FLAGS = ["country", "employers"]
const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set([...REGISTRY_FLAGS, "query", "location", "employer", "tag", "ats", "sponsor", "jobage", "include-contract", "limit", "concurrency", "format", "help", "h"]),
  detail: new Set([...REGISTRY_FLAGS, "format", "help", "h"]),
  employers: new Set([...REGISTRY_FLAGS, "tag", "sponsor", "format", "help", "h"]),
  detect: new Set([...REGISTRY_FLAGS, "slug", "add", "tags", "help", "h"]),
}

function fail(error: string, code: string): number {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
  return 1
}

function intFlag(name: string, raw: string | boolean | string[]): number | null {
  const val = typeof raw === "string" ? Number(raw.trim()) : NaN
  if (!Number.isInteger(val) || val < 1) {
    fail(`--${name} must be a whole number of at least 1, got "${raw}"`, "BAD_ARG")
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

/** The registry path from --country / --employers; undefined (with the error written) when invalid. */
function registryFrom(flags: Flags, required: boolean): string | null | undefined {
  const country = strFlag(flags, "country")
  const employers = strFlag(flags, "employers")
  if (country === null || employers === null) return undefined
  if (country !== undefined && !/^[a-z]{2}$/i.test(country.trim())) {
    fail(`--country must be an ISO 3166-1 alpha-2 code such as gb, de or ca, got "${country}"`, "BAD_ARG")
    return undefined
  }
  if (!country && !employers) {
    if (!required) return null
    fail("pass --country <cc> (reads 07-markets/<cc>/employers.json) or --employers <path>", "NO_REGISTRY")
    return undefined
  }
  return registryPath({ country, employers })
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2))
  const cmd = (flags._ as string[])[0]

  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }

  const known = KNOWN_FLAGS[cmd]
  if (!known) return fail(`Unknown command "${cmd}"`, "BAD_CMD")
  for (const key of Object.keys(flags)) {
    if (key === "_" || known.has(key)) continue
    return fail(
      `unknown flag --${key} for '${cmd}' - flags are never silently ignored, because a discarded filter changes what the search returns; see --help for the supported flags`,
      "UNKNOWN_FLAG",
    )
  }

  if (cmd === "search") {
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG")
    const values: Record<string, string | undefined> = {}
    for (const k of ["query", "location", "employer", "tag", "ats"]) {
      const v = strFlag(flags, k)
      if (v === null) return 1
      values[k] = v
    }
    if (values.ats && !(ATS_NAMES as string[]).includes(values.ats)) {
      return fail(`--ats must be one of ${ATS_NAMES.join(", ")}, got "${values.ats}"`, "BAD_ARG")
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
    let concurrency = 6
    if (flags.concurrency !== undefined) {
      const v = intFlag("concurrency", flags.concurrency)
      if (v === null) return 1
      concurrency = Math.min(v, 16)
    }
    const path = registryFrom(flags, true)
    if (!path) return 1
    const opts: SearchOpts = {
      registryPath: path,
      query: values.query,
      location: values.location,
      employer: values.employer,
      tag: values.tag,
      ats: values.ats as AtsName | undefined,
      sponsorOnly: flags.sponsor === true,
      jobage,
      includeContract: flags["include-contract"] === true,
      limit,
      concurrency,
      format: fmt as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1]
    if (!id) return fail("detail requires an <id|url>", "NO_ID")
    const fmt = flags.format !== undefined ? String(flags.format) : "json"
    if (!["json", "plain"].includes(fmt)) return fail(`--format must be one of json|plain, got "${fmt}"`, "BAD_ARG")
    const path = registryFrom(flags, false)
    if (path === undefined) return 1
    return runDetail({ id, format: fmt as "json" | "plain", registryPath: path })
  }

  if (cmd === "employers") {
    const fmt = flags.format !== undefined ? String(flags.format) : "table"
    if (!["json", "table"].includes(fmt)) return fail(`--format must be one of json|table, got "${fmt}"`, "BAD_ARG")
    const tag = strFlag(flags, "tag")
    if (tag === null) return 1
    const path = registryFrom(flags, true)
    if (!path) return 1
    return runEmployers({ registryPath: path, tag, sponsorOnly: flags.sponsor === true, format: fmt as "json" | "table" })
  }

  // detect
  const name = (flags._ as string[]).slice(1).join(" ").trim()
  if (!name) return fail('detect requires an employer name, e.g. detect "Monzo" --country gb', "NO_NAME")
  const slug = strFlag(flags, "slug")
  const tags = strFlag(flags, "tags")
  if (slug === null || tags === null) return 1
  const path = registryFrom(flags, true)
  if (!path) return 1
  const country = typeof flags.country === "string" ? flags.country.trim() : undefined
  return runDetect({ registryPath: path, country, name, slug, add: flags.add === true, tags })
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    process.stderr.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e), code: "INTERNAL_ERROR" }) + "\n")
    process.exit(1)
  })
