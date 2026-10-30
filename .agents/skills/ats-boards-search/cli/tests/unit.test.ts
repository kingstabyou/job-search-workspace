import { describe, expect, test } from "bun:test"
import { join } from "path"
import {
  htmlToText,
  looksNonPermanent,
  permitMentions,
  titleMatches,
  workdayPostedToDate,
  withinDays,
  withinRequisitionWindow,
} from "../src/helpers"
import {
  findCountryFacet,
  findLocationFacet,
  njoynRequisitionMonth,
  oracleCountryFacetId,
  oracleSearchUrl,
  parseNjoynDetail,
  parseNjoynRows,
  slugCandidates,
  workdayRowInCountry,
  type Posting,
} from "../src/ats"
import { englishName, makeMatcher, namesForeignPlace, type Market } from "../src/market"
import { ghJidCandidates, parseRef } from "../src/commands/detail"
import { bestHit } from "../src/commands/employers"
import { filterPostings, selectCompanies } from "../src/commands/search"
import { registryPath, WORKSPACE_ROOT, type Company } from "../src/registry"

// Fixture markets, as /market-setup would write them into employers.json.
const CA: Market = {
  country: "CA",
  codes: ["CAN"],
  places: ["Alberta", "British Columbia", "Ontario", "Quebec", "Nova Scotia", "New Brunswick", "Toronto", "Montreal", "Vancouver", "Edmonton", "Mississauga", "Halifax", "Moncton"],
  regionCodes: ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"],
}
const GB: Market = {
  country: "GB",
  names: ["United Kingdom", "Great Britain", "England", "Scotland", "Wales", "Northern Ireland"],
  codes: ["UK", "GBR"],
  places: ["London", "Manchester", "Edinburgh", "Glasgow"],
}
const DE: Market = { country: "DE", names: ["Germany", "Deutschland"], places: ["Berlin", "München", "Munich", "Köln", "Hamburg"] }
const ca = makeMatcher(CA)
const gb = makeMatcher(GB)
const de = makeMatcher(DE)

describe("market matcher", () => {
  test.each([
    ["Toronto, ON", true],
    ["Edmonton, AB; Toronto, ON", true],
    ["Remote in Canada", true],
    ["Montréal, Québec", true],
    ["CA-Toronto-York St 24/25", true],
    ["TORONTO, Ontario, Canada", true],
    ["Vancouver, CAN", true],
    ["San Francisco, CA", false],
    ["London, United Kingdom", false],
    ["Remote - US", false],
    ["Victoria, Australia", false],
  ])("Canada: %s -> %p", (loc, expected) => {
    expect(ca.text(loc)).toBe(expected)
  })
  test.each([
    ["London, England", true],
    ["Remote - UK", true],
    ["Edinburgh", true],
    ["New York, NY", false],
    ["London, Ontario", true], // a place name shared abroad still matches: keep ambiguous cities out of `places`
    ["Ukraine", false],
  ])("UK: %s -> %p", (loc, expected) => {
    expect(gb.text(loc)).toBe(expected)
  })
  test("Germany: local names and accents", () => {
    expect(de.text("Köln, NRW")).toBe(true)
    expect(de.text("Koln")).toBe(true)
    expect(de.text("Remote (Deutschland)")).toBe(true)
    expect(de.text("Vienna, Austria")).toBe(false)
  })
  test("isCountry reads codes and names", () => {
    expect(ca.isCountry("CA")).toBe(true)
    expect(ca.isCountry("ca")).toBe(true)
    expect(ca.isCountry("Canada")).toBe(true)
    expect(ca.isCountry("US")).toBe(false)
    expect(gb.isCountry("United Kingdom")).toBe(true)
    expect(gb.isCountry("UK")).toBe(true)
    expect(de.isCountry("Deutschland")).toBe(true)
    expect(de.isCountry(null)).toBe(false)
  })
  test("the English name is always included, and the code is validated", () => {
    expect(englishName("de")).toBe("Germany")
    expect(makeMatcher({ country: "fr" }).text("Paris, France")).toBe(true)
    expect(() => makeMatcher({ country: "Canada" })).toThrow()
  })
  test("namesForeignPlace skips places the market claims", () => {
    expect(namesForeignPlace("London, United Kingdom", ca)).toBe(true)
    expect(namesForeignPlace("London", gb)).toBe(false)
    expect(namesForeignPlace("Toronto, ON", gb)).toBe(true)
    expect(namesForeignPlace("2 Locations", ca)).toBe(false)
  })
})

