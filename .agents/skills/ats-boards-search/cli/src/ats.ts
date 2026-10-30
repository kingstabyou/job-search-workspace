// One adapter per applicant tracking system. Each lists a company's public job
// board and normalises postings to the portal-skill result shape. All endpoints
// are the public, unauthenticated job-board APIs these vendors provide for
// embedding career pages. Which country counts is decided by a Matcher built from the
// registry's market block (market.ts); detail lookups without a market pass null and
// report inCountry: null.

import {
  decodeHtmlEntities,
  htmlToText,
  jsonFetch,
  textFetch,
  toIsoDate,
  workdayPostedToDate,
} from "./helpers.js"
import { namesForeignPlace, type Matcher } from "./market.js"
import type { Company } from "./registry.js"

export type AtsName = "greenhouse" | "lever" | "ashby" | "smartrecruiters" | "workday" | "oracle" | "njoyn"
export const ATS_NAMES: AtsName[] = ["greenhouse", "lever", "ashby", "smartrecruiters", "workday", "oracle", "njoyn"]

export interface Posting {
  id: string // "<ats>:<board>:<job id>", accepted by `detail`
  title: string
  company: string
  location: string | null
  date: string | null
  url: string
  applyUrl: string | null
  ats: AtsName
  department: string | null
  employmentType: string | null
  remote: boolean | null
  inCountry: boolean | null // in the market's country; null when no market was given (detail without --country)
  sponsor: boolean // the registry records sponsorship evidence for this employer
  tags: string[]
  /** Njoyn lists carry no posted date: "YYYY-MM" decoded from the requisition id (J1026-0818 = 2026-10). */
  requisitionMonth?: string
}

export interface PostingDetail extends Posting {
  description: string | null
  compensation: string | null
  /** People the board itself names for this posting (Oracle: hiring manager, recruiting contact). */
  contacts?: Array<{ name: string | null; role: string; email: string | null }>
}

type Base = Pick<Posting, "company" | "sponsor" | "tags">
const base = (c: Company): Base => ({ company: c.name, sponsor: !!c.sponsor, tags: c.tags ?? [] })

// ---------------------------------------------------------------- Greenhouse

interface GhJob {
  id: number
  title: string
  absolute_url: string
  location?: { name?: string }
  updated_at?: string
  first_published?: string
  content?: string
  departments?: Array<{ name: string }>
  offices?: Array<{ name: string; location?: string | null }>
}

function ghPosting(c: Company, slug: string, j: GhJob, m: Matcher | null): Posting {
  const offices = (j.offices ?? []).map((o) => [o.name, o.location].filter(Boolean).join(" ")).join("; ")
  const location = j.location?.name?.trim() || null
  return {
    id: `greenhouse:${slug}:${j.id}`,
    title: j.title.trim(),
    ...base(c),
    location,
    date: toIsoDate(j.first_published ?? j.updated_at),
    url: j.absolute_url,
    applyUrl: j.absolute_url,
    ats: "greenhouse",
    department: j.departments?.[0]?.name ?? null,
    employmentType: null,
    remote: location ? /remote/i.test(location) : null,
    inCountry: m ? m.text(location) || m.text(offices) : null,
  }
}

async function greenhouseList(c: Company, m: Matcher | null): Promise<Posting[]> {
  const slug = c.slug!
  const data = await jsonFetch<{ jobs: GhJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=false`)
  return (data?.jobs ?? []).map((j) => ghPosting(c, slug, j, m))
}

async function greenhouseDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  const slug = c.slug!
  const j = await jsonFetch<GhJob>(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${jobId}?content=true`)
  if (!j) return null
  return { ...ghPosting(c, slug, j, m), description: htmlToText(j.content), compensation: null }
}

// ---------------------------------------------------------------- Lever

interface LeverJob {
  id: string
  text: string
  hostedUrl: string
  applyUrl?: string
  createdAt?: number
  workplaceType?: string
  country?: string
  categories?: { location?: string; team?: string; department?: string; commitment?: string; allLocations?: string[] }
  descriptionPlain?: string
  lists?: Array<{ text: string; content: string }>
  additionalPlain?: string
  salaryDescriptionPlain?: string
}

