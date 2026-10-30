// The employer registry: 07-markets/<cc>/employers.json in the workspace (written by
// /market-setup), or any file passed with --employers. One entry per employer career
// board, plus the "market" block that says which country postings must be in.
// Extend it with `detect --add`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { dirname, join, resolve } from "path"
import type { AtsName } from "./ats.js"
import type { Market } from "./market.js"

/** Evidence that the employer supports work permits, from a public sponsor list or the employer itself. */
export interface Sponsor {
  source: string // e.g. "UK register of licensed sponsors", "ESDC positive LMIA list"
  period?: string // e.g. "2025Q2-2026Q1", "as of 2026-10-20"
  detail?: string // e.g. route, occupation codes, number of positions
}

export interface Company {
  key: string // unique id, usually the board slug
  name: string
  ats: AtsName
  slug?: string // greenhouse / lever / ashby / smartrecruiters board slug
  /**
   * allInCountry: the board has no country facet because every posting is in the market's country.
   * requireLocation: a global board with no country facet; keep only rows naming a place in the country.
   */
  workday?: { host: string; tenant: string; site: string; allInCountry?: boolean; requireLocation?: boolean }
  /** Oracle Recruiting Cloud: pod host (e.g. edel.fa.us2.oraclecloud.com) and Candidate Experience site number (e.g. CX_2001). */
  oracle?: { host: string; site: string }
  /** Njoyn: host (e.g. cgi.njoyn.com) and client id (clid=21001). */
  njoyn?: { host: string; clid: string }
  careersUrl?: string
  tags?: string[]
  aliases?: string[] // other legal names, used to match sponsor lists
  sponsor?: Sponsor | null
  source?: string // how the entry was found: "named target", "sponsor list", "sector leader", "detect"
  verified?: boolean // false for auto-detected boards until a human checks them
  notes?: string
}

export interface Registry {
  updated: string
  sources: string[]
  market: Market
  employers: Company[]
}

/** The workspace root: five levels above cli/src (.agents/skills/ats-boards-search/cli/src). */
export const WORKSPACE_ROOT = resolve(import.meta.dir, "..", "..", "..", "..", "..")

export class RegistryError extends Error {
  code = "NO_REGISTRY"
}

/** --employers wins; otherwise the country's file under 07-markets/. */
export function registryPath(opts: { country?: string; employers?: string }): string {
  if (opts.employers) return resolve(opts.employers)
  if (opts.country) return join(WORKSPACE_ROOT, "07-markets", opts.country.trim().toLowerCase(), "employers.json")
  throw new RegistryError("pass --country <cc> (reads 07-markets/<cc>/employers.json) or --employers <path>")
}

export function loadRegistry(path: string): Registry {
  if (!existsSync(path)) {
    throw new RegistryError(`no employer registry at ${path}: run /market-setup for this country, or pass --employers <path>`)
  }
  const reg = JSON.parse(readFileSync(path, "utf8")) as Registry
  if (!reg.market?.country) throw new RegistryError(`${path} has no market.country (an ISO 3166-1 alpha-2 code)`)
  reg.employers ??= []
  reg.sources ??= []
  return reg
}

export function saveRegistry(reg: Registry, path: string): void {
  reg.updated = new Date().toISOString().slice(0, 10)
  reg.employers.sort((a, b) => a.name.localeCompare(b.name))
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(reg, null, 2) + "\n")
}

export function findCompany(reg: Registry | null, ats: string, board: string): Company | undefined {
  return reg?.employers.find(
    (c) => c.ats === ats && (c.key === board || c.slug === board || c.workday?.tenant === board || c.oracle?.host === board || c.njoyn?.host === board),
  )
}
