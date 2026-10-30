---
name: add-portal
description: >
  /add-portal - Generate a search CLI for one job board in a target market: investigate the
  board, scaffold a portal skill from the shared contract (linkedin-search is the worked
  example), test it live, and register it in the market's search plan so /scrape runs it.
  Use for national job banks and local boards /market-setup listed under "Portal CLIs to
  generate". Triggers on: /add-portal, add a job board, new portal, build a scraper for <board>.
argument-hint: "[<board url>] [--country <cc>] | --list"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(bun *), Bash(cd .agents/skills/* && bun *), Bash(python tools/robots_check.py *), Bash(python3 tools/robots_check.py *), Bash(curl *), WebFetch, WebSearch, AskUserQuestion
---

# /add-portal - Build a search CLI for one job board

`/market-setup` lists each country's main boards; the ones with no CLI yet end up in `07-markets/<cc>/search-plan.md` § Build-out → "Portal CLIs to generate". This skill builds one: it investigates the board, writes a portal skill to the shared contract, proves it on a live query and adds it to the search plan.

Employers' own career sites are not portals: use `ats-boards-search` (`detect --add`) for sites on Greenhouse, Lever, Ashby, SmartRecruiters, Workday, Oracle or Njoyn, and the `career-site-onboarder` agent with `browser-careers-search` for the rest.

Adapted from ai-job-search's `/add-portal` (MIT).

## Step 0: Arguments

- `--list`: Glob `.agents/skills/*/SKILL.md` and print a table of installed portals (name, market from the description, `enabled`, data source from `url-reference.md`). Stop.
- A URL: the board to build; carry it into Step 1.
- `--country <cc>`: the market it's for. Without it, take the country whose search plan lists the board; ask only if several do.
- Nothing: read every `07-markets/*/search-plan.md` § Build-out, list the boards still waiting for a CLI, and ask which to build.

## Step 1: Basics

Collect, skipping anything already known:

1. **Board URL** (public site).
2. **Skill name**: kebab-case ending in `-search` (`seek-search`, `stepstone-search`), not already in `.agents/skills/`.
3. **Market and posting language**, from `07-markets/<cc>/market.md`. It sets the trigger phrases (English and the local language) and the examples.
4. **A realistic test query**: a P1 query from the market's search plan, so the live test uses what `/scrape` will really send.

## Step 2: Investigate the board

Do the reconnaissance before writing code, keeping volume to a handful of requests.

1. **Search URL pattern.** Find the search endpoint, the query parameter, and the parameters for location, posting age and pagination. Prefer a JSON API behind the site (look for `/api/` requests in the page source); otherwise plan to parse the HTML results.
2. **One results response** for the test query: the per-result fields **id, title, company, location, posting date, URL** (HTML anchors or JSON paths).
3. **The detail page**: where the description, deadline, employment type and apply link live.
4. **Access and terms.**
   - Check `robots.txt` for the search and detail paths (`python tools/robots_check.py '<url>'`).
   - A board that needs a login to view listings: **stop**. This pattern works only on public pages; suggest checking for an official API or feed instead.
   - robots.txt disallows the paths, or the terms prohibit automated access: tell the candidate plainly and let them decide whether to proceed for personal use. If they do, the generated `SKILL.md` carries a prominent **personal use only** section in the tone of `linkedin-search`'s (keep volume low, no commercial or bulk use, their own responsibility).
   - Bot protection (a Cloudflare, DataDome, PerimeterX or similar challenge): **stop**. Don't build around it; record the board under the search plan's `manual` or `websearch` rows instead.
5. **Credentials.** Some boards have an official API that needs a key (government job banks often do). That path is fine; a paid unlocker or proxy service to get past a board's protection is not, and never overrides step 4. If the board needs a key, say so **before scaffolding**, with what it costs, and note the environment variable name.

Record everything found (endpoints, parameters, field anchors, quirks) for `url-reference.md`.

## Step 3: Scaffold

**Canonical example:** read `.agents/skills/linkedin-search/` first. It is the zero-dependency worked example of this structure. Copy its architecture, not its LinkedIn parsing.

```
.agents/skills/<name>/
├── SKILL.md
├── url-reference.md
└── cli/
    ├── package.json
    ├── tsconfig.json
    ├── README.md
    ├── src/
    │   ├── cli.ts            # arg parsing, help, dispatch, unknown-flag rejection
    │   ├── helpers.ts        # fetch with backoff, parsers, error writer
    │   └── commands/
    │       ├── search.ts
    │       └── detail.ts
    └── tests/
        ├── helpers.ts        # runCLI + parseJSON, copied from linkedin-search
        ├── cli-flag-validation.test.ts
        └── search.test.ts    # live smoke test
```

### The portal-skill contract

Every portal follows it, so `/scrape`, `/rank` and `/apply` can treat them all alike:

- **Commands:** `search` and `detail <id|url>`.
- **Search flags:** `--query`/`-q`, `--jobage <days>` (mapped to the board's parameter; say in SKILL.md if unsupported, or which values it accepts), `--page <n>` (1-indexed), `--limit <n>`, `--format json|table|plain` (default `json`). `--location`/`-l` when the board takes a location; if it only takes location inside the keywords, say "include the city in `--query`".
- **Unknown flags are rejected** with exit 1 (`UNKNOWN_FLAG`), and numeric flags are validated (`BAD_ARG`), like `linkedin-search`'s `cli.ts`. `/scrape` relies on this to catch a misspelled flag instead of silently searching without it.
- **JSON output:** `{ "meta": { "count": ..., "page": ... }, "results": [...] }`, each result with at least `id`, `title`, `company`, `location`, `date`, `url` (missing values `null`, never omitted).
- **Errors:** to **stderr** as `{ "error": "...", "code": "..." }`, exit 1. Never on stdout.
- **Fetching:** an honest User-Agent naming the tool (`Mozilla/5.0 (compatible; <portal>-cli/1.0)`), never a browser impersonation. Exponential backoff with jitter on 429 and 5xx (about 6 retries max), a request timeout, and `null` on 404 instead of a crash. If the board refuses that User-Agent, the escalation in `framework/web-research.md` (robots.txt first) applies to reading single postings, not to the CLI's defaults.
- **HTML parsing:** split the response into one chunk per result and parse each on its own, so one malformed card can't break the rest (`parseJobCards` in `linkedin-search/cli/src/helpers.ts`).
- **Dependencies:** zero runtime dependencies by default (`bun` + `fetch` + regex); `bun install` pulls only dev types. Add a parsing library only if the markup really defeats chunked parsing, and say why in the README.
- **Credentials:** read **only** from an environment variable named `<SERVICE>_API_TOKEN`. Never hardcoded, never a CLI flag (flags leak into shell history and process lists), never a real token in `url-reference.md`, a README or a fixture. Unset → exit 1 with code `MISSING_CREDENTIALS` naming the variable. `.env` is git-ignored; never commit one.

### Files

- **`SKILL.md` frontmatter:** `name`, `version: 1.0.0`, a `description` written for triggering that names the board and market with trigger phrases in English **and** the local language, `context: fork`, `enabled: true` (with the comment `# set to false to keep this portal installed but have /scrape skip it`), `allowed-tools: Bash(bun run .agents/skills/<name>/cli/src/cli.ts *)`.
- **`SKILL.md` body:** what it searches; the personal-use section if Step 2 found restrictions; a **Setup** section if it needs a key (service, variable, cost per call, stated before any example); command reference; 4-6 examples with the market's real cities and the candidate's kind of roles from the search plan (no personal details); an output-format table; Notes with the quirks from Step 2.
- **`url-reference.md`:** endpoints, a parameters table and response-structure notes: what a maintainer needs when the board changes its markup.
- **`package.json`:** name `<portal>-cli`, `"type": "module"`, scripts `start`, `test` (`bun test --timeout 30000`) and `typecheck` (`tsc --noEmit`); dev dependencies only.
- **`tests/`:** `helpers.ts` copied from `linkedin-search/cli/tests/helpers.ts`; flag tests (unknown flag, bad numbers, missing required argument → exit 1 with JSON on stderr); a live smoke test: `search` with the test query exits 0 with at least one result with non-null `id`, `title` and `url`.

## Step 4: Live test (mandatory)

Never register a portal that hasn't returned real results.

```bash
cd .agents/skills/<name>/cli && bun install && bun run typecheck
bun run src/cli.ts search -q "<test query>" --limit 5 --format table
bun run src/cli.ts detail <id from the results> --format plain
bun run test
```

- Titles and companies are populated (not empty or HTML fragments), URLs open on the board, dates parse, results are in the right country.
- The detail text is readable: entities decoded, tags stripped, paragraphs kept.
- Fix the parsers and re-run until clean. If the board rate-limits mid-test, stop, back off and tell the candidate.

Don't go on to Step 5 until search, detail and the tests all pass.

## Step 5: Register

1. Add a row to `07-markets/<cc>/search-plan.md` § Calls per board with the exact call per query and city (flags spelled as the new `SKILL.md` documents them) and its cadence, and tick the board off § Build-out. Show the row before writing it.
2. Add the board to the plan's `websearch` row (`site:<host>`) only if the candidate wants a fallback when the CLI breaks.
3. `/scrape` reads the search plan and every portal's `SKILL.md`; nothing else needs wiring. `/scrape health <name>` probes it from then on.
4. If the repo runs CI, the CLI's `typecheck` and `test` scripts are picked up from its `package.json`.

## Step 6: Confirm

> **Portal `<name>` built and tested.**
> - Files: `.agents/skills/<name>/` (SKILL.md, url-reference.md, CLI and tests)
> - Live test: `search "<test query>"` returned <N> results; `detail` read one posting
> - Data source: <endpoint summary>; <personal-use note or key requirement, if any>
> - Registered in `07-markets/<cc>/search-plan.md`; `/scrape` runs it from the next run
>
> If the board changes its markup, `url-reference.md` records the anchors to update.

A board CLI for one market is useful to others in that market: if the candidate wants to share it, it is self-contained in its folder and carries no personal data, as long as its examples stayed generic.

## Principles

- Investigate before scaffolding: parsers are written from real responses, and nothing is registered before a live test passes.
- One contract for every portal: same commands, flags, output shape and errors.
- Zero runtime dependencies by default: a portal runs on a fresh clone with only `bun`.
- Access rules are surfaced, never bypassed: login walls and bot protection stop the build; robots.txt and terms restrictions are put to the candidate and, if they proceed, written into the skill.
- Credentials stay in the environment, fail loudly when missing, and their cost is stated before the build.
