# Career-site platform reference

How common career-site platforms without a public jobs API expose their job lists, from recon done in October 2026 (`capture` + `careers-recon`, checked with live searches). Use it as a starting point for a new `sites.json` entry; always confirm with your own `capture`, because tenants configure these platforms differently.

| Platform | Typical host | What worked | Strategy |
|----------|--------------|-------------|----------|
| SAP SuccessFactors Recruiting Marketing | `jobs.<employer>.com/search/?q=<q>&locationsearch=<country>&startrow=<offset>` | Rows `tr.data-row`; `a.jobTitle-link`, `span.jobLocation`, `span.jobDate`; 25 rows a page | `dom`, offset pagination |
| Avature | `<employer>.avature.net/<locale>/careers/SearchJobs/?keyword=<q>&jobRecordsPerPage=20&jobOffset=<offset>` | Rows containing a `/JobDetail/` link; location in a cell; usually no dates in the list. Some tenants have no location filter, so every job is read and filtered by location | `dom`, offset pagination |
| Dayforce | `jobs.dayforcehcm.com/<locale>/<tenant>/CANDIDATEPORTAL` | The page POSTs `/api/geo/<tenant>/jobposting/search` with an `x-csrf-token`; read that response and click the next-page control (`li.ant-pagination-next`). Fields `jobPostings[]`, `jobPostingId`, `jobTitle`, `postingLocations[].formattedAddress`, `postingStartTimestampUTC`. Posting pages carry JSON-LD | `intercept` + `next` |
| UKG UltiPro | `recruiting.ultipro.com/<tenant>/JobBoard/<id>` | The page loads a JSON list of opportunities; the whole board comes back, so filter titles client-side | `intercept`, `query: client` |
| Eightfold (PCSX) | `careers.<employer>.com` | A JSON search endpoint answers a plain GET with location and query parameters | `json-api` |
| Radancy / TalentBrew | `careers.<employer>.com/search-jobs/...` | A country facet is often in the URL path; server-rendered results | `dom` |
| Jobvite | `jobs.jobvite.com/<tenant>` | Server-rendered table of jobs; no dates | `dom` |
| Workable | `apply.workable.com/<tenant>` | The widget feed JSON lists every job; filter client-side | `json-api`, `query: client` |
| Recruiterbox / Trakstar Hire | widget on the employer's site | Widget JSON feed lists every job; no dates | `json-api`, `query: client` |
| HiBob | `<tenant>.careers.hibob.com` | The jobs API is 401 without the page's session, so read it from the page | `intercept` |
| iCIMS | `careers-<tenant>.icims.com/jobs/search?ss=1&searchKeyword=<q>` | The list renders inside an iframe; capture the iframe URL directly | `dom` on the iframe URL |
| Employer's own site | varies | Look for a `search.json` / `/api/` request in the capture; many large employers serve one without tokens | `json-api` or `intercept` |

## Patterns that recur

- **A JSON endpoint behind the page** is the best case: `capture` lists JSON responses with ranked job-like arrays. Try calling it directly (`json-api`); if it needs a token or cookie, read it from the page (`intercept`).
- **No location filter on the site**: read the whole board and let the market matcher keep the country's rows. Set `maxPages` high enough to cover the board and expect a slow site.
- **Location text that names no place in the market** ("2 Locations", "Remote"): add `inCountryOnly: true` only when the request itself filters by country; otherwise those rows are dropped.
- **French, German or other local-language titles**: search with the local-language query alternatives from the search plan.
- **An ATS link on the careers page** (`*.myworkdayjobs.com`, `boards.greenhouse.io`, ...): `capture` reports it in `atsHints`; use `ats-boards-search` instead.

## Not scrapable (record per country)

Employers whose sites are blocked or disallowed go in `07-markets/<cc>/employers.md` § Not added, with the vendor, date and fallback. Typical causes seen: a Radware, Cloudflare, PerimeterX or AWS WAF challenge on the careers host; robots.txt disallowing the search path; a host that doesn't resolve; captures that stall.

## ATS fingerprints (`atsHints`)

`capture` flags these hosts: greenhouse.io, lever.co, ashbyhq.com, myworkdayjobs.com, smartrecruiters.com, oraclecloud.com (Oracle Recruiting), njoyn.com (all → `ats-boards-search`); icims.com, taleo.net, successfactors / sapsf, phenompeople.com, avature.net, eightfold.ai, jobvite.com, workable.com, dayforcehcm.com, ultipro / ukg, bamboohr.com, teamtailor.com.
