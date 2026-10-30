# Market research guide

How `/market-setup` researches a country. Read the section for the step you're on. Named sources and examples here are **starting points, not facts**: confirm each against the source itself and record the date, because URLs, rules and rankings change.

---

## Job boards

### Finding the biggest boards

Work through these and cross-check; a board that shows up in several is a safe bet.

1. **Public employment service.** Most countries run a national job bank (search "<country> public employment service job bank" or the labour ministry's site). Record whether employers must advertise there as part of a work-permit process; if so, it doubles as a sponsorship signal.
2. **Official or industry surveys** of how people find jobs (national statistics offices, recruitment-industry associations). These give real reach figures.
3. **Traffic rankings:** public "top websites by category" pages for the country's Jobs and Employment category. Rough, but comparable across boards; record the source and date.
4. **The candidate's field:** niche boards for their sector (tech, finance, public sector, startups, remote) via searches like "<country> <field> job board" and "best job sites for <role> in <country>". Treat listicles as leads to verify, not evidence.
5. **What employers use:** check 5-10 target employers' careers pages; the boards they cross-post to show up in their "find us on" links and posting footers.
6. **The candidate.** Ask which boards they already use and what worked.

Examples of well-known boards, to verify per market (not a ranking): LinkedIn and Indeed (country domains) almost everywhere; Glassdoor; StepStone (several European countries); Seek (Australia, New Zealand); Naukri (India); Reed, Totaljobs and CV-Library (UK); Job Bank (Canada); USAJOBS (US federal); Welcome to the Jungle and APEC (France); Jobindex and Jobnet (Denmark, shipped as CLIs in ai-job-search); the Bundesagentur für Arbeit Jobbörse (Germany); Platsbanken (Sweden).

### Checking access (every board)

1. **robots.txt:** fetch `https://<host>/robots.txt` (`curl -s https://<host>/robots.txt`). Read the `User-agent: *` group (and any group naming AI or generic crawlers). Test the actual search path and posting path against the `Disallow` and `Allow` prefixes; the most specific match wins. Record both verdicts and today's date.
2. **Terms of use:** search the terms page for "automated", "scrape", "crawl", "robot", "bot". A clause forbidding automated access means coverage is `websearch` or `manual`, whatever robots.txt says.
3. **API or feed:** look for a documented public API, RSS or XML feeds, or partner programmes. A documented public endpoint is always preferred over parsing pages.
4. **Login wall:** does search or a full posting need an account? If so, `manual`.
5. **Search URL pattern:** run a search on the site and record the URL parameters for keywords, location, posting age and pagination, so the plan can give exact links even for `manual` boards.

---

## ATS platforms

Employers' own boards are the most reliable source: no duplicates, no reposting delays, and the posting text the employer wrote.

1. Open 10-20 target employers' careers pages and follow a job link. The host or page source names the ATS (e.g. `boards.greenhouse.io`, `jobs.lever.co`, `jobs.ashbyhq.com`, `jobs.smartrecruiters.com`, `*.myworkdayjobs.com`, `*.jobs.personio.de`, `*.recruitee.com`, `apply.workable.com`, `*.teamtailor.com`, `*.bamboohr.com`, Oracle, SAP SuccessFactors, iCIMS, Taleo).
2. Tally which platforms are common in this country and sector; local platforms matter (Personio and Recruitee are common in parts of Europe, Teamtailor in the Nordics).
3. For each platform, record whether it has a public job-board endpoint and its pattern. Widely used public ones include:
   - Greenhouse: `https://boards-api.greenhouse.io/v1/boards/<token>/jobs`
   - Lever: `https://api.lever.co/v0/postings/<company>`
   - Ashby: `https://api.ashbyhq.com/posting-api/job-board/<name>`
   - SmartRecruiters: `https://api.smartrecruiters.com/v1/companies/<id>/postings`
   - Personio: `https://<company>.jobs.personio.de/xml`
   Confirm each against the platform's docs and the host's robots.txt before relying on it. For a platform without a documented endpoint, record `unknown` rather than guessing one.
4. The board id or token is the path segment in the employer's job links; record it in `employers.md`.

---

## Seed employers

Aim for 20-60, in this order:

1. The candidate's named target companies (`targets.md`).
2. When sponsorship is needed: employers on the country's public sponsor list (below), filtered to the candidate's occupation and cities, largest recent volume first.
3. The main employers in the candidate's target sectors in their cities (industry associations, "largest <sector> employers in <city>", stock-exchange listings for the sector).
4. Employers seen hiring for the candidate's titles on the top boards from Step 1.

For each: careers page, ATS and board id, approximate open roles for the candidate's titles if visible, sponsorship evidence (source and period), robots.txt verdict, date.

---

## Work authorization

Official government sources only for the rules; third-party summaries (law firms, consultancies) may point you to them and are marked `verify` when used alone.

Record for the candidate's situation:

1. **Employer-supported routes:** the named permits or visas an employer can use for a worker like the candidate, with the conditions that depend on the job: eligible occupations and their codes (the country's occupation classification), salary thresholds, whether a labour-market test or advertising is required, fees and service standards, and what the employer must do (register as a sponsor, file a benefits plan, ...).
2. **Routes that depend on the candidate:** language tests, recognised qualifications, regional programmes, routes for people already in the country (changing employer, interim authorization). Mark the ones that could open with an action (e.g. a language test).
3. **Permanent residence links:** whether skilled work under a permit counts towards permanent residence, and how much is needed; it affects which offers are worth more.
4. **Public sponsor data.** Starting points known to exist (check current location and terms):
   - UK: the Home Office's "Register of licensed sponsors: workers" (gov.uk), downloadable.
   - Canada: ESDC's "Positive Labour Market Impact Assessment (LMIA) employers list" (open.canada.ca), by quarter, with occupation codes and stream (including the Global Talent Stream).
   - United States: the Department of Labor's OFLC disclosure data (H-1B LCA files) and USCIS's H-1B Employer Data Hub.
   - Netherlands: the IND's public register of recognised sponsors.
   - Ireland: the Department of Enterprise's yearly "Permits issued to companies" spreadsheet (enterprise.gov.ie, employment permit statistics).
   - New Zealand: Immigration New Zealand's accredited employer list (immigration.govt.nz), searchable by employer name only, no bulk download; some accredited employers opt out of it, so a missing name proves nothing.
   - Countries without a public list (e.g. Germany for the EU Blue Card): record "no public employer list", and use the job-bank and posting-wording signals instead.
5. **Posting wording gate.** Collect real phrases from postings in that country and classify them FAIL / FLAG / PASS / silent, as in the template. Local-language phrases too (e.g. the local words for "permanent resident", "work permit required", "sponsorship").

End the section with: "Summary of official sources, not legal advice. Confirm your case with a licensed <adviser type>."

---

## Norms

- **Language:** official and working languages; sample 20-30 postings for the candidate's titles and count how many require the local language (and at what level); collect the local-language titles and keywords for the candidate's roles.
- **CV and application:** expected length, photo and personal details (date of birth, marital status, nationality: expected, optional or discouraged, and any anti-discrimination rules), date format, whether a standard format is common (e.g. Europass), cover-letter expectations, references, common application-form questions.
- **Process and timing:** typical rounds, take-home tests, notice periods, hiring seasons.
- **Salary:** pay-transparency laws for postings (where they apply and from when); public wage data for the candidate's occupation code and cities (government statistics first, then salary sites with their method stated).