function leverPosting(c: Company, slug: string, j: LeverJob, m: Matcher | null): Posting {
  const locs = [j.categories?.location, ...(j.categories?.allLocations ?? [])].filter(Boolean) as string[]
  const location = [...new Set(locs)].join("; ") || null
  return {
    id: `lever:${slug}:${j.id}`,
    title: j.text.trim(),
    ...base(c),
    location,
    date: toIsoDate(j.createdAt),
    url: j.hostedUrl,
    applyUrl: j.applyUrl ?? j.hostedUrl,
    ats: "lever",
    department: j.categories?.department ?? j.categories?.team ?? null,
    employmentType: j.categories?.commitment ?? null,
    remote: j.workplaceType ? j.workplaceType === "remote" : null,
    inCountry: m ? m.isCountry(j.country) || m.text(location) : null,
  }
}

async function leverList(c: Company, m: Matcher | null): Promise<Posting[]> {
  const slug = c.slug!
  const data = await jsonFetch<LeverJob[]>(`https://api.lever.co/v0/postings/${slug}?mode=json`)
  return (data ?? []).map((j) => leverPosting(c, slug, j, m))
}

async function leverDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  const slug = c.slug!
  const j = await jsonFetch<LeverJob>(`https://api.lever.co/v0/postings/${slug}/${jobId}?mode=json`)
  if (!j) return null
  const lists = (j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content) ?? ""}`).join("\n\n")
  const description = [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join("\n\n").trim() || null
  return { ...leverPosting(c, slug, j, m), description, compensation: j.salaryDescriptionPlain ?? null }
}

// ---------------------------------------------------------------- Ashby

interface AshbyJob {
  id: string
  title: string
  department?: string
  team?: string
  employmentType?: string
  location?: string
  secondaryLocations?: Array<{ location?: string }>
  publishedAt?: string
  isListed?: boolean
  isRemote?: boolean
  workplaceType?: string
  address?: { postalAddress?: { addressCountry?: string; addressRegion?: string; addressLocality?: string } }
  jobUrl: string
  applyUrl?: string
  descriptionPlain?: string
  compensation?: { compensationTierSummary?: string }
}

function ashbyPosting(c: Company, slug: string, j: AshbyJob, m: Matcher | null): Posting {
  const locs = [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean) as string[]
  const location = [...new Set(locs)].join("; ") || null
  const country = j.address?.postalAddress?.addressCountry ?? ""
  return {
    id: `ashby:${slug}:${j.id}`,
    title: j.title.trim(),
    ...base(c),
    location,
    date: toIsoDate(j.publishedAt),
    url: j.jobUrl,
    applyUrl: j.applyUrl ?? j.jobUrl,
    ats: "ashby",
    department: j.department ?? j.team ?? null,
    employmentType: j.employmentType ?? null,
    remote: j.isRemote ?? null,
    inCountry: m ? m.isCountry(country) || m.text(country) || m.text(location) : null,
  }
}

async function ashbyBoard(slug: string): Promise<AshbyJob[]> {
  const data = await jsonFetch<{ jobs: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`,
  )
  return (data?.jobs ?? []).filter((j) => j.isListed !== false)
}

async function ashbyList(c: Company, m: Matcher | null): Promise<Posting[]> {
  const slug = c.slug!
  return (await ashbyBoard(slug)).map((j) => ashbyPosting(c, slug, j, m))
}

async function ashbyDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  const slug = c.slug!
  const j = (await ashbyBoard(slug)).find((x) => x.id === jobId)
  if (!j) return null
  return {
    ...ashbyPosting(c, slug, j, m),
    description: j.descriptionPlain?.trim() || null,
    compensation: j.compensation?.compensationTierSummary ?? null,
  }
}

// ---------------------------------------------------------------- SmartRecruiters

interface SrJob {
  id: string
  name: string
  releasedDate?: string
  company?: { identifier?: string; name?: string }
  location?: { city?: string; region?: string; country?: string; remote?: boolean; fullLocation?: string }
  department?: { label?: string }
  typeOfEmployment?: { label?: string }
  jobAd?: { sections?: Record<string, { title?: string; text?: string }> }
  applyUrl?: string
  postingUrl?: string
}

