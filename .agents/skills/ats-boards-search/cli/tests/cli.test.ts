import { describe, expect, test } from "bun:test"
import { join } from "path"
import { parseJSON, runCLI } from "./helpers"

const FIXTURE = join(import.meta.dir, "fixtures", "employers-gb.json")

interface SearchResult {
  meta: { count: number; country: string; companiesSearched: number }
  results: Array<{ id: string; title: string; url: string; company: string; inCountry: boolean }>
}

describe("flag validation (no network)", () => {
  test("unknown flag exits 1 with JSON error", async () => {
    const r = await runCLI(["search", "--employers", FIXTURE, "--bogus", "x"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("UNKNOWN_FLAG")
  })
  test("bad ats exits 1", async () => {
    const r = await runCLI(["search", "--employers", FIXTURE, "--ats", "taleo"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
  test("search without a registry exits 1", async () => {
    const r = await runCLI(["search", "-q", "engineer"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("NO_REGISTRY")
  })
  test("a country without an employers.json exits 1", async () => {
    const r = await runCLI(["search", "--country", "zz"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("NO_REGISTRY")
  })
  test("a country that isn't an ISO code exits 1", async () => {
    const r = await runCLI(["search", "--country", "Canada"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ARG")
  })
  test("detail with a foreign URL exits 1", async () => {
    const r = await runCLI(["detail", "https://example.com/jobs/1"])
    expect(r.exitCode).toBe(1)
    expect(JSON.parse(r.stderr).code).toBe("BAD_ID")
  })
  test("employers lists the fixture registry", async () => {
    const r = await runCLI(["employers", "--employers", FIXTURE, "--format", "json"])
    const data = parseJSON<{ meta: { count: number; country: string } }>(r)
    expect(data.meta.country).toBe("GB")
    expect(data.meta.count).toBe(1)
  })
})

// Live smoke test against one global Ashby board (Synthesia), filtered to the UK, plus one detail fetch.
describe("live", () => {
  test("search one board, then fetch a posting", async () => {
    const r = await runCLI(["search", "--employers", FIXTURE, "-e", "synthesia", "--include-contract", "--limit", "3"])
    const data = parseJSON<SearchResult>(r)
    expect(data.meta.companiesSearched).toBe(1)
    expect(data.meta.country).toBe("GB")
    expect(data.results.length).toBeGreaterThan(0)
    for (const job of data.results) {
      expect(job.inCountry).toBe(true)
      expect(job.title.length).toBeGreaterThan(0)
      expect(job.url).toContain("ashbyhq.com")
    }
    const d = await runCLI(["detail", data.results[0].id, "--employers", FIXTURE])
    const detail = parseJSON<{ description: string | null; inCountry: boolean | null }>(d)
    expect((detail.description ?? "").length).toBeGreaterThan(50)
    expect(detail.inCountry).toBe(true)
  })
})
