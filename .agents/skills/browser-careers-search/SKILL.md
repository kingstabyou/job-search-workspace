---
name: browser-careers-search
version: 1.0.0
description: >
  Use this skill to search one country's job postings on employers' custom career sites
  that have no public ATS API (own sites, SuccessFactors, Avature, Dayforce, UKG,
  Eightfold, iCIMS and similar) using headless Chrome; to read any posting page (JSON-LD
  or rendered text), including JavaScript-heavy pages WebFetch cannot read; or to add a
  new career site by recording it with `capture`. The site list is
  07-markets/<cc>/sites.json. Trigger phrases: custom career site, careers page scraper,
  headless browser jobs, add a career site, read this job page.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/browser-careers-search/cli/src/cli.ts *)
---

# Custom Career-Site Search (headless Chrome)

Covers employers whose career sites are **custom or on ATSs without a public jobs API**. Employers on Greenhouse, Lever, Ashby, SmartRecruiters, Workday, Oracle Recruiting Cloud or Njoyn belong in `ats-boards-search` instead: a public API beats a browser.

The CLI drives the **locally installed Chrome or Edge** through `playwright-core` (no browser download). Runtime dependency: `playwright-core` (pinned 1.63.0); everything else is built in.

Results are always limited to the **market's country**: the `market` block in the sites file, or, when the file has none, the one in `employers.json` beside it (written by `/market-setup`). Contract, temporary, intern, co-op and part-time roles are dropped by default.

## Division of labour

| Who | Does |
|-----|------|
| CLI (deterministic code) | Loads pages, reads the JSON a site loads or its rendered job rows, filters and paginates. No model calls. |
| **Haiku** agent `career-site-onboarder` | Onboards one employer end to end: capture, find where the list lives, draft a config, test it from a scratch file, report every attempt. Never edits the real sites file. |
| **Haiku** agent `careers-recon` | Reads a `capture` bundle (big JSON bodies, page text) and proposes a `sites.json` entry. |
| **Haiku** agent `posting-screener` | Reads full posting texts saved by `detail --out-dir` and returns compact facts for the gates. |
| Main session | Decides which sites to add, checks every Haiku proposal with a live `search`, writes `sites.json`, and applies the gates and fit scoring. |

Agent definitions: `.claude/agents/`. In a session started before those files existed, spawn a general agent with `model: "haiku"` and tell it to follow the agent file.

## Commands

### Search

```bash
bun run .agents/skills/browser-careers-search/cli/src/cli.ts search --country <cc> [flags]
```

- `--country <cc>` reads `07-markets/<cc>/sites.json`; `--sites <path>` (or `BROWSER_CAREERS_SITES`) uses another file.
- `--query <text>` / `-q` - title keywords. **Comma-separated alternatives**; every word of one alternative must appear in the title. Sites with `"query": "server"` are queried once per alternative (max 4).
- `--location <text>` / `-l` - location substring.
- `--site <keys>` / `-s` - comma-separated site keys or names (default: all enabled sites). Naming a disabled site runs it anyway.
- `--tag <tags>`, `--sponsor` (only sites with recorded sponsorship evidence).
- `--jobage <days>` - posted within N days (undated postings are kept).
- `--include-contract`, `--include-disabled`, `--limit <n>` / `-n`, `--concurrency <n>` (default 3, max 6), `--format json|table|plain`.

JSON `meta` carries `country`, `sitesSearched`, `fetched` (before filtering), `failed` (sites that errored; the rest still return) and `elapsedMs`.

### Detail

```bash
bun run .agents/skills/browser-careers-search/cli/src/cli.ts detail <url> [--country <cc>] [--format json|plain]
bun run .agents/skills/browser-careers-search/cli/src/cli.ts detail <url> <url> ... --out-dir <dir> [--country <cc>]
```

Works on **any** http(s) posting URL. Uses the page's schema.org `JobPosting` JSON-LD when present (title, company, location, dates, employment type, description), else the page's main text. Returns `permitMentions` (English work-authorization sentences) and `inCountry` (null without `--country`).

With `--out-dir`, each posting's full text goes to its own file (header lines `URL:`, `Title:`, `Company:`, `Location:`, `Posted:`, `Employment type:`, then the text) and stdout carries only a summary, so the session never pays for the text itself. Hand that folder to `posting-screener`. `/scrape` uses this for postings from any board whose own `detail` can't read the page.

### Capture (add a site)

```bash
bun run .agents/skills/browser-careers-search/cli/src/cli.ts capture <search-page-url> [--out-dir <dir>] [--scroll] [--wait <ms>] [--click <selector>]
```

Records the page's JSON responses (bodies saved; job-like arrays ranked), repeated job-card DOM structures with sample HTML, job links, JSON-LD, ATS hosts seen (`atsHints`) and the robots.txt verdict. stdout is a short summary; the bundle stays on disk for `careers-recon`.

### Sites

```bash
bun run .agents/skills/browser-careers-search/cli/src/cli.ts sites --country <cc> [--format table|json]
```

## Adding a career site

**Default: spawn the `career-site-onboarder` agent (Haiku)** with the employer name, a starting URL, the country code and a work folder (in the session scratchpad). It captures, finds where the list lives, drafts a config, tests it from a scratch file via `--sites`, and returns the tested config, or the board details for `ats-boards-search`, with every attempt including the failures. The main session reviews the result, re-runs one search itself, and saves the entry to `07-markets/<cc>/sites.json` with `"verified": false` until that search looks right.