function srPosting(c: Company, slug: string, j: SrJob, m: Matcher | null): Posting {
  const loc = j.location
  const location = loc?.fullLocation ?? ([loc?.city, loc?.region, loc?.country?.toUpperCase()].filter(Boolean).join(", ") || null)
  const url = j.postingUrl ?? `https://jobs.smartrecruiters.com/${slug}/${j.id}`
  return {
    id: `smartrecruiters:${slug}:${j.id}`,
    title: j.name.trim(),
    ...base(c),
    location,
    date: toIsoDate(j.releasedDate),
    url,
    applyUrl: j.applyUrl ?? url,
    ats: "smartrecruiters",
    department: j.department?.label ?? null,
    employmentType: j.typeOfEmployment?.label ?? null,
    remote: loc?.remote ?? null,
    inCountry: m ? m.isCountry(loc?.country) || m.text(location) : null,
  }
}

async function smartrecruitersList(c: Company, m: Matcher | null): Promise<Posting[]> {
  const slug = c.slug!
  const out: Posting[] = []
  // country=<cc> filters server-side; page through up to 500 postings.
  const country = m ? `country=${m.country.toLowerCase()}&` : ""
  for (let offset = 0; offset < 500; offset += 100) {
    const data = await jsonFetch<{ content: SrJob[]; totalFound: number }>(
      `https://api.smartrecruiters.com/v1/companies/${slug}/postings?${country}limit=100&offset=${offset}`,
    )
    const page = data?.content ?? []
    out.push(...page.map((j) => srPosting(c, slug, j, m)))
    if (!data || offset + 100 >= data.totalFound || page.length === 0) break
  }
  return out
}

async function smartrecruitersDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  const slug = c.slug!
  const j = await jsonFetch<SrJob>(`https://api.smartrecruiters.com/v1/companies/${slug}/postings/${jobId}`)
  if (!j) return null
  const sections = Object.values(j.jobAd?.sections ?? {})
    .map((s) => [s.title, htmlToText(s.text)].filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n")
  return { ...srPosting(c, slug, j, m), description: sections || null, compensation: null }
}

// ---------------------------------------------------------------- Workday

interface WdListJob {
  title: string
  externalPath: string
  locationsText?: string
  postedOn?: string
  remoteType?: string
  bulletFields?: string[]
}

interface WdFacetValue {
  descriptor?: string
  id?: string
  facetParameter?: string
  values?: WdFacetValue[]
}

interface WdDetail {
  jobPostingInfo?: {
    id?: string
    title: string
    jobDescription?: string
    location?: string
    additionalLocations?: string[]
    postedOn?: string
    startDate?: string
    timeType?: string
    remoteType?: string
    externalUrl?: string
    country?: { descriptor?: string }
  }
}

function wdBase(c: Company): string {
  const w = c.workday!
  return `https://${w.host}/wday/cxs/${w.tenant}/${w.site}`
}

/** Find Workday's internal id for the market's country facet (ids are tenant data, so look it up). */
export function findCountryFacet(facets: WdFacetValue[], m: Matcher): { param: string; id: string } | null {
  const stack: Array<WdFacetValue & { parentParam?: string }> = facets.map((f) => ({ ...f }))
  while (stack.length) {
    const f = stack.pop()!
    for (const v of f.values ?? []) {
      if (v.facetParameter) stack.push({ ...v })
      else if (f.facetParameter && /country/i.test(f.facetParameter) && m.isCountry(v.descriptor) && v.id) {
        return { param: f.facetParameter, id: v.id }
      }
    }
  }
  return null
}

/**
 * Global boards without a country facet often still have a location facet ("Toronto, ON").
 * Collect every value that names a place in the market so the request asks only for those.
 */
export function findLocationFacet(facets: WdFacetValue[], m: Matcher): { param: string; ids: string[] } | null {
  const stack: WdFacetValue[] = facets.map((f) => ({ ...f }))
  let param: string | null = null
  const ids: string[] = []
  while (stack.length) {
    const f = stack.pop()!
    for (const v of f.values ?? []) {
      if (v.facetParameter) stack.push({ ...v })
      else if (f.facetParameter && /location/i.test(f.facetParameter) && v.id && m.text(v.descriptor)) {
        // Workday applies one parameter per request, so keep the first location facet that matches.
        if (param === null) param = f.facetParameter
        if (param === f.facetParameter) ids.push(v.id)
      }
    }
  }
  return param ? { param, ids } : null
}

/**
 * Whether a Workday row is in the market. Facet-filtered rows are. On allInCountry boards a row
 * is dropped only when it names a foreign office; on requireLocation boards (global employers
 * without a country facet) it must name a place in the market.
 */
