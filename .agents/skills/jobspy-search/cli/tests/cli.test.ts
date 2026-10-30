import { describe, expect, test } from "bun:test"
import { existsSync } from "fs"
import { normalize, normalizeId, pythonPath, type RawRow } from "../src/helpers"
import { parseJSON, runCLI } from "./helpers"

describe("helpers", () => {
  test("normalizeId accepts JobSpy ids and Indeed/Glassdoor URLs only", () => {
    expect(normalizeId("in-08d8bf62cb788db3")).toBe("in-08d8bf62cb788db3")
    expect(normalizeId("https://ca.indeed.com/viewjob?jk=08d8bf62cb788db3")).toBe("in-08d8bf62cb788db3")
    expect(normalizeId("https://www.glassdoor.ca/job-listing/j?jl=1010297049239")).toBe("gd-1010297049239")
    expect(normalizeId("https://www.glassdoor.co.uk/job-listing/j?jl=42")).toBe("gd-42")
    expect(normalizeId("https://uk.indeed.com/viewjob?jk=abc1")).toBe("in-abc1")
    expect(normalizeId("https://glassdoor.evil.io/job-listing/j?jl=1")).toBeNull()
    expect(normalizeId("https://jobs.lever.co/acme/123")).toBeNull()
    expect(normalizeId("https://indeed.com.evil.io/viewjob?jk=1")).toBeNull()
  })

  test("normalize maps a JobSpy row", () => {
    const row = {
      id: "in-1", site: "indeed", job_url: "https://ca.indeed.com/viewjob?jk=1", job_url_direct: "https://careers.example.com/1",
      title: " Java Developer ", company: "Acme", location: "Manchester, ENG, GB", date_posted: "2026-10-16", job_type: "fulltime",
      interval: "yearly", min_amount: 100000, max_amount: 120000, currency: "GBP", is_remote: "False", listing_type: null,
      description: "x", company_url: null, company_url_direct: "https://example.com",
    } as RawRow
    const j = normalize(row)
    expect(j.title).toBe("Java Developer")
    expect(j.applyUrl).toBe("https://careers.example.com/1")
    expect(j.salary).toBe("GBP 100,000-120,000 yearly")
    expect(j.remote).toBe(false)
    expect(j.date).toBe("2026-10-16")
  })
})

describe("flag validation (no network)", () => {
  test("missing query exits 1", async () => {
    const r = await runCLI(["search", "-c", "uk", "-l", "Manchester"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("NO_QUERY")
  })
  test("missing country exits 1", async () => {
    const r = await runCLI(["search", "-q", "java"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("NO_COUNTRY")
  })
  test("unknown flag exits 1", async () => {
    const r = await runCLI(["search", "-q", "java", "-c", "uk", "--bogus", "1"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("UNKNOWN_FLAG")
  })
  test("bad site exits 1", async () => {
    const r = await runCLI(["search", "-q", "java", "-c", "uk", "-s", "monster"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
})

// Live smoke test: one small Indeed search, then detail from the cache.
// Skipped where the python-jobspy environment is not installed (e.g. CI).
describe("live", () => {
  test.skipIf(!existsSync(pythonPath()))("indeed search returns results and detail reads the cache", async () => {
    const r = await runCLI(["search", "-q", "software developer", "-c", "uk", "-l", "London", "-s", "indeed", "-n", "3"])
    const data = parseJSON<{ results: Array<{ id: string; title: string; url: string }> }>(r)
    expect(data.results.length).toBeGreaterThan(0)
    expect(data.results[0].url).toContain("indeed.com")
    const d = await runCLI(["detail", data.results[0].id])
    expect(d.exitCode).toBe(0)
  })
})
