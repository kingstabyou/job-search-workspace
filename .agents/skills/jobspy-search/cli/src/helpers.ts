// Runs python-jobspy (via py/bridge.py) and normalises its rows to the portal-skill
// result shape. JobSpy has no single-posting endpoint, so search results are cached
// in the OS temp dir and `detail` reads them back.

import { existsSync, readFileSync, writeFileSync } from "fs"
import { homedir, tmpdir } from "os"
import { join } from "path"

export const SITES = ["indeed", "glassdoor", "zip_recruiter", "google"] as const
export type Site = (typeof SITES)[number]

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

const BRIDGE = join(import.meta.dir, "..", "py", "bridge.py")
const CACHE = join(tmpdir(), "jobspy-search-cache.json")

/** Python interpreter with python-jobspy installed: $JOBSPY_PYTHON, else the default venv outside the repo. */
export function pythonPath(): string {
  if (process.env.JOBSPY_PYTHON) return process.env.JOBSPY_PYTHON
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local")
    return join(base, "job-search-workspace", "jobspy-venv", "Scripts", "python.exe")
  }
  return join(homedir(), ".local", "share", "job-search-workspace", "jobspy-venv", "bin", "python")
}

export interface RawRow {
  id: string
  site: string
  job_url: string
  job_url_direct: string | null
  title: string
  company: string | null
  location: string | null
  date_posted: string | null
  job_type: string | null
  interval: string | null
  min_amount: number | string | null
  max_amount: number | string | null
  currency: string | null
  is_remote: boolean | string | null
  listing_type: string | null
  description: string | null
  company_url: string | null
  company_url_direct: string | null
  [k: string]: unknown
}

export interface Job {
  id: string
  title: string
  company: string | null
  location: string | null
  date: string | null
  url: string
  applyUrl: string | null // employer's own posting page when the board exposes it
  site: string
  salary: string | null
  jobType: string | null
  remote: boolean | null
  sponsored: boolean
  companyUrl: string | null
}

export interface JobDetail extends Job {
  description: string | null
}

function salaryText(r: RawRow): string | null {
  const fmt = (v: number | string | null) => (v === null || v === "" ? null : Number(v).toLocaleString("en"))
  const lo = fmt(r.min_amount)
  const hi = fmt(r.max_amount)
  if (!lo && !hi) return null
  const range = lo && hi && lo !== hi ? `${lo}-${hi}` : (lo ?? hi)
  return `${r.currency ?? ""} ${range}${r.interval ? ` ${r.interval}` : ""}`.trim()
}

export function normalize(r: RawRow): JobDetail {
  const remote = r.is_remote === null || r.is_remote === undefined ? null : r.is_remote === true || r.is_remote === "True"
  return {
    id: r.id,
    title: (r.title ?? "").trim(),
    company: r.company ?? null,
    location: r.location ?? null,
    date: r.date_posted ? String(r.date_posted).slice(0, 10) : null,
    url: r.job_url,
    applyUrl: r.job_url_direct ?? null,
    site: r.site,
    salary: salaryText(r),
    jobType: r.job_type ?? null,
    remote,
    sponsored: r.listing_type === "sponsored",
    companyUrl: r.company_url_direct ?? r.company_url ?? null,
    description: r.description ?? null,
  }
}

export interface BridgeOpts {
  query: string
  country: string // python-jobspy's country_indeed, e.g. "canada", "uk", "germany"
  location?: string
  sites: Site[]
  limit: number
  hours_old?: number
  is_remote?: boolean
  job_type?: string
  fetch_description?: boolean
}

export async function runBridge(opts: BridgeOpts): Promise<RawRow[]> {
  const py = pythonPath()
  if (!existsSync(py)) {
    const err = new Error(
      `python-jobspy environment not found at ${py}. Create it with: python -m venv "<dir>" && "<dir>/Scripts/python" -m pip install python-jobspy==1.2.0, then set JOBSPY_PYTHON or use the default location (see SKILL.md Setup).`,
    )
    ;(err as Error & { code?: string }).code = "MISSING_DEPENDENCY"
    throw err
  }
  const proc = Bun.spawn([py, "-I", BRIDGE, JSON.stringify(opts)], { stdout: "pipe", stderr: "pipe" })
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  if (code !== 0) {
    let msg = stderr.trim() || `bridge exited with code ${code}`
    let errCode = "SEARCH_FAILED"
    try {
      const parsed = JSON.parse(stderr.trim().split("\n").pop() ?? "")
      msg = parsed.error ?? msg
      errCode = parsed.code ?? errCode
    } catch {
      // stderr was not our JSON (e.g. a Python traceback); keep it as the message.
    }
    const err = new Error(msg)
    ;(err as Error & { code?: string }).code = errCode
    throw err
  }
  return (JSON.parse(stdout) as { results: RawRow[] }).results
}

/** Merge new rows into the temp-dir cache (keeps the most recent 1,000). */
export function cacheJobs(jobs: JobDetail[]): void {
  let cache: Record<string, JobDetail & { cachedAt: number }> = {}
  try {
    if (existsSync(CACHE)) cache = JSON.parse(readFileSync(CACHE, "utf8"))
  } catch {
    cache = {}
  }
  const now = Date.now()
  for (const j of jobs) cache[j.id] = { ...j, cachedAt: now }
  const kept = Object.values(cache)
    .sort((a, b) => b.cachedAt - a.cachedAt)
    .slice(0, 1000)
  try {
    writeFileSync(CACHE, JSON.stringify(Object.fromEntries(kept.map((j) => [j.id, j]))))
  } catch {
    // Best effort: detail falls back to "run search again".
  }
}

export function cachedJob(id: string): JobDetail | null {
  try {
    if (!existsSync(CACHE)) return null
    const cache = JSON.parse(readFileSync(CACHE, "utf8")) as Record<string, JobDetail>
    return cache[id] ?? null
  } catch {
    return null
  }
}

// Glassdoor's country sites. A listed suffix only, so look-alike hosts (glassdoor.evil.io) are rejected.
const GLASSDOOR_HOST = /(^|\.)glassdoor\.(com|ca|co\.uk|ie|de|at|ch|fr|be|nl|es|it|co\.in|com\.au|co\.nz|sg|com\.hk|com\.br|com\.mx)$/

/** Accept a JobSpy id ("in-<jk>", "gd-<id>") or an Indeed / Glassdoor posting URL. */
export function normalizeId(input: string): string | null {
  const s = input.trim()
  if (/^(in|gd|zr|go)-[A-Za-z0-9_-]+$/.test(s)) return s
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  const host = u.hostname.toLowerCase()
  if (/(^|\.)indeed\.com$/.test(host)) {
    const jk = u.searchParams.get("jk") ?? u.searchParams.get("vjk")
    return jk ? `in-${jk}` : null
  }
  if (GLASSDOOR_HOST.test(host)) {
    const jl = u.searchParams.get("jl")
    return jl ? `gd-${jl}` : null
  }
  return null
}