export function workdayRowInCountry(
  w: NonNullable<Company["workday"]>,
  locationsText: string | undefined,
  facetFiltered: boolean,
  m: Matcher,
): boolean {
  if (facetFiltered || m.text(locationsText)) return true
  return !w.requireLocation && !namesForeignPlace(locationsText, m)
}

function wdPosting(c: Company, j: WdListJob, today: Date, facetFiltered: boolean, m: Matcher): Posting {
  const w = c.workday!
  const jobId = j.bulletFields?.[0] ?? j.externalPath.split("_").pop() ?? j.externalPath
  return {
    id: `workday:${c.key}:${j.externalPath}`,
    title: j.title.trim(),
    ...base(c),
    location: j.locationsText ?? null,
    date: workdayPostedToDate(j.postedOn, today),
    url: `https://${w.host}/${w.site}${j.externalPath}`,
    applyUrl: `https://${w.host}/${w.site}${j.externalPath}/apply`,
    ats: "workday",
    department: j.bulletFields?.[1] ?? null,
    employmentType: null,
    remote: j.remoteType ? /remote/i.test(j.remoteType) : null,
    inCountry: workdayRowInCountry(w, j.locationsText, facetFiltered, m),
  }
}

async function workdayList(c: Company, m: Matcher, query?: string, maxJobs = 200): Promise<Posting[]> {
  const url = `${wdBase(c)}/jobs`
  const post = (body: unknown) =>
    jsonFetch<{ total: number; jobPostings: WdListJob[]; facets?: WdFacetValue[] }>(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
  const probe = await post({ appliedFacets: {}, limit: 1, offset: 0, searchText: "" })
  const country = probe?.facets ? findCountryFacet(probe.facets, m) : null
  // Single-country employers have no country facet: the whole board is in the market (allInCountry).
  // Global boards without one (requireLocation) are read whole and filtered per row.
  if (!country && !c.workday?.allInCountry && !c.workday?.requireLocation) return [] // no postings in this country on this site
  // requireLocation: prefer a location facet naming places in the market ("Toronto, ON")
  // over reading the whole global board; rows are still checked one by one.
  const cities = !country && c.workday?.requireLocation && probe?.facets ? findLocationFacet(probe.facets, m) : null
  const appliedFacets = country ? { [country.param]: [country.id] } : cities ? { [cities.param]: cities.ids } : {}
  const today = new Date()
  const out: Posting[] = []
  for (let offset = 0; offset < maxJobs; offset += 20) {
    const data = await post({ appliedFacets, limit: 20, offset, searchText: query ?? "" })
    const page = data?.jobPostings ?? []
    out.push(...page.map((j) => wdPosting(c, j, today, !!country || !!cities, m)))
    if (!data || page.length < 20 || offset + 20 >= data.total) break
  }
  return out
}

async function workdayDetail(c: Company, externalPath: string, m: Matcher | null): Promise<PostingDetail | null> {
  const d = await jsonFetch<WdDetail>(`${wdBase(c)}${externalPath}`)
  const i = d?.jobPostingInfo
  if (!i) return null
  const w = c.workday!
  const location = [i.location, ...(i.additionalLocations ?? [])].filter(Boolean).join("; ") || null
  return {
    id: `workday:${c.key}:${externalPath}`,
    title: i.title.trim(),
    ...base(c),
    location,
    date: i.startDate ?? workdayPostedToDate(i.postedOn),
    url: i.externalUrl ?? `https://${w.host}/${w.site}${externalPath}`,
    applyUrl: `${i.externalUrl ?? `https://${w.host}/${w.site}${externalPath}`}/apply`,
    ats: "workday",
    department: null,
    employmentType: i.timeType ?? null,
    remote: i.remoteType ? /remote/i.test(i.remoteType) : null,
    inCountry: m ? m.isCountry(i.country?.descriptor) || m.text(location) : null,
    description: htmlToText(i.jobDescription),
    compensation: null,
  }
}

// ---------------------------------------------------------------- Oracle Recruiting Cloud
//
// Oracle HCM "Candidate Experience" sites: https://<pod>.fa.<region>.oraclecloud.com/hcmUI/CandidateExperience/en/sites/<site>
// JSON under /hcmRestApi/resources/latest: recruitingCEJobRequisitions (list, finder=findReqs)
// and recruitingCEJobRequisitionDetails (detail, finder=ById). The country filter is the
// country-level value of the locations facet, looked up per site (ids are tenant data).

interface OrReq {
  Id: string
  Title: string
  PostedDate?: string | null
  PrimaryLocation?: string | null
  PrimaryLocationCountry?: string | null
  WorkplaceTypeCode?: string | null
  JobSchedule?: string | null
  JobFamily?: string | null
  secondaryLocations?: Array<{ Name?: string | null; CountryCode?: string | null }>
}

interface OrSearch {
  TotalJobsCount?: number
  requisitionList?: OrReq[]
  locationsFacet?: Array<{ Id: number | string; Name?: string | null; TotalCount?: number }>
}

interface OrDetail {
  Id: string
  Title: string
  ExternalPostedStartDate?: string | null
  PrimaryLocation?: string | null
  PrimaryLocationCountry?: string | null
  JobSchedule?: string | null
  WorkplaceType?: string | null
  JobFunction?: string | null
  ExternalDescriptionStr?: string | null
  ExternalResponsibilitiesStr?: string | null
  ExternalQualificationsStr?: string | null
  HiringManager?: string | null
  ExternalContactName?: string | null
  ExternalContactEmail?: string | null
  secondaryLocations?: Array<{ Name?: string | null }>
}

const orApi = (c: Company) => `https://${c.oracle!.host}/hcmRestApi/resources/latest`
const orJobUrl = (c: Company, id: string) => `https://${c.oracle!.host}/hcmUI/CandidateExperience/en/sites/${c.oracle!.site}/job/${id}`

/** Build a findReqs URL. Oracle's finder takes comma-separated name=value pairs; quote the keyword. */
export function oracleSearchUrl(
  host: string,
  site: string,
  opts: { offset: number; limit: number; locationFacetId?: string; keyword?: string; facets?: boolean },
): string {
  const parts = [`siteNumber=${site}`]
  if (opts.facets) parts.push("facetsList=LOCATIONS")
  if (opts.locationFacetId) parts.push(`selectedLocationsFacet=${opts.locationFacetId}`)
  if (opts.keyword) parts.push(`keyword=${encodeURIComponent(`"${opts.keyword.replace(/"/g, "")}"`)}`)
  parts.push(`limit=${opts.limit}`, `offset=${opts.offset}`, "sortBy=POSTING_DATES_DESC")
  return (
    `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions` +
    `?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;${parts.join(",")}`
  )
}

