---
name: jobspy-search
version: 2.0.0
description: >
  Use this skill to search Indeed and Glassdoor job listings in any country python-jobspy
  supports (optionally ZipRecruiter or Google Jobs), via the open-source python-jobspy
  scraper, or to read a posting returned by a recent search. Indeed results often carry a
  link to the employer's own careers page. Trigger phrases: indeed, glassdoor, jobs on
  indeed, jobs on glassdoor, search indeed for.
context: fork
enabled: true  # set to false to keep this portal installed but have /scrape skip it
allowed-tools: Bash(bun run .agents/skills/jobspy-search/cli/src/cli.ts *)
---

# Indeed / Glassdoor Search (via JobSpy)

Wraps [python-jobspy](https://github.com/speedyapply/JobSpy) (MIT, pinned to **1.2.0**) in
the standard portal-skill CLI. The bun CLI validates flags and shapes output; a small
Python bridge (`cli/py/bridge.py`) runs JobSpy with the country you pass as `country_indeed`.

## ⚠️ Personal use only

Indeed's and Glassdoor's terms of service prohibit automated access. This skill exists for
a person searching for their own job. **Keep volume low** (a few searches per `/scrape`
run, `--limit` 20 or less), never use it commercially or for bulk collection, and run it on
your own responsibility. If a site starts blocking (empty results, 403/429 errors), stop
and fall back to web search `site:` queries.

## Setup (one time)

JobSpy needs Python 3.10+ with its dependencies (pandas, curl_cffi, ...). Install it in a
virtual environment outside any synced folder (OneDrive, Dropbox):

```bash
# Windows
python -m venv "%LOCALAPPDATA%\job-search-workspace\jobspy-venv"
"%LOCALAPPDATA%\job-search-workspace\jobspy-venv\Scripts\python.exe" -m pip install python-jobspy==1.2.0

# macOS / Linux
python3 -m venv ~/.local/share/job-search-workspace/jobspy-venv
~/.local/share/job-search-workspace/jobspy-venv/bin/python -m pip install python-jobspy==1.2.0
```

The CLI looks in those places by default. Set `JOBSPY_PYTHON` to use another interpreter.
A missing environment exits 1 with code `MISSING_DEPENDENCY`.

## Commands

### Search

```bash
bun run .agents/skills/jobspy-search/cli/src/cli.ts search -q "<keywords>" -c <country> [flags]
```

- `--query <text>` / `-q` - **required.**
- `--country <name>` / `-c` - **required.** The Indeed / Glassdoor country, named as python-jobspy names it (`canada`, `usa`, `uk`, `germany`, `france`, `india`, `australia`, `netherlands`, `ireland`, `singapore`, ...). An unsupported name exits 1 with jobspy's own error. Glassdoor covers fewer countries than Indeed; if Glassdoor fails for a country, search with `-s indeed`.
- `--location <text>` / `-l` - a place within the country, e.g. `"Manchester"`, `"Berlin"`. Default: the whole country.
- `--sites <list>` / `-s` - `indeed,glassdoor` (default), also `zip_recruiter` (US/Canada), `google`. **`google` returned nothing in testing** (2026-10): python-jobspy's Google Jobs scraper gets "no job data", so don't rely on it.
- `--jobage <days>` - posted within N days.
- `--remote` - remote roles only.
- `--job-type <type>` - `fulltime`, `parttime`, `contract`, `internship` (Indeed's own classification).
- `--fetch-description` - fetch descriptions where search results lack them (Glassdoor). Slower, more requests.
- `--limit <n>` / `-n` - results wanted **per site** (default 20, max 50).
- `--format json|table|plain` - default `json`.

### Detail

```bash
bun run .agents/skills/jobspy-search/cli/src/cli.ts detail <id|url> [--format json|plain]
```

JobSpy has no single-posting lookup, so `search` caches every result (temp dir, last 1,000)
and `detail` reads from that cache. Accepts the result id (`in-...` Indeed, `gd-...` Glassdoor)
or an Indeed `viewjob?jk=` / Glassdoor `job-listing?jl=` URL on any of their country sites. If
the posting is not cached, exit 1 with `NOT_FOUND`: rerun a search that returns it, or open the URL.

## Usage examples

```bash
# Software developer roles in Manchester, last 14 days
bun run .agents/skills/jobspy-search/cli/src/cli.ts search -q "software developer" -c uk -l "Manchester" --jobage 14 --format table

# Full-time Java roles in Berlin on Indeed only
bun run .agents/skills/jobspy-search/cli/src/cli.ts search -q "java developer" -c germany -l "Berlin" -s indeed --job-type fulltime --format table

# Anywhere in the country
bun run .agents/skills/jobspy-search/cli/src/cli.ts search -q "backend engineer" -c canada --jobage 7 --format table

# Read a cached posting
bun run .agents/skills/jobspy-search/cli/src/cli.ts detail in-08d8bf62cb788db3 --format plain
```

## Output

Result fields: `id, title, company, location, date, url, applyUrl, site, salary, jobType, remote, sponsored, companyUrl`.
`applyUrl` is the employer's own posting page when Indeed exposes it (`job_url_direct`); prefer it
for applying and for company research. `sponsored: true` marks paid Glassdoor placements (an
advertising flag, **not** work-permit sponsorship). Errors go to stderr as JSON with exit code 1.

## Notes

- Glassdoor search results usually have no description; Indeed's include one.
- Glassdoor relevance is loose; filter titles when ranking.
- Indeed without `--jobage` can return postings months old; pass a window in `/scrape`.
- Pin upgrades deliberately: check the JobSpy release notes, then `pip install python-jobspy==<version>` in the venv and rerun `bun run test`.
