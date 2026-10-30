# Search plan: <Country> (<cc>)

<!-- Written by /market-setup for this candidate; personal. /scrape follows this file: the call
table below is what it runs, so keep the commands exact. -->

Last updated: <date>

## Query categories (priority order)

| Priority | Category | English queries | Local-language queries | Why (targets, skills) |
| --- | --- | --- | --- | --- |
| P1 | | | | |
| P2 | | | | |
| P3 | | | | |

## Cities

| Order | City | Location strings per board |
| --- | --- | --- |
| 1 | | LinkedIn: "<...>"; Indeed: "<...>"; <board>: <code> |

Remote: <how each board filters remote within the country>

## Window

7 days by default; 14 for a broad run.

## Calls per board

Commands are relative to `.agents/skills/<cli>/cli/src/cli.ts`, run with `bun run`. `<query>` and `<location>` expand over the query categories and cities above; `<days>` is the window.

| Board | Coverage | Calls (queries × cities × filters) | Cadence |
| --- | --- | --- | --- |
| LinkedIn | linkedin-search | `search -q "<query>" -l "<location>" --jobage <days>` per P1-P2 query and city (`--jobage` takes 1, 7, 14 or 30; `--page 2` for a broad run) | every run |
| Indeed (<cc>) | jobspy-search | `search -q "<query>" -c <jobspy country name> -l "<location>" -s indeed --jobage <days> --limit 50` per P1-P2 query and city | every run |
| freehire | freehire-search | `search -q "<query>" --country <CC> --jobage <days>` per P1 query (check it returns results for this country first) | every run |
| Employer boards | ats-boards | `search --country <cc> -q "<all P1-P2 queries, comma-separated>" --jobage <days>` (one call covers every registered employer) | every run |
| Custom career sites | browser-careers-search | `search --country <cc> -q "<all P1-P2 queries, comma-separated>" --jobage <days>` (one call covers every enabled site in `sites.json`; needs Chrome or Edge; keep this row only once `sites.json` has a verified site) | every run |
| | websearch | `site:<host> "<query>" "<city>"` | weekly |
| | manual | saved-search link: <url> | weekly |

## Screening

1. **Script screen:** dedup against everything seen; drop titles that are out of field, out of level (<list>), out of stack (<list>), in a language the candidate can't work in, outside the target cities, or older than the window.
2. **Title triage:** high / medium / low from title, company, location and sponsorship signal only.
3. **Full read:** at most <N> postings per run, high first, then medium; target cities and sponsor-list employers first.

## Gates

### Work authorization

<The posting-wording table from market.md, or "Not needed".>

### Language

| Posting requires | Verdict |
| --- | --- |
| A language not in the candidate's profile | FAIL |
| A listed language above the candidate's level | FLAG |
| A listed language at or below their level | PASS |

### Deal-breakers

<From targets.md, one per line, each with the posting wording that triggers it.>

## Build-out

- [ ] Portal CLIs to generate (`add-portal`): <boards>
- [ ] ATS adapters needed: <platforms without one>
- [ ] Custom career sites to onboard (`career-site-onboarder`): <employers whose sites are on no supported ATS>
- [ ] Boards to bookmark by hand: <boards with saved-search links>
- [ ] Rows marked `verify` or `unknown` in market.md: <count>