/** The id of the market's country-level value in the locations facet, if the site has one. */
export function oracleCountryFacetId(facet: OrSearch["locationsFacet"], m: Matcher): string | null {
  const v = (facet ?? []).find((f) => m.isCountry(f.Name))
  return v ? String(v.Id) : null
}

function orPosting(c: Company, r: OrReq, facetFiltered: boolean, m: Matcher): Posting {
  const others = (r.secondaryLocations ?? []).map((l) => l.Name).filter(Boolean)
  const location = [r.PrimaryLocation, ...others].filter(Boolean).join("; ") || null
  const anyHere = m.isCountry(r.PrimaryLocationCountry) || (r.secondaryLocations ?? []).some((l) => m.isCountry(l.CountryCode))
  return {
    id: `oracle:${c.key}:${r.Id}`,
    title: r.Title.trim(),
    ...base(c),
    location,
    date: toIsoDate(r.PostedDate ?? undefined),
    url: orJobUrl(c, r.Id),
    applyUrl: orJobUrl(c, r.Id),
    ats: "oracle",
    department: r.JobFamily ?? null,
    employmentType: r.JobSchedule ?? null,
    remote: r.WorkplaceTypeCode ? /remote/i.test(r.WorkplaceTypeCode) : null,
    inCountry: facetFiltered || anyHere || m.text(location),
  }
}

async function oracleList(c: Company, m: Matcher, query?: string, maxJobs = 200): Promise<Posting[]> {
  const o = c.oracle!
  const probe = await jsonFetch<{ items?: OrSearch[] }>(oracleSearchUrl(o.host, o.site, { offset: 0, limit: 1, facets: true }))
  const countryId = oracleCountryFacetId(probe?.items?.[0]?.locationsFacet, m)
  if (!countryId) return [] // no postings in this country on this site
  const out: Posting[] = []
  for (let offset = 0; offset < maxJobs; offset += 25) {
    const data = await jsonFetch<{ items?: OrSearch[] }>(
      oracleSearchUrl(o.host, o.site, { offset, limit: 25, locationFacetId: countryId, keyword: query }),
    )
    const page = data?.items?.[0]
    const rows = page?.requisitionList ?? []
    out.push(...rows.map((r) => orPosting(c, r, true, m)))
    if (rows.length < 25 || offset + 25 >= (page?.TotalJobsCount ?? 0)) break
  }
  return out
}