describe("titleMatches", () => {
  test("comma alternatives, all words of one alternative", () => {
    expect(titleMatches("Senior Backend Developer", "software engineer, backend developer")).toBe(true)
    expect(titleMatches("Software Engineer II", "software engineer, backend developer")).toBe(true)
    expect(titleMatches("Data Analyst", "software engineer, backend developer")).toBe(false)
    expect(titleMatches("Anything", undefined)).toBe(true)
  })
})

describe("dates", () => {
  const today = new Date("2026-10-17T12:00:00Z")
  test("workdayPostedToDate", () => {
    expect(workdayPostedToDate("Posted Today", today)).toBe("2026-10-17")
    expect(workdayPostedToDate("Posted Yesterday", today)).toBe("2026-10-16")
    expect(workdayPostedToDate("Posted 18 Days Ago", today)).toBe("2026-09-29")
    expect(workdayPostedToDate("Posted 30+ Days Ago", today)).toBe("2026-09-16")
    expect(workdayPostedToDate("whenever", today)).toBeNull()
  })
  test("withinDays keeps undated", () => {
    expect(withinDays(null, 7, today)).toBe(true)
    expect(withinDays("2026-10-01", 7, today)).toBe(false)
  })
})

describe("text helpers", () => {
  test("htmlToText decodes Greenhouse-escaped HTML", () => {
    const t = htmlToText("&lt;h2&gt;About&lt;/h2&gt;&lt;p&gt;We build &amp;amp; ship.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Java&lt;/li&gt;&lt;/ul&gt;")
    expect(t).toContain("About")
    expect(t).toContain("We build & ship.")
    expect(t).toContain("- Java")
    expect(t).not.toContain("<")
  })
  test("looksNonPermanent", () => {
    expect(looksNonPermanent("Contract")).toBe(true)
    expect(looksNonPermanent("Software Engineer Intern")).toBe(true)
    expect(looksNonPermanent("Full time")).toBe(false)
    expect(looksNonPermanent(null)).toBe(false)
  })
  test("permitMentions finds work-authorization sentences in any market", () => {
    const m = permitMentions("Great team. Applicants must be legally eligible to work in Canada. We do not offer sponsorship at this time. Free snacks.")
    expect(m.length).toBe(2)
    expect(m[1]).toContain("sponsorship")
    const uk = permitMentions("You must have the right to work in the UK. Free lunch.")
    expect(uk).toEqual(["You must have the right to work in the UK."])
  })
})

