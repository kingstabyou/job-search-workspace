import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { parseJSON, runCLI } from "./helpers"
import { startFixtureServer } from "./fixtures/server"

describe("flag validation (no browser, no network)", () => {
  test("unknown flag exits 1", async () => {
    const r = await runCLI(["search", "--country", "gb", "--bogus", "1"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("UNKNOWN_FLAG")
  })
  test("bad format exits 1", async () => {
    const r = await runCLI(["search", "--country", "gb", "--format", "xml"])
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
  test("detail needs an http(s) URL", async () => {
    expect(JSON.parse((await runCLI(["detail"])).stderr).code).toBe("NO_ID")
    expect(JSON.parse((await runCLI(["detail", "file:///etc/passwd"])).stderr).code).toBe("BAD_URL")
  })
  test("several detail URLs need --out-dir", async () => {
    const r = await runCLI(["detail", "https://a.example/1", "https://a.example/2"])
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
  test("capture needs a URL", async () => {
    expect(JSON.parse((await runCLI(["capture"])).stderr).code).toBe("NO_URL")
  })
  test("search without a sites file exits 1", async () => {
    expect(JSON.parse((await runCLI(["search", "-q", "x"])).stderr).code).toBe("NO_SITES")
    expect(JSON.parse((await runCLI(["search", "--country", "zz"])).stderr).code).toBe("NO_SITES")
    expect(JSON.parse((await runCLI(["search", "--country", "Canada"])).stderr).code).toBe("BAD_ARG")
  })
  test("sites lists a sites file and its country", async () => {
    const r = await runCLI(["sites", "--sites", join(import.meta.dir, "..", "..", "sites.example.json")])
    expect(r.exitCode).toBe(0)
    expect(r.stdout).toContain("example-json")
    expect(r.stdout).toContain("country GB")
  })
})

// Browser tests run the three strategies against a local fixture site.
// Skipped where neither Chrome nor Edge is installed (e.g. a bare CI runner).
const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/microsoft-edge",
]
const hasBrowser = !!process.env.BROWSER_PATH || BROWSERS.some((p) => existsSync(p))

describe.skipIf(!hasBrowser)("fixture site (headless browser)", () => {
  let server: ReturnType<typeof startFixtureServer>
  let base = ""
  const dir = mkdtempSync(join(tmpdir(), "bcs-cli-"))

  beforeAll(() => {
    server = startFixtureServer()
    base = `http://localhost:${server.port}`
    const sites = [
      {
        key: "api", name: "Fixture API", careersUrl: `${base}/`, strategy: "json-api", query: "server",
        request: { url: `${base}/api/jobs?q={query}&offset={offset}` },
        map: { list: "data.items", total: "data.total", id: "id", title: "name", location: "city", date: "posted", url: "path" },
        pagination: { kind: "offset", pageSize: 2, maxPages: 5 },
      },
      {
        key: "spa", name: "Fixture SPA", careersUrl: `${base}/`, strategy: "intercept", query: "server",
        pageUrl: `${base}/spa?q={query}`, match: "/api/jobs",
        map: { list: "data.items", id: "id", title: "name", location: "city", date: "posted", url: "path" },
      },
      {
        key: "html", name: "Fixture HTML", careersUrl: `${base}/`, strategy: "dom", query: "server",
        pageUrl: `${base}/static?q={query}&offset={offset}`,
        dom: { card: "tr.data-row", title: "a.title", link: "a.title@href", location: "td.loc", date: "td.date", empty: "p.no-results" },
        pagination: { kind: "offset", pageSize: 2, maxPages: 5 },
      },
      {
        key: "walled", name: "Fixture Walled", careersUrl: `${base}/`, strategy: "dom", query: "server",
        pageUrl: `${base}/blocked?q={query}`, dom: { card: "tr.data-row", title: "a.title" },
      },
    ]
    const path = join(dir, "sites.json")
    const market = { country: "CA", codes: ["CAN"], places: ["Toronto", "Vancouver", "Edmonton", "Montreal", "Ottawa"], regionCodes: ["AB", "BC", "ON", "QC"] }
    writeFileSync(path, JSON.stringify({ market, sites }))
    process.env.BROWSER_CAREERS_SITES = path
    process.env.BROWSER_CAREERS_GAP_MS = "0"
  })

  afterAll(() => {
    server?.stop(true)
    delete process.env.BROWSER_CAREERS_SITES
  })

  type Res = { meta: { failed: unknown[]; fetched: number }; results: Array<{ id: string; title: string; url: string; date: string; location: string }> }

  test("json-api paginates, then filters to the market's country / non-contract", async () => {
    const d = parseJSON<Res>(await runCLI(["search", "-s", "api", "-q", "software engineer"]))
    expect(d.meta.failed).toEqual([])
    expect(d.meta.fetched).toBe(3) // 101, 103, 104 across two pages
    expect(d.results.map((r) => r.id)).toEqual(["api:101"]) // 103 contract, 104 London
    expect(d.results[0].url).toBe(`${base}/posting/101`)
  })

  test("intercept reads the JSON the page loads", async () => {
    const d = parseJSON<Res>(await runCLI(["search", "-s", "spa", "-q", "developer"]))
    expect(d.results.map((r) => r.id)).toEqual(["spa:102"])
    expect(d.results[0].location).toBe("Edmonton, AB")
  })

  test("dom reads rendered rows across pages; an empty result page is not a failure", async () => {
    const d = parseJSON<Res>(await runCLI(["search", "-s", "html", "-q", "engineer", "--include-contract"]))
    expect(d.meta.failed).toEqual([])
    expect(d.results.map((r) => r.id).sort()).toEqual(["html:101", "html:103", "html:106"])
    const none = parseJSON<Res>(await runCLI(["search", "-s", "html", "-q", "astronaut"]))
    expect(none.meta.failed).toEqual([])
    expect(none.results).toEqual([])
  })

  test("detail: JSON-LD first, page text fallback, --out-dir writes files", async () => {
    const d = parseJSON<{ source: string; title: string; employmentType: string; permitMentions: string[] }>(await runCLI(["detail", `${base}/posting/102`]))
    expect(d.source).toBe("json-ld")
    expect(d.title).toBe("Backend Developer (Java)")
    expect(d.permitMentions).toEqual(["Candidates must be legally entitled to work in Canada.", "We do not offer visa sponsorship."])

    const out = join(dir, "details")
    const s = parseJSON<{ results: Array<{ source: string; title: string; file: string; description?: string; permitMentions: string[] }> }>(
      await runCLI(["detail", `${base}/posting/101`, `${base}/plain/1`, "--out-dir", out]),
    )
    expect(s.results[0].description).toBeUndefined()
    expect(s.results[1]).toMatchObject({ source: "page-text", title: "Data Engineer | Fixture Corp" })
    expect(s.results[1].permitMentions[0]).toContain("work permit")
    expect(readdirSync(out).length).toBe(2)
    expect(readFileSync(s.results[0].file, "utf8")).toContain("Title: Senior Software Engineer, Payments")
  })

  test("a bot-protection page is reported as blocked, not retried, and other sites still return", async () => {
    const d = parseJSON<Res & { meta: { failed: Array<{ site: string; blocked?: string }> } }>(await runCLI(["search", "-s", "walled,api", "-q", "developer"]))
    expect(d.meta.failed).toHaveLength(1)
    expect(d.meta.failed[0]).toMatchObject({ site: "walled", blocked: "cloudflare" })
    expect(d.results.map((r) => r.id)).toEqual(["api:102"])

    const r = await runCLI(["detail", `${base}/blocked`])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BLOCKED")

    const c = parseJSON<{ blocked: { vendor: string } | null }>(await runCLI(["capture", `${base}/blocked`, "--out-dir", join(dir, "cap-blocked"), "--wait", "0"]))
    expect(c.blocked?.vendor).toBe("cloudflare")
  })

  test("capture records the JSON response and ranks its job array", async () => {
    const out = join(dir, "capture")
    const r = await runCLI(["capture", `${base}/spa?q=engineer`, "--out-dir", out, "--wait", "500"])
    const s = parseJSON<{ jsonResponses: number; topArrays: Array<{ path: string }> }>(r)
    expect(s.jsonResponses).toBeGreaterThan(0)
    expect(s.topArrays[0].path).toBe("data.items")
    expect(existsSync(join(out, "capture.json"))).toBe(true)
    expect(existsSync(join(out, "page.txt"))).toBe(true)
  })
})