async function oracleDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  const o = c.oracle!
  const id = encodeURIComponent(`"${jobId}"`)
  const d = await jsonFetch<{ items?: OrDetail[] }>(
    `${orApi(c)}/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=${id},siteNumber=${o.site}`,
  )
  const i = d?.items?.[0]
  if (!i) return null
  const location = [i.PrimaryLocation, ...(i.secondaryLocations ?? []).map((l) => l.Name)].filter(Boolean).join("; ") || null
  const description = [i.ExternalDescriptionStr, i.ExternalResponsibilitiesStr, i.ExternalQualificationsStr]
    .filter((s) => s && s.trim())
    .map((s) => htmlToText(s!))
    .join("\n\n")
  const contacts: NonNullable<PostingDetail["contacts"]> = []
  if (i.HiringManager) contacts.push({ name: i.HiringManager, role: "hiring-manager", email: null })
  if (i.ExternalContactName || i.ExternalContactEmail)
    contacts.push({ name: i.ExternalContactName ?? null, role: "recruiting-contact", email: i.ExternalContactEmail ?? null })
  return {
    id: `oracle:${c.key}:${i.Id}`,
    title: i.Title.trim(),
    ...base(c),
    location,
    date: toIsoDate(i.ExternalPostedStartDate ?? undefined),
    url: orJobUrl(c, i.Id),
    applyUrl: orJobUrl(c, i.Id),
    ats: "oracle",
    department: i.JobFunction ?? null,
    employmentType: i.JobSchedule ?? null,
    remote: i.WorkplaceType ? /remote/i.test(i.WorkplaceType) : null,
    inCountry: m ? m.isCountry(i.PrimaryLocationCountry) || m.text(location) : null,
    description: description || null,
    compensation: null,
    contacts,
  }
}

// ---------------------------------------------------------------- Njoyn
//
// Server-rendered career site (used by CGI, among others): https://<host>/corp/xweb/xweb.asp?clid=<clid>&page=joblisting.
// The list is a POST form (Inp_country=<cc>, pn=<page>; 50 rows a page, a NEXT link while more
// remain) and shows no posted date, so rows carry the month decoded from the requisition id.
// Posting pages embed schema.org JobPosting JSON-LD with datePosted. Headless browsers are
// challenged by the site's bot protection; plain requests are served, and robots.txt only
// disallows named SEO crawlers (checked 2026-10-18).

export interface NjoynRow {
  jobId: string
  title: string
  category: string | null
  city: string | null
  country: string | null
  countryIds: string[]
  remote: boolean
}

const njXweb = (c: Company) => `https://${c.njoyn!.host}/corp/xweb/xweb.asp`
export const njoynJobUrl = (host: string, clid: string, jobId: string) =>
  `https://${host}/corp/xweb/xweb.asp?NTKN=c&clid=${clid}&Page=JobDetails&Jobid=${jobId}&lang=1`

/** "J1026-0818" -> "2026-10"; null when the id doesn't follow CGI's J<MM><YY>-<n> pattern. */
export function njoynRequisitionMonth(jobId: string): string | null {
  const m = jobId.match(/^J(\d{2})(\d{2})-\d+$/i)
  if (!m || +m[1] < 1 || +m[1] > 12) return null
  return `20${m[2]}-${m[1]}`
}

const njCell = (html: string) => decodeHtmlEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() || null

/** Rows of the job-list table. */
export function parseNjoynRows(html: string): NjoynRow[] {
  const out: NjoynRow[] = []
  const re = /<tr\s+HasMultipleLocations='\d'\s+RemoteWork='(\w+)'\s+CountryIDs='([^']*)'>([\s\S]*?)<\/tr>/gi
  for (const m of html.matchAll(re)) {
    const cells = [...m[3].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => x[1])
    const id = cells[0]?.match(/Jobid=(J[\w-]+)/i)
    if (!id || cells.length < 5) continue
    out.push({
      jobId: id[1].toUpperCase(),
      title: njCell(cells[1]) ?? "",
      category: njCell(cells[2]),
      city: njCell(cells[3]),
      country: njCell(cells[4]),
      countryIds: m[2].split(",").map((s) => s.trim()).filter(Boolean),
      remote: /^true$/i.test(m[1]),
    })
  }
  return out
}