describe("parseRef", () => {
  test("ids", () => {
    expect(parseRef("ashby:acmefinancial:5ae5e1a5")).toEqual({ ats: "ashby", board: "acmefinancial", jobId: "5ae5e1a5" })
    expect(parseRef("workday:td:/job/Toronto-Ontario/Software-Engineer-III_R_1490005")?.jobId).toBe("/job/Toronto-Ontario/Software-Engineer-III_R_1490005")
  })
  test("urls", () => {
    expect(parseRef("https://boards.greenhouse.io/stripe/jobs/8172510")).toEqual({ ats: "greenhouse", board: "stripe", jobId: "8172510" })
    expect(parseRef("https://jobs.lever.co/acme/abc-123")).toEqual({ ats: "lever", board: "acme", jobId: "abc-123" })
    expect(parseRef("https://jobs.smartrecruiters.com/Ubisoft2/744000156044259-online-programmer")?.jobId).toBe("744000156044259")
    const wd = parseRef("https://td.wd3.myworkdayjobs.com/en-US/TD_Bank_Careers/job/Toronto-Ontario/Software-Engineer-III_R_1490005")
    expect(wd?.ats).toBe("workday")
    expect(wd?.workdaySite).toBe("TD_Bank_Careers")
    expect(wd?.jobId).toBe("/job/Toronto-Ontario/Software-Engineer-III_R_1490005")
  })
  test("rejects other hosts", () => {
    expect(parseRef("https://evil.example.com/stripe/jobs/1")).toBeNull()
    expect(parseRef("https://stripe.com/jobs/search?gh_jid=8172510")).toBeNull()
  })
  test("gh_jid URLs on employer sites map to registered Greenhouse boards", () => {
    const companies = [
      { key: "stripe", name: "Stripe", ats: "greenhouse", slug: "stripe" },
      { key: "towerresearchcapital", name: "Tower Research Capital", ats: "greenhouse", slug: "towerresearchcapital" },
      { key: "st", name: "ST", ats: "greenhouse", slug: "st" },
      { key: "acme", name: "Acme", ats: "ashby", slug: "stripe" },
    ] as Company[]
    expect(ghJidCandidates("https://stripe.com/jobs/search?gh_jid=8260985", companies)).toEqual([{ board: "stripe", jobId: "8260985" }])
    expect(ghJidCandidates("https://www.tower-research.com/open-positions/?gh_jid=8159102", companies)).toEqual([
      { board: "towerresearchcapital", jobId: "8159102" },
    ])
    expect(ghJidCandidates("https://evil.example.com/?gh_jid=1", companies)).toEqual([])
    expect(ghJidCandidates("https://stripe.com/jobs/search?gh_jid=abc", companies)).toEqual([])
  })
})

describe("registry", () => {
  const companies: Company[] = [
    { key: "acme", name: "Acme Financial", ats: "ashby", slug: "acme", tags: ["fintech"], sponsor: { source: "public sponsor list", period: "2026" } },
    { key: "td", name: "TD Bank", ats: "workday", tags: ["bank"], sponsor: null },
  ]
  test("selectCompanies", () => {
    expect(selectCompanies(companies, { tag: "fintech", sponsorOnly: false }).map((c) => c.key)).toEqual(["acme"])
    expect(selectCompanies(companies, { sponsorOnly: true }).map((c) => c.key)).toEqual(["acme"])
    expect(selectCompanies(companies, { employer: "td", sponsorOnly: false }).map((c) => c.key)).toEqual(["td"])
  })
  const p = (over: Partial<Posting>): Posting => ({
    id: "x", title: "Software Engineer", company: "Acme", location: "Edmonton, AB", date: "2026-10-16", url: "u", applyUrl: null,
    ats: "ashby", department: null, employmentType: "FullTime", remote: false, inCountry: true, sponsor: false, tags: [], ...over,
  })
  test("filterPostings drops postings outside the country (or unknown) and contract by default", () => {
    const rows = [p({}), p({ id: "y", inCountry: false }), p({ id: "n", inCountry: null }), p({ id: "z", employmentType: "Contract" })]
    expect(filterPostings(rows, { includeContract: false }).map((r) => r.id)).toEqual(["x"])
    expect(filterPostings(rows, { includeContract: true }).map((r) => r.id)).toEqual(["x", "z"])
    expect(filterPostings(rows, { includeContract: false, location: "toronto" })).toHaveLength(0)
  })
  test("registryPath: --employers wins, else 07-markets/<cc>/employers.json", () => {
    expect(registryPath({ country: "GB" })).toBe(join(WORKSPACE_ROOT, "07-markets", "gb", "employers.json"))
    expect(registryPath({ country: "gb", employers: "x/e.json" })).toMatch(/x[\\/]e\.json$/)
    expect(() => registryPath({})).toThrow()
  })
})

