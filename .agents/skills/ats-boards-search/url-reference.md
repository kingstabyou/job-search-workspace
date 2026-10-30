# ATS Boards Search - Endpoint Reference

All endpoints are public, unauthenticated job-board APIs that the vendors provide for embedding career pages. Recorded from live responses in October 2026; re-check a vendor's response shape when its adapter starts failing.

`{cc}` below is the market's ISO country code. Country ids inside Workday and Oracle are tenant data, so the CLI looks them up per site and never hard-codes them.

## Greenhouse

| Purpose | Request |
|---------|---------|
| Board meta (name) | `GET https://boards-api.greenhouse.io/v1/boards/{slug}` -> `{ name, content }`, 404 if no board |
| List | `GET https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=false` -> `{ jobs: [...] }` |
| Detail | `GET https://boards-api.greenhouse.io/v1/boards/{slug}/jobs/{id}?content=true` |

Job fields: `id, title, absolute_url, location.name, first_published, updated_at, company_name`; detail adds `content` (**entity-escaped** HTML), `departments[].name`, `offices[].name/location`. `absolute_url` may point at the employer's own site (`<employer>.com/jobs/search?gh_jid=...`), which is why `detail` resolves `gh_jid` URLs only for registered boards. No country field: the location text decides.

## Lever

| Purpose | Request |
|---------|---------|
| List | `GET https://api.lever.co/v0/postings/{slug}?mode=json` -> array (`[]` for unknown slugs, not 404) |
| Detail | `GET https://api.lever.co/v0/postings/{slug}/{id}?mode=json` |

Fields: `id, text (title), hostedUrl, applyUrl, createdAt (epoch ms), workplaceType, country (ISO code), categories{location, allLocations, team, department, commitment}, descriptionPlain, lists[{text, content}], additionalPlain, salaryDescriptionPlain`. EU boards live on `api.eu.lever.co`; add support if a target employer uses one.

## Ashby

| Purpose | Request |
|---------|---------|
| List + detail | `GET https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true` -> `{ jobs, apiVersion }` |

Fields: `id, title, department, team, employmentType (FullTime/Contract/...), location, secondaryLocations[].location, publishedAt, isListed, isRemote, workplaceType, address.postalAddress.addressCountry (a country name), jobUrl, applyUrl, descriptionHtml, descriptionPlain, compensation.compensationTierSummary`. There is no single-posting endpoint; detail filters the board.

## SmartRecruiters

| Purpose | Request |
|---------|---------|
| List | `GET https://api.smartrecruiters.com/v1/companies/{slug}/postings?country={cc}&limit=100&offset=N` -> `{ totalFound, content: [...] }` |
| Detail | `GET https://api.smartrecruiters.com/v1/companies/{slug}/postings/{id}` |

Fields: `id, name (title), releasedDate, company{identifier,name}, location{city, region, country (lower-case ISO), remote, fullLocation}, department.label, typeOfEmployment.label`; detail adds `jobAd.sections{companyDescription, jobDescription, qualifications, additionalInformation}{title, text(html)}`, `applyUrl`, `postingUrl`. Slugs are case-sensitive identifiers (often with a digit suffix, e.g. `Acme2`).

## Workday

Career site `https://{tenant}.wd{N}.myworkdayjobs.com/[{locale}/]{site}`; JSON under `/wday/cxs/{tenant}/{site}`.

| Purpose | Request |
|---------|---------|
| List / search | `POST /wday/cxs/{tenant}/{site}/jobs` body `{"appliedFacets":{...},"limit":20,"offset":N,"searchText":"..."}` -> `{ total, jobPostings, facets }` |
| Detail | `GET /wday/cxs/{tenant}/{site}{externalPath}` -> `{ jobPostingInfo: {...} }` |

- `limit` max 20 per request.
- **Country filter:** the facet value whose descriptor is the market's country name under any facet parameter containing "country" (seen as `locationCountry`, `Location_Country`, `Country`, `Country_and_Jurisdiction` and longer custom names, often nested inside `locationMainGroup`). Pass `appliedFacets: { <param>: ["<id>"] }`.
- **No country facet:** single-country employers' boards are all in one country: set `allInCountry: true` (rows naming a clearly foreign office are still dropped). Global boards without one get `requireLocation: true`: the CLI first looks for a location facet whose values name places in the market (e.g. a `locations` value "Toronto, ON") and requests only those; without one it reads the whole board and keeps only rows naming a place in the market, so "2 Locations" rows are dropped.
- List fields: `title, externalPath, locationsText ("2 Locations" when several), postedOn ("Posted Yesterday", "Posted 18 Days Ago", "Posted 30+ Days Ago"), remoteType, bulletFields[0] (req id)`.
- Detail fields: `title, jobDescription (HTML), location, additionalLocations, postedOn, startDate, timeType, remoteType, externalUrl, country.descriptor`.
- robots.txt on Workday hosts usually reads `Allow: /<site>/`, `Disallow: /refreshFacet/`; check it per host.
- Text search is not a country filter: an office address can contain another country's name (a street called "Canada Square" in London, say). Always use the facet.