function njPosting(c: Company, r: NjoynRow, m: Matcher): Posting {
  const url = njoynJobUrl(c.njoyn!.host, c.njoyn!.clid, r.jobId)
  const location = [r.city, r.country].filter(Boolean).join(", ") || null
  return {
    id: `njoyn:${c.key}:${r.jobId}`,
    title: r.title,
    ...base(c),
    location,
    date: null,
    url,
    applyUrl: url,
    ats: "njoyn",
    department: r.category,
    employmentType: null,
    remote: r.remote,
    inCountry: m.isCountry(r.country) || r.countryIds.some((id) => m.isCountry(id)),
    requisitionMonth: njoynRequisitionMonth(r.jobId) ?? undefined,
  }
}

async function njoynList(c: Company, m: Matcher, maxPages = 20): Promise<Posting[]> {
  const n = c.njoyn!
  const out: Posting[] = []
  for (let pn = 1; pn <= maxPages; pn++) {
    if (pn > 1) await new Promise((r) => setTimeout(r, 1000))
    const body = new URLSearchParams({ Inp_country: m.country, pn: String(pn), s: " EnterDate Desc " })
    const html = await textFetch(`${njXweb(c)}?NTKN=c&clid=${n.clid}&Page=joblisting&lang=1`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    })
    if (!html) break
    const rows = parseNjoynRows(html)
    out.push(...rows.map((r) => njPosting(c, r, m)))
    if (rows.length === 0 || !html.includes(`gotopage(${pn + 1})`)) break
  }
  return out
}

interface NjoynLd {
  title?: string
  datePosted?: string
  validThrough?: string
  employmentType?: string
  jobLocation?: { address?: { addressLocality?: string; addressRegion?: string; addressCountry?: string } }
}

/** Parse a posting page; null when it has no job (closed or removed). */
export function parseNjoynDetail(
  html: string,
  m: Matcher | null,
): Omit<PostingDetail, "id" | "company" | "sponsor" | "tags" | "url" | "applyUrl" | "ats"> | null {
  let ld: NjoynLd = {}
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const v = JSON.parse(m[1])
      if (v?.["@type"] === "JobPosting") ld = v
    } catch {
      // Malformed JSON-LD: fall back to the page fields below.
    }
  }
  const h1 = html.match(/<section class="job-desc">[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/i)
  const title = (ld.title ?? (h1 ? njCell(h1[1]) : null))?.trim()
  if (!title) return null
  const field = (label: string) => {
    const m = html.match(new RegExp(`<span class="bolder">${label}:</span>(?:<!--[\\s\\S]*?-->)?\\s*<span[^>]*>([\\s\\S]*?)</span>`, "i"))
    return m ? m[1] : null
  }
  const main = field("Main location")
  const alternates = field("Alternate Location\\(s\\)")
  const location =
    [main ? njCell(main) : null, ...(alternates ? alternates.split(/<br\s*\/?>/i).map(njCell) : [])].filter(Boolean).join("; ") || null
  const content = html.match(/<div class="job-posting-content">([\s\S]*?)<\/section>/i)
  const description = content ? htmlToText(content[1]) : null
  const pay = (description ?? "").match(/estimate of the current range is\s+([^\n]*?\d[\d,]*\s*-\s*\$?[\d,]+(?:\s*[A-Z]{3})?)/i)
  const country = ld.jobLocation?.address?.addressCountry?.trim()
  return {
    title,
    location,
    date: toIsoDate(ld.datePosted),
    department: field("Category") ? njCell(field("Category")!) : null,
    employmentType: field("Employment Type") ? njCell(field("Employment Type")!) : (ld.employmentType ?? null),
    remote: null,
    inCountry: m ? m.isCountry(country) || m.text(location) : null,
    description,
    compensation: pay ? pay[1].trim() : null,
    contacts: [],
  }
}

async function njoynDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  const n = c.njoyn!
  const url = njoynJobUrl(n.host, n.clid, jobId)
  const html = await textFetch(url)
  const d = html ? parseNjoynDetail(html, m) : null
  if (!d) return null
  return { id: `njoyn:${c.key}:${jobId}`, ...base(c), ...d, url, applyUrl: url, ats: "njoyn" }
}

// ---------------------------------------------------------------- dispatch