describe("workday country handling", () => {
  const base = { host: "x.wd3.myworkdayjobs.com", tenant: "x", site: "S" }
  test("facet-filtered rows are always in the country", () => {
    expect(workdayRowInCountry(base, "Galway, Ireland", true, ca)).toBe(true)
  })
  test("allInCountry drops only named foreign offices", () => {
    const w = { ...base, allInCountry: true }
    expect(workdayRowInCountry(w, "2 Locations", false, ca)).toBe(true)
    expect(workdayRowInCountry(w, "London, United Kingdom", false, ca)).toBe(false)
    expect(workdayRowInCountry(w, "London", false, gb)).toBe(true)
  })
  test("requireLocation keeps only places in the country (global board without a country facet)", () => {
    const w = { ...base, requireLocation: true }
    expect(workdayRowInCountry(w, "Mississauga, Canada – Meadowvale Office (HQ)", false, ca)).toBe(true)
    expect(workdayRowInCountry(w, "Galway, Ireland", false, ca)).toBe(false)
    expect(workdayRowInCountry(w, "Mexico - Remote", false, ca)).toBe(false)
    expect(workdayRowInCountry(w, "Mulgrave, VIC Australia", false, ca)).toBe(false)
    expect(workdayRowInCountry(w, "2 Locations", false, ca)).toBe(false)
  })
  test("findCountryFacet finds the market's country value", () => {
    const facets = [
      { facetParameter: "jobFamilyGroup", values: [{ descriptor: "Engineering", id: "e1" }] },
      { facetParameter: "locationCountry", values: [{ descriptor: "United States of America", id: "us" }, { descriptor: "United Kingdom", id: "uk" }] },
    ]
    expect(findCountryFacet(facets as never, gb)).toEqual({ param: "locationCountry", id: "uk" })
    expect(findCountryFacet(facets as never, de)).toBeNull()
  })
  test("findLocationFacet collects city values in the market", () => {
    const facets = [
      { facetParameter: "jobFamilyGroup", values: [{ descriptor: "Engineering", id: "e1" }] },
      {
        facetParameter: "locationMainGroup",
        values: [
          {
            facetParameter: "locations",
            values: [
              { descriptor: "McLean, VA", id: "us1" },
              { descriptor: "Toronto, ON", id: "ca1" },
              { descriptor: "Plano, TX", id: "us2" },
            ],
          },
        ],
      },
    ]
    expect(findLocationFacet(facets as never, ca)).toEqual({ param: "locations", ids: ["ca1"] })
    expect(findLocationFacet([{ facetParameter: "locations", values: [{ descriptor: "Plano, TX", id: "x" }] }] as never, ca)).toBeNull()
  })
})

describe("Oracle Recruiting Cloud helpers", () => {
  test("oracleSearchUrl builds the findReqs finder with a quoted keyword and the country facet", () => {
    const u = oracleSearchUrl("edel.fa.us2.oraclecloud.com", "CX_2001", {
      offset: 25,
      limit: 25,
      locationFacetId: "300000000361286",
      keyword: "software engineer",
    })
    expect(u).toBe(
      "https://edel.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitions" +
        "?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=CX_2001," +
        "selectedLocationsFacet=300000000361286,keyword=%22software%20engineer%22,limit=25,offset=25,sortBy=POSTING_DATES_DESC",
    )
  })
  test("oracleCountryFacetId picks the country-level value only", () => {
    const facet = [
      { Id: 100000000378881, Name: "BC, Canada", TotalCount: 100 },
      { Id: 300000000361286, Name: "Canada", TotalCount: 130 },
      { Id: 1, Name: "United States", TotalCount: 500 },
    ]
    expect(oracleCountryFacetId(facet, ca)).toBe("300000000361286")
    expect(oracleCountryFacetId([{ Id: 1, Name: "United States" }], ca)).toBeNull()
  })
  test("parseRef reads Oracle Candidate Experience job URLs", () => {
    expect(parseRef("https://edel.fa.us2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_2001/job/20310")).toEqual({
      ats: "oracle",
      board: "edel.fa.us2.oraclecloud.com",
      jobId: "20310",
      oracleSite: "CX_2001",
    })
    expect(parseRef("oracle:fortinet:20310")).toEqual({ ats: "oracle", board: "fortinet", jobId: "20310" })
    expect(parseRef("https://evil.oraclecloud.com.example.com/hcmUI/CandidateExperience/en/sites/CX_1/job/1")).toBeNull()
  })
})

