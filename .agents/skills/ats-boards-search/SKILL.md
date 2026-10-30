---
name: ats-boards-search
description: >
  Use this skill to search one country's job postings directly on employers' own career
  boards, through the public job-board APIs of Greenhouse, Lever, Ashby, SmartRecruiters,
  Workday, Oracle Recruiting Cloud and Njoyn. The employer list and the country come from
  07-markets/<cc>/employers.json, written by /market-setup. Useful for employers that
  don't post everywhere, for watching a named list of target employers, and for employers
  with recorded sponsorship evidence. Triggers on: careers page search, employer career
  site jobs, jobs at <company>, target employers, sponsor employers, ats boards.
version: 1.0.0
allowed-tools: Bash(bun run .agents/skills/ats-boards-search/cli/src/cli.ts *)
---

# ATS Boards Search

Searches employers' own job boards through the public, unauthenticated job-board APIs their
applicant-tracking systems provide for embedding career pages. Results are always limited
to the **country of the registry** (`market.country`). No login, no API keys, and no HTML
scraping except Njoyn's server-rendered list.

## The registry: `07-markets/<cc>/employers.json`

`/market-setup` writes it next to `employers.md`; `detect --add` extends it. Schema:

```json
{
  "updated": "2026-10-29",
  "sources": ["named targets", "UK register of licensed sponsors, 2026-10-20"],
  "market": {
    "country": "GB",
    "names": ["United Kingdom", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland"],
    "codes": ["UK", "GBR"],
    "places": ["London", "Manchester", "Edinburgh"],
    "regionCodes": []
  },
  "employers": [
    {
      "key": "acme", "name": "Acme Ltd", "ats": "greenhouse", "slug": "acme",
      "tags": ["fintech"],
      "sponsor": { "source": "UK register of licensed sponsors", "period": "as of 2026-10-20", "detail": "Skilled Worker" },
      "source": "sponsor list", "verified": true, "notes": "robots.txt allows /v1/boards (checked 2026-10-29)"
    }
  ]
}
```

- `market.country`: ISO 3166-1 alpha-2. The English country name is added automatically.
- `market.names`: other names for the country, including local-language ones (`Deutschland`).
- `market.codes`: codes other than the ISO one that boards use (`UK`, `GBR`, `CAN`). Matched case-sensitively, as whole words.
- `market.places`: regions and cities whose names are **not** shared with well-known places abroad (`London` is fine for GB, not for CA). Accents are optional when matching.
- `market.regionCodes`: state or province codes boards append after a comma (`Toronto, ON`, `Austin, TX`). Leave empty when they would clash with other countries' codes.
- Per employer: `ats` plus `slug` (greenhouse, lever, ashby, smartrecruiters), or a `workday {host, tenant, site}`, `oracle {host, site}` or `njoyn {host, clid}` block. `sponsor` is evidence with its source and period, or `null`. `verified: false` marks auto-detected boards nobody has checked.
- Workday flags: `allInCountry: true` for single-country employers whose board has no country facet; `requireLocation: true` for global boards without one (keep only rows naming a place in `market`).

## Commands

```bash
bun run .agents/skills/ats-boards-search/cli/src/cli.ts search --country <cc> [flags]
bun run .agents/skills/ats-boards-search/cli/src/cli.ts detail <id|url> [--country <cc>] [--format json|plain]
bun run .agents/skills/ats-boards-search/cli/src/cli.ts employers --country <cc> [--tag <t>] [--sponsor] [--format table|json]
bun run .agents/skills/ats-boards-search/cli/src/cli.ts detect "<employer name>" --country <cc> [--slug <slug>] [--add] [--tags a,b]
```

`--employers <path>` replaces `--country` on any command to use another registry file. Unknown flags are rejected, never ignored. Errors are JSON on stderr (`{error, code}`) with exit 1.

### search flags