export async function listPostings(c: Company, m: Matcher, query?: string): Promise<Posting[]> {
  switch (c.ats) {
    case "greenhouse":
      return greenhouseList(c, m)
    case "lever":
      return leverList(c, m)
    case "ashby":
      return ashbyList(c, m)
    case "smartrecruiters":
      return smartrecruitersList(c, m)
    case "workday":
      return workdayList(c, m, query)
    case "oracle":
      return oracleList(c, m, query)
    case "njoyn":
      return njoynList(c, m)
  }
}

export async function getDetail(c: Company, jobId: string, m: Matcher | null): Promise<PostingDetail | null> {
  switch (c.ats) {
    case "greenhouse":
      return greenhouseDetail(c, jobId, m)
    case "lever":
      return leverDetail(c, jobId, m)
    case "ashby":
      return ashbyDetail(c, jobId, m)
    case "smartrecruiters":
      return smartrecruitersDetail(c, jobId, m)
    case "workday":
      return workdayDetail(c, jobId, m)
    case "oracle":
      return oracleDetail(c, jobId, m)
    case "njoyn":
      return njoynDetail(c, jobId, m)
  }
}

// ---------------------------------------------------------------- detection

export interface DetectHit {
  ats: AtsName
  slug: string
  boardName: string | null
  jobs: number
  countryJobs: number // postings in the market's country (0 when no market was given)
}

/** Probe one slug on the four slug-addressable ATSs. Workday needs host/tenant/site and is added by hand. */
export async function probeSlug(slug: string, name: string, m: Matcher | null): Promise<DetectHit[]> {
  const c: Company = { key: slug, name, ats: "greenhouse", slug }
  const hits: DetectHit[] = []
  const attempt = async (ats: AtsName, fn: () => Promise<{ list: Posting[]; boardName: string | null }>) => {
    try {
      const { list, boardName } = await fn()
      if (list.length > 0) hits.push({ ats, slug, boardName, jobs: list.length, countryJobs: list.filter((p) => p.inCountry).length })
    } catch {
      // A failing probe just means "not on this ATS".
    }
  }
  await Promise.all([
    attempt("greenhouse", async () => {
      const meta = await jsonFetch<{ name?: string }>(`https://boards-api.greenhouse.io/v1/boards/${slug}`)
      if (!meta) return { list: [], boardName: null }
      return { list: await greenhouseList({ ...c, ats: "greenhouse" }, m), boardName: meta.name ?? null }
    }),
    attempt("lever", async () => ({ list: await leverList({ ...c, ats: "lever" }, m), boardName: null })),
    attempt("ashby", async () => ({ list: await ashbyList({ ...c, ats: "ashby" }, m), boardName: null })),
    attempt("smartrecruiters", async () => {
      const data = await jsonFetch<{ content: SrJob[] }>(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`)
      const list = (data?.content ?? []).map((j) => srPosting({ ...c, ats: "smartrecruiters" }, slug, j, m))
      return { list, boardName: data?.content?.[0]?.company?.name ?? null }
    }),
  ])
  return hits
}

/** Candidate board slugs for a company name: "Neo Financial Technologies Inc." -> neofinancial, neo-financial, neo. */
export function slugCandidates(name: string): string[] {
  const cleaned = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\(.*?\)/g, " ")
    .replace(/[^A-Za-z0-9& ]+/g, " ")
    .replace(/&/g, " and ")
    .toLowerCase()
  // Legal suffixes across markets plus generic words; they rarely appear in board slugs.
  const stop = new Set(["inc", "ltd", "ltee", "llc", "ulc", "corp", "corporation", "co", "company", "limited", "plc", "gmbh", "ag", "se", "sa", "sas", "sarl", "srl", "spa", "bv", "nv", "ab", "as", "asa", "oy", "pty", "pvt", "kk", "the", "of", "group", "technologies", "technology", "services", "solutions", "systems", "lp", "llp", "and"])
  const words = cleaned.split(/\s+/).filter(Boolean)
  const core = words.filter((w) => !stop.has(w))
  const out = new Set<string>()
  if (core.length) {
    out.add(core.join(""))
    out.add(core.join("-"))
    out.add(core[0])
  }
  if (words.length) out.add(words.filter((w) => !["inc", "ltd", "ulc", "corp", "llc", "limited", "plc", "gmbh", "ag"].includes(w)).join(""))
  return [...out].filter((s) => s.length >= 2).slice(0, 4)
}
