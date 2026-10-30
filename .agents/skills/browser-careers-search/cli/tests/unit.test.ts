import { describe, expect, test } from "bun:test"
import { mkdtempSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { detectBlock, getPath, parseDate, permitMentions, robotsAllows } from "../src/helpers"
import { makeMatcher } from "../src/market"
import { fillBody, fillUrl, loadSiteFile, mapItem, type Site } from "../src/sites"
import { atsHints, findJobArrays } from "../src/commands/capture"
import { findJobPosting, fromJsonLd } from "../src/commands/detail"
import { filterPostings, queriesFor, selectSites } from "../src/commands/search"

const today = new Date("2026-10-17T12:00:00Z")
const ca = makeMatcher({ country: "CA", codes: ["CAN"], places: ["Ontario", "British Columbia", "Toronto", "Vancouver", "Edmonton", "North York"], regionCodes: ["AB", "BC", "ON", "QC"] })

describe("helpers", () => {
  test("getPath indexes, maps arrays and returns undefined for misses", () => {
    const o = { a: { b: [{ c: 1, n: "x" }, { c: 2, n: "y" }] } }
    expect(getPath(o, "a.b.1.c")).toBe(2)
    expect(getPath(o, "a.b[].n")).toBe("x; y")
    expect(getPath(o, "a.z.c")).toBeUndefined()
    expect(getPath(o, "")).toBe(o)
  })

  test("parseDate handles ISO, epochs, long dates, French and relative text", () => {
    expect(parseDate("2026-10-15T08:00:00Z")).toBe("2026-10-15")
    expect(parseDate(1792000000)).toBe("2026-10-14")
    expect(parseDate(1792000000000)).toBe("2026-10-14")
    expect(parseDate("May 27, 2026")).toBe("2026-05-27")
    expect(parseDate("Sep 19, 2026")).toBe("2026-09-19")
    expect(parseDate("14 oct. 2026")).toBe("2026-10-14")
    expect(parseDate("Posted 3 days ago", today)).toBe("2026-10-14")
    expect(parseDate("30+ days ago", today)).toBe("2026-09-16")
    expect(parseDate("Posted today", today)).toBe("2026-10-17")
    expect(parseDate("il y a 2 semaines", today)).toBe("2026-10-03")
    expect(parseDate("")).toBeNull()
    expect(parseDate("soon")).toBeNull()
  })

  test("robotsAllows uses the longest matching rule for *", () => {
    const robots = "User-agent: Googlebot\nDisallow: /\n\nUser-agent: *\nDisallow: /careers/search?*\nAllow: /*/careers\nDisallow: /private$\n"
    expect(robotsAllows(robots, "/careers/search?keywords=x").allowed).toBe(false)
    expect(robotsAllows(robots, "/careers").allowed).toBe(true)
    expect(robotsAllows(robots, "/en_CA/careers/SearchJobs").rule).toBe("Allow: /*/careers")
    expect(robotsAllows(robots, "/private").allowed).toBe(false)
    expect(robotsAllows(robots, "/private/x").allowed).toBe(true)
  })

  test("detectBlock names challenge pages and leaves normal pages alone", () => {
    const page = (o: Partial<{ url: string; status: number | null; title: string; html: string }>) => ({ url: "https://jobs.example.com/", status: 200, title: "Careers", html: "<html></html>", ...o })
    expect(detectBlock(page({ url: "https://validate.perfdrive.com/?ssa=1" }))?.vendor).toBe("radware")
    expect(detectBlock(page({ status: 403, title: "Just a moment..." }))?.vendor).toBe("cloudflare")
    expect(detectBlock(page({ title: "Access to this page has been denied" }))?.vendor).toBe("perimeterx")
    expect(detectBlock(page({ status: 403, html: '<iframe src="https://geo.captcha-delivery.com/captcha/">' }))?.vendor).toBe("datadome")
    expect(detectBlock(page({ html: "Request unsuccessful. Incapsula incident ID: 123" }))?.vendor).toBe("imperva")
    expect(detectBlock(page({ status: 403, title: "Access Denied", html: "You don't have permission. Reference #18.abc" }))?.vendor).toBe("akamai")
    expect(detectBlock(page({ status: 429 }))?.vendor).toBe("http-429")
    // Vendor scripts on a normal 200 page are not a block.
    expect(detectBlock(page({ html: '<script src="https://js.datadome.co/tags.js"></script><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script>' }))).toBeNull()
    expect(detectBlock(page({ status: 404, title: "Not found" }))).toBeNull()
  })

  test("market matching and permit mentions", () => {
    expect(ca.text("5700 Yonge St, North York, ON M2M 4K2, Canada")).toBe(true)
    expect(ca.text("Vancouver, British Columbia, CAN")).toBe(true)
    expect(ca.text("London, UK")).toBe(false)
    expect(permitMentions("Great team. We do not offer visa sponsorship. Apply now.")).toEqual(["We do not offer visa sponsorship."])
  })
})

const apiSite: Site = {
  key: "acme",
  name: "Acme",
  careersUrl: "https://acme.example/careers",
  strategy: "json-api",
  query: "server",
  request: { url: "https://acme.example/api?q={query}&o={offset}&n={pageSize}" },
  map: { list: "data.items", id: "id", title: "name", location: ["city", "country"], date: "posted", url: "path", urlBase: "https://acme.example" },
  pagination: { kind: "offset", pageSize: 20, maxPages: 2 },
  sponsor: { source: "public sponsor list", period: "2026" },
}

describe("sites", () => {
  test("fillUrl encodes the query; fillBody turns exact placeholders into numbers", () => {
    expect(fillUrl(apiSite.request!.url, { query: "software engineer", offset: 40, page: 3, pageSize: 20 })).toBe(
      "https://acme.example/api?q=software%20engineer&o=40&n=20",
    )
    expect(fillBody({ kw: "{query}", start: "{offset}", nested: ["page {page}"] }, { query: "java", offset: 25, page: 2, pageSize: 25 })).toEqual({
      kw: "java",
      start: 25,
      nested: ["page 2"],
    })
  })

  test("mapItem builds a posting with joined location, resolved URL and sponsor flag", () => {
    const p = mapItem(apiSite, { id: 7, name: " Backend  Developer ", city: "Edmonton, AB", country: "Canada", posted: "Oct 1, 2026", path: "/jobs/7" }, ca)!
    expect(p).toMatchObject({
      id: "acme:7",
      title: "Backend Developer",
      location: "Edmonton, AB, Canada",
      date: "2026-10-01",
      url: "https://acme.example/jobs/7",
      inCountry: true,
      sponsor: true,
    })
    expect(mapItem(apiSite, { name: "no id" }, ca)).toBeNull()
    const tpl = mapItem({ ...apiSite, map: { ...apiSite.map!, url: undefined, urlTemplate: "https://x.example/jobs/{id}" } }, { id: 9, name: "Dev" }, ca)!
    expect(tpl.url).toBe("https://x.example/jobs/9")
    expect(mapItem(apiSite, { id: 8, name: "Dev", city: "Seattle, WA" }, ca)!.inCountry).toBe(false)
    expect(mapItem(apiSite, { id: 8, name: "Dev", city: "Seattle, WA" }, null)!.inCountry).toBeNull()
    expect(mapItem({ ...apiSite, inCountryOnly: true }, { id: 8, name: "Dev", city: "2 Locations" }, ca)!.inCountry).toBe(true)
  })

  test("loadSiteFile reports every problem in one error", () => {
    const dir = mkdtempSync(join(tmpdir(), "bcs-"))
    const path = join(dir, "sites.json")
    writeFileSync(path, JSON.stringify({ sites: [{ key: "a", name: "A", careersUrl: "x", strategy: "dom", query: "software" }, { key: "b", name: "B", careersUrl: "x", strategy: "intercept", query: "client", pageUrl: "x", match: "(" }] }))
    let msg = ""
    try {
      loadSiteFile(path)
    } catch (e) {
      msg = (e as Error).message
    }
    expect(msg).toContain('site "a": query must be "server" or "client"')
    expect(msg).toContain('site "a": dom needs pageUrl')
    expect(msg).toContain('site "a": dom.card and dom.title are required')
    expect(msg).toContain('site "b": match is not a valid regex')
    expect(msg).toContain('site "b": map.list, map.id and map.title are required')
  })

  test("the market comes from the sites file, else from employers.json beside it", () => {
    const dir = mkdtempSync(join(tmpdir(), "bcs-"))
    const path = join(dir, "sites.json")
    writeFileSync(path, JSON.stringify({ sites: [] }))
    expect(loadSiteFile(path).market).toBeNull()
    writeFileSync(join(dir, "employers.json"), JSON.stringify({ market: { country: "GB" }, employers: [] }))
    expect(loadSiteFile(path).market?.country).toBe("GB")
    writeFileSync(path, JSON.stringify({ market: { country: "DE" }, sites: [] }))
    expect(loadSiteFile(path).market?.country).toBe("DE")
  })

  test("the example sites file is valid", () => {
    const f = loadSiteFile(join(import.meta.dir, "..", "..", "sites.example.json"))
    expect(f.sites.length).toBeGreaterThan(0)
    expect(f.market?.country).toBe("GB")
  })
})

describe("search filtering", () => {
  const base = { company: "Acme", site: "acme", strategy: "json-api" as const, url: null, department: null, sponsor: false, tags: [] }
  const rows = [
    { ...base, id: "1", title: "Senior Software Engineer", location: "Toronto, ON", date: "2026-10-15", employmentType: null, inCountry: true },
    { ...base, id: "2", title: "Software Engineer (Contract)", location: "Toronto, ON", date: "2026-10-15", employmentType: null, inCountry: true },
    { ...base, id: "3", title: "Software Engineer", location: "Seattle, WA", date: "2026-10-15", employmentType: null, inCountry: false },
    { ...base, id: "4", title: "Backend Developer", location: "Edmonton, AB", date: "2026-01-01", employmentType: "Full time", inCountry: true },
    { ...base, id: "5", title: "Backend Developer", location: "Somewhere", date: "2026-10-15", employmentType: null, inCountry: null },
  ]

  test("drops rows outside the country (or unknown), contract, stale and off-query rows", () => {
    const ids = (o: Parameters<typeof filterPostings>[1]) => filterPostings(rows, o).map((r) => r.id)
    expect(ids({ query: "software engineer, backend developer", includeContract: false })).toEqual(["1", "4"])
    expect(ids({ query: "software engineer", includeContract: true })).toEqual(["1", "2"])
    expect(ids({ includeContract: false, location: "edmonton" })).toEqual(["4"])
    expect(ids({ includeContract: false, jobage: 30 })).toEqual(["1"])
  })

  test("queriesFor and selectSites", () => {
    expect(queriesFor(apiSite, "a, b c, d, e, f")).toEqual(["a", "b c", "d", "e"])
    expect(queriesFor({ ...apiSite, query: "client" }, "a, b")).toEqual([""])
    const sites = [apiSite, { ...apiSite, key: "off", name: "Off", enabled: false, tags: ["bank"] }]
    expect(selectSites(sites, { includeDisabled: false }).map((s) => s.key)).toEqual(["acme"])
    expect(selectSites(sites, { site: "off", includeDisabled: false }).map((s) => s.key)).toEqual(["off"])
    expect(selectSites(sites, { tag: "bank", includeDisabled: true }).map((s) => s.key)).toEqual(["off"])
    expect(selectSites([...sites, { ...apiSite, key: "nosp", sponsor: null }], { includeDisabled: false, sponsorOnly: true }).map((s) => s.key)).toEqual(["acme"])
  })
})

describe("capture analysis", () => {
  test("findJobArrays ranks the job list above noise", () => {
    const json = {
      meta: { cookies: [{ name: "a", value: "b" }] },
      jobs: Array.from({ length: 10 }, (_, i) => ({ id: String(i), title: "Dev", location: "Toronto", posted_date: "x", job_path: "/j" })),
    }
    const arrays = findJobArrays(json)
    expect(arrays[0].path).toBe("jobs")
    expect(arrays[0].length).toBe(10)
    expect(arrays.some((a) => a.path === "meta.cookies")).toBe(false)
  })

  test("atsHints names known hosts once", () => {
    const hints = atsHints(["https://acme.wd3.myworkdayjobs.com/en-US/Acme_Careers", "https://acme.wd3.myworkdayjobs.com/x", "https://jobs.dayforcehcm.com/en-US/acme/CANDIDATEPORTAL"])
    expect(hints.map((h) => h.ats)).toEqual(["workday", "dayforce"])
  })
})

describe("detail JSON-LD", () => {
  test("finds a JobPosting inside @graph and maps it", () => {
    const jp = findJobPosting([null, { "@graph": [{ "@type": "WebPage" }, { "@type": "JobPosting", title: "Dev" }] }])
    expect(jp?.title).toBe("Dev")
    const d = fromJsonLd({
      title: "Software Developer",
      datePosted: "2026-10-08T00:00:00Z",
      validThrough: "2026-11-08",
      employmentType: ["FULL_TIME"],
      hiringOrganization: { name: "Acme" },
      jobLocation: [{ address: { addressLocality: "Toronto", addressRegion: "ON", addressCountry: "CA" } }],
      description: "&lt;p&gt;Java.&lt;/p&gt;&lt;p&gt;Must be eligible to work in Canada.&lt;/p&gt;",
    }, ca)
    expect(d).toMatchObject({ source: "json-ld", company: "Acme", location: "Toronto, ON, CA", date: "2026-10-08", inCountry: true, nonPermanent: false })
    expect(d.permitMentions).toEqual(["Must be eligible to work in Canada."])
  })
})