- `--query <text>` / `-q` - title keywords; comma-separated alternatives, all words of one alternative must appear (`"software engineer, backend developer"`). Workday and Oracle also search server-side (first four alternatives).
- `--location <text>` / `-l` - location substring (`Manchester`, `Remote`). Workday sometimes shows "2 Locations"; such rows match only without `-l`.
- `--employer <names>` / `-e` - comma-separated employer names or keys.
- `--tag <tags>` - employers carrying one of these tags.
- `--ats <name>` - one ATS only.
- `--sponsor` - only employers with recorded sponsorship evidence.
- `--jobage <days>` - posted within N days (undated postings are kept).
- `--include-contract` - keep contract, temporary, intern, co-op and part-time roles (dropped by default).
- `--limit <n>` / `-n`, `--concurrency <n>` (default 6, max 16), `--format json|table|plain`.

### detail

Accepts a search-result `id` (`<ats>:<board>:<job id>`) or a posting URL on `boards.greenhouse.io`, `job-boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `jobs.smartrecruiters.com`, `*.myworkdayjobs.com`, `*.oraclecloud.com/hcmUI/CandidateExperience` or `*.njoyn.com`. An employer site carrying `?gh_jid=` resolves when its Greenhouse board is registered. Without `--country`/`--employers` any supported URL still works and `inCountry` is `null`.

Output adds `sponsorEvidence` (from the registry) and `permitMentions`: the sentences about sponsorship, visas, right to work, citizenship or clearance, quoted for the work-authorization gate. The phrase list is English; postings in other languages need their full text read.

### employers / detect

`employers` lists the registry. `detect` tries slug variants of the name (legal suffixes such as Ltd, GmbH, AG, BV and Pty removed) on Greenhouse, Lever, Ashby and SmartRecruiters, and reports each board found with its posting count and how many postings are in the country. `--add` writes the best hit (most postings in the country) with `verified: false` and `sponsor: null`. If no registry exists it creates one with only `market.country`; run `/market-setup` afterwards to fill in names and places. Workday, Oracle and Njoyn boards are added by hand from a posting URL (see `url-reference.md`).

## Examples

```bash
# Backend roles at all registered employers, two weeks back
bun run .agents/skills/ats-boards-search/cli/src/cli.ts search --country gb -q "software engineer, backend developer" --jobage 14 --format table

# Only employers with sponsorship evidence
bun run .agents/skills/ats-boards-search/cli/src/cli.ts search --country gb -q "engineer, developer" --sponsor --format table

# One city
bun run .agents/skills/ats-boards-search/cli/src/cli.ts search --country de -q "backend" -l Berlin --format table

# Full posting
bun run .agents/skills/ats-boards-search/cli/src/cli.ts detail "greenhouse:acme:1234567" --country gb --format plain

# Register a new employer
bun run .agents/skills/ats-boards-search/cli/src/cli.ts detect "Acme Ltd" --country gb --add --tags fintech
```

## Notes

- Result fields: `id, title, company, location, date, url, applyUrl, ats, department, employmentType, remote, inCountry, sponsor, tags` (plus `requisitionMonth` for Njoyn).
- Dates: Greenhouse `first_published`, Lever `createdAt`, Ashby `publishedAt`, SmartRecruiters `releasedDate`, Oracle `PostedDate`; Workday's relative "Posted N Days Ago" becomes a date ("30+ Days Ago" counts as 31 days). Njoyn lists no date: `requisitionMonth` comes from the requisition id, and `--jobage` allows one month of slack.
- A search over every registered board takes tens of seconds to a few minutes; narrow with `--tag`, `--employer` or `--ats` for quick checks. Boards that fail are listed in `meta.failed`; the rest still return.
- Before registering a board, check that the host's robots.txt allows the job paths, and record the check in `notes`. Boards behind bot challenges, or whose robots.txt can't be read, are left to the other portals.
- Employers on custom career sites (no public ATS API) are out of scope here: search them through LinkedIn or JobSpy, or register a portal with `/add-portal`.
- Tests: `cd .agents/skills/ats-boards-search/cli && bun install && bun test` (unit tests plus one live search of a public board).