The manual steps, for reference or when the onboarder gets stuck:

1. Find the employer's job **search** page (ideally a URL with the keyword in it).
2. `capture <url> --scroll`. Read only the summary:
   - `robots.allowed: false`: stop; do not scrape that path (use another allowed page or leave the employer to LinkedIn / JobSpy).
   - `atsHints` shows greenhouse / lever / ashby / smartrecruiters / workday / oracle-hcm / njoyn: register it in `ats-boards-search` instead (`detect --add`, or by hand for Workday / Oracle / Njoyn).
   - `blocked` is set (a bot-protection page): stop and follow "Protected sites" below.
3. Spawn `careers-recon` (Haiku) on the capture folder; it returns a proposed entry plus evidence and doubts.
4. Check the proposal yourself: `query` is `server` or `client`, placeholders are right, doubts are resolved. Add it with `"verified": false`.
5. `search --country <cc> -s <key> -q "software, developer, engineer"` and look at `fetched`, `failed`, titles, locations, dates and URLs. Fix and repeat. When the rows are right, set `"verified": true` and record the robots check.
6. Copy any sponsorship evidence for the employer from `employers.md` / the market's sponsor list into `sponsor`.

When `capture` can't reach the job list (a multi-step search form, results behind a click, infinite scroll), a browser-automation MCP server can drive the page for recon only (find the JSON request, save snapshots to files for `careers-recon`). The resulting config still goes into `sites.json` and runs through this CLI; never use the MCP server for scheduled searching.

## Config reference (`sites.json`)

See `sites.example.json` for one entry per strategy.

| Strategy | Use when | Required keys |
|----------|----------|---------------|
| `json-api` | The page's job JSON comes from a plain GET/POST without tokens | `request.url` (+ `method`, `body`), `map` |
| `intercept` | The JSON request needs browser state (CSRF token, cookies) | `pageUrl`, `match` (regex on response URL), `map` |
| `dom` | Jobs are server-rendered HTML | `pageUrl`, `dom.card`, `dom.title` |

- Placeholders `{query}`, `{offset}`, `{page}`, `{pageSize}` in URLs and JSON bodies.
- `map` paths: `a.b.0.c`, and `list[].field` to join every element's field.
- `dom` field specs: `"selector"` (text), `"selector@attr"`, `"@attr"` (the card's own attribute). `dom.empty` names the "no results" element so an empty search is not reported as a broken site.
- `pagination`: `{kind: "offset"|"page", start, pageSize, maxPages}`; for pages that are not URL-addressable add `next` (CSS selector of the next-page control to click).
- `inCountryOnly: true` only when the URL or body itself restricts results to the market's country.
- `sponsor`: `{source, period, detail}` evidence, or `null`. `robots`: the check and its date. `verified`: true once a live search looked right.

## Protected sites

Every page load is checked for bot-protection challenge or denial pages: Radware, Cloudflare, PerimeterX / HUMAN, DataDome, Imperva, Akamai, AWS WAF, captcha on an error status, and bare HTTP 403 / 429. A hit raises `BLOCKED` and is **never retried or worked around**:
- `search`: the site appears in `meta.failed` with `blocked: "<vendor>"`; every other site still returns.
- `detail`: exits 1 with code `BLOCKED`.
- `capture`: records `blocked: {vendor, evidence}` in the summary and still saves the bundle.

The CLI keeps the normal HeadlessChrome user agent and does not use stealth browsers, fingerprint spoofing, captcha solvers or rotating proxies. Getting past these systems breaks the sites' terms and can get the user's IP flagged on job sites they need.

When a site is blocked, go down this ladder and stop at the first rung that works:
1. **Official or public feed**: an ATS board (`ats-boards-search`), or a JSON endpoint the site serves without a challenge (`json-api`).
2. **Another allowed page on the same site**: a different listing path that robots.txt allows and that is not challenged.
3. **Aggregators that already carry the employer's postings**: LinkedIn (`linkedin-search`), Indeed / Glassdoor (`jobspy-search`), the country's job bank if a portal exists for it.
4. **Human in the loop**: the candidate opens the careers page in their own browser and pastes or saves a posting.

Record the outcome: set `"enabled": false` with a `notes` line naming the vendor and date, and add the employer to `07-markets/<cc>/employers.md` § Not added with the fallback used. Re-check a blocked site with `capture` at most monthly; protections change both ways.

## Notes

- One browser per run; sites searched three at a time (`--concurrency`, max 6); pages on the same host load at least 2 s apart (`BROWSER_CAREERS_GAP_MS`); images, fonts and media are not downloaded; robots.txt is checked at `capture` time.
- Environment: `BROWSER_CHANNEL=chrome|msedge`, `BROWSER_PATH=<exe>`, `BROWSER_HEADFUL=1` (watch a site while debugging a config), `BROWSER_LOCALE` and `BROWSER_TIMEZONE` (default: the machine's; set them to the market's when a site localises by them), `BROWSER_CAREERS_SITES=<path>`.
- Custom sites change layout; when a `dom` site starts failing with "no job cards matched", re-run `capture` and `careers-recon`. `/scrape health` notices it first.
- Platform notes (how SuccessFactors, Avature, Dayforce and others expose their lists): `url-reference.md`.