describe("njoyn", () => {
  // Row and page markup copied from cgi.njoyn.com, 2026-10-18.
  const list = `<tbody>
<tr HasMultipleLocations='0' RemoteWork='False' CountryIDs=''><td><a href='xweb.asp?NTKN=c&amp;clid=21001&amp;Page=JobDetails&amp;Jobid=J1026-1239&amp;BRID=1341155&amp;lang=1'>J1026-1239</a></td><td>AI Expert developer</td><td>Software Development / Engineering</td><td>Montréal</td><td name='CountryCell'>Canada</td></tr>
<tr HasMultipleLocations='1' RemoteWork='False' CountryIDs='CA'><td><a href='xweb.asp?NTKN=c&amp;clid=21001&amp;Page=JobDetails&amp;Jobid=J0826-0631&amp;BRID=1324296&amp;lang=1'>J0826-0631</a></td><td>Full Stack Developer (Java + Angular)</td><td>Software Development / Engineering</td><td>Halifax, Moncton, Stratford</td><td name='CountryCell'>Canada</td></tr>
<tr HasMultipleLocations='0' RemoteWork='False' CountryIDs=''><td><a href='xweb.asp?NTKN=c&amp;clid=21001&amp;Page=JobDetails&amp;Jobid=J0926-0945&amp;BRID=1341764&amp;lang=1'>J0926-0945</a></td><td>Mainframe Developer</td><td>Software Development / Engineering</td><td>Hyderabad</td><td name='CountryCell'>India</td></tr>
</tbody>`
  test("parseNjoynRows reads the job-list table", () => {
    const rows = parseNjoynRows(list)
    expect(rows.map((r) => r.jobId)).toEqual(["J1026-1239", "J0826-0631", "J0926-0945"])
    expect(rows[0]).toMatchObject({ title: "AI Expert developer", city: "Montréal", country: "Canada", remote: false })
    expect(rows[1].countryIds).toEqual(["CA"])
    expect(rows[2].country).toBe("India")
  })
  test("njoynRequisitionMonth decodes J<MM><YY>", () => {
    expect(njoynRequisitionMonth("J1026-0818")).toBe("2026-10")
    expect(njoynRequisitionMonth("J1125-1994")).toBe("2025-11")
    expect(njoynRequisitionMonth("J1326-0001")).toBeNull()
    expect(njoynRequisitionMonth("R-792061")).toBeNull()
  })
  test("withinRequisitionWindow allows one month of slack", () => {
    const today = new Date("2026-10-18T12:00:00Z")
    expect(withinRequisitionWindow("2026-10", 7, today)).toBe(true)
    expect(withinRequisitionWindow("2026-09", 7, today)).toBe(true)
    expect(withinRequisitionWindow("2026-08", 7, today)).toBe(false)
    expect(withinRequisitionWindow("2026-08", 30, today)).toBe(true)
    expect(withinRequisitionWindow(undefined, 7, today)).toBe(true)
    expect(withinRequisitionWindow("2025-01", undefined, today)).toBe(true)
  })
  test("parseNjoynDetail reads JSON-LD and the page fields", () => {
    const page = `<script type="application/ld+json"> {
  "@context" : "http://schema.org/", "@type" : "JobPosting",
  "title" : "Senior Java Developer - Enterprise Payments/ Banking",
  "datePosted" : "2026-10-08", "validThrough" : "2026-11-30", "employmentType" : "FULL_TIME",
  "jobLocation" : { "@type" : "Place", "address" : { "addressLocality" : "Halifax", "addressRegion" : "NS", "addressCountry": "CA " } } }</script>
<section class="job-desc"><header><h1>Senior Java Developer - Enterprise Payments/ Banking</h1>
<div><span class="bolder">Category:</span>
<span>Software Development/ Engineering</span></div>
<div><span class="bolder">Main location:</span><!-- 4725: Main location -->
<span>
Canada, Nova Scotia, Halifax
</span></div>
<div><span class="bolder">Alternate Location(s):</span><!-- 4724: Alternate location -->
<span style="display: block; margin-left: 100px;">
Canada, New Brunswick, Moncton<br>Canada, P. E. I., Stratford<br>
</span></div>
<div><span class="bolder">Employment Type:</span>
<span>Full Time</span></div></header>
<div class="job-posting-content"><div class="job-info-row"><h2>Position Description:</h2><p id="jd">This is a full-time permanent opportunity.</p></div>
<p>A reasonable estimate of the current range is $75,000-$115,000 CAD. This role is an existing vacancy.</p></div></section>`
    const d = parseNjoynDetail(page, ca)!
    expect(d.title).toBe("Senior Java Developer - Enterprise Payments/ Banking")
    expect(d.date).toBe("2026-10-08")
    expect(d.location).toBe("Canada, Nova Scotia, Halifax; Canada, New Brunswick, Moncton; Canada, P. E. I., Stratford")
    expect(d.employmentType).toBe("Full Time")
    expect(d.department).toBe("Software Development/ Engineering")
    expect(d.compensation).toBe("$75,000-$115,000 CAD")
    expect(d.inCountry).toBe(true)
    expect(parseNjoynDetail(page, gb)!.inCountry).toBe(false)
    expect(parseNjoynDetail(page, null)!.inCountry).toBeNull()
    expect(d.description).toContain("full-time permanent")
    expect(parseNjoynDetail("<html><body>Not found</body></html>", ca)).toBeNull()
  })
  test("parseRef reads njoyn posting URLs", () => {
    expect(parseRef("https://cgi.njoyn.com/corp/xweb/xweb.asp?NTKN=c&clid=21001&Page=JobDetails&Jobid=J1026-0818&BRID=1339852&lang=1")).toEqual({
      ats: "njoyn",
      board: "cgi.njoyn.com",
      jobId: "J1026-0818",
      njoynClid: "21001",
    })
    expect(parseRef("https://cgi.njoyn.com/corp/xweb/xweb.asp?page=jobdetails&clid=021001&jobid=j0826-0303")?.jobId).toBe("J0826-0303")
    expect(parseRef("njoyn:cgi:J1026-0818")).toEqual({ ats: "njoyn", board: "cgi", jobId: "J1026-0818" })
    expect(parseRef("https://cgi.njoyn.com.evil.io/corp/xweb/xweb.asp?clid=1&Jobid=J1026-0818")).toBeNull()
  })
})

describe("detection helpers", () => {
  test("slugCandidates drops legal suffixes from several markets", () => {
    const s = slugCandidates("Acme Financial Technologies Inc.")
    expect(s).toContain("acmefinancial")
    expect(s).toContain("acme-financial")
    expect(slugCandidates("Acme Software GmbH")).toContain("acmesoftware")
  })
  test("bestHit prefers postings in the country", () => {
    const hit = bestHit([
      { ats: "lever", slug: "a", boardName: null, jobs: 50, countryJobs: 0 },
      { ats: "ashby", slug: "a", boardName: null, jobs: 5, countryJobs: 3 },
    ])
    expect(hit?.ats).toBe("ashby")
  })
})