To add a Workday employer: open their careers page, follow a job link to `*.myworkdayjobs.com`, and read host, tenant (subdomain) and site (path segment before `/job/`). Probe with:

```bash
curl -s -X POST -H "Content-Type: application/json" -d '{"appliedFacets":{},"limit":1,"offset":0,"searchText":""}' https://<host>/wday/cxs/<tenant>/<site>/jobs
```

Then look at `facets` for a country parameter. If there is none, decide between `allInCountry` and `requireLocation` from where the employer has offices. A 422 or 404 means the tenant or site is wrong.

## Oracle Recruiting Cloud

Candidate Experience site `https://{pod}.fa.{region}.oraclecloud.com/hcmUI/CandidateExperience/{lang}/sites/{site}`; posting `.../job/{Id}`. JSON under `/hcmRestApi/resources/latest`, no auth.

| Purpose | Request |
|---------|---------|
| List / search | `GET /recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber={site},facetsList=LOCATIONS,selectedLocationsFacet={id},keyword="{text}",limit=25,offset=N,sortBy=POSTING_DATES_DESC` -> `items[0]` with `TotalJobsCount`, `requisitionList[]`, `locationsFacet[]` |
| Detail | `GET /recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id="{Id}",siteNumber={site}` -> `items[0]` |

- **Country filter:** the `locationsFacet` value whose `Name` is exactly the country (country level; region and city values like "BC, Canada" also exist).
- List fields: `Id, Title, PostedDate, PrimaryLocation, PrimaryLocationCountry (ISO code), WorkplaceTypeCode, JobSchedule, JobFamily, secondaryLocations[].{Name, CountryCode}`.
- Detail fields: `ExternalDescriptionStr`, `ExternalResponsibilitiesStr`, `ExternalQualificationsStr` (HTML), `ExternalPostedStartDate`, `JobSchedule`, `WorkplaceType`, `JobFunction`, and the contact fields `HiringManager`, `ExternalContactName`, `ExternalContactEmail` (usually empty).
- `keyword` matches the whole posting, not only the title; the CLI's title filter narrows afterwards.
- Some tenants answer robots.txt with a WAF 403; permission can't be confirmed then, so leave those employers to other portals.

## Njoyn

Server-rendered HTML on `https://{host}/corp/xweb/xweb.asp` (client id `clid`).

| Purpose | Request |
|---------|---------|
| List | `POST ?NTKN=c&clid={clid}&Page=joblisting&lang=1`, form body `Inp_country={cc}&pn=<page>&s= EnterDate Desc ` -> HTML table, 50 rows a page, a `javascript:gotopage(<n+1>)` link while more remain |
| Detail | `GET ?NTKN=c&clid={clid}&Page=JobDetails&Jobid=<J1026-0818>&lang=1` (the `BRID` parameter in shared links isn't needed) |

- Row: `<tr HasMultipleLocations='0|1' RemoteWork='True|False' CountryIDs='CA'>` with cells Position ID (link), Title, Category, City, Country (`<td name='CountryCell'>`).
- Requisition ids look like `J<MM><YY>-<n>`: J1026-0818 was opened in October 2026. The list shows no date.
- Detail page: schema.org `JobPosting` JSON-LD (`title`, `datePosted`, `validThrough`, `employmentType`, `jobLocation.address`), `<span class="bolder">Main location:</span>` / `Alternate Location(s):` / `Employment Type:` / `Category:` fields, body in `<div class="job-posting-content">` up to `</section>`. Salary, when given, is in the body text.
- Some Njoyn hosts put a bot challenge in front of headless browsers but serve plain HTTP requests. Check robots.txt per host.

## Adding another ATS

Look for the vendor's documented public job-board or embed API (the one their career-page widget calls). Write an adapter in `src/ats.ts` with a `<name>List(c, m)` and `<name>Detail(c, id, m)` pair returning `Posting` / `PostingDetail`. Filter by country server-side where the API allows it, and set `inCountry` from the market matcher otherwise. Then add a URL pattern to `parseRef` in `src/commands/detail.ts` and a section here.
