import { getDetail, ATS_NAMES, type AtsName } from "../ats.js"
import { permitMentions, writeError } from "../helpers.js"
import { makeMatcher } from "../market.js"
import { findCompany, loadRegistry, type Company, type Registry } from "../registry.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
  /** Registry to resolve boards and the market from; null reads any supported URL with inCountry: null. */
  registryPath: string | null
}

export interface ParsedRef {
  ats: AtsName
  board: string
  jobId: string
  workdayHost?: string
  workdaySite?: string
  oracleSite?: string
  njoynClid?: string
}

/**
 * Accept a search-result id ("<ats>:<board>:<job id>") or a posting URL on one of
 * the supported ATS hosts. Any other host is rejected.
 */
export function parseRef(input: string): ParsedRef | null {
  const s = input.trim()
  const idm = s.match(/^([a-z]+):([^:]+):(.+)$/)
  if (idm && (ATS_NAMES as string[]).includes(idm[1])) return { ats: idm[1] as AtsName, board: idm[2], jobId: idm[3] }

  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  const host = u.hostname.toLowerCase()
  const parts = u.pathname.split("/").filter(Boolean)
  // Greenhouse boards embedded on a company site (".../jobs?gh_jid=123") carry no
  // board slug in the URL, so only the greenhouse.io hosts are parsed here;
  // runDetail resolves embedded-board URLs against the registry (ghJidCandidates).
  if (/^(boards|job-boards)\.greenhouse\.io$/.test(host) && parts.length >= 3 && parts[1] === "jobs") {
    return { ats: "greenhouse", board: parts[0], jobId: parts[2] }
  }
  if (host === "jobs.lever.co" && parts.length >= 2) return { ats: "lever", board: parts[0], jobId: parts[1] }
  if (host === "jobs.ashbyhq.com" && parts.length >= 2) return { ats: "ashby", board: parts[0], jobId: parts[1] }
  if (host === "jobs.smartrecruiters.com" && parts.length >= 2) {
    const id = parts[1].match(/^(\d+)/)
    return id ? { ats: "smartrecruiters", board: parts[0], jobId: id[1] } : null
  }
  // Oracle Recruiting Cloud: https://<pod>.fa.<region>.oraclecloud.com/hcmUI/CandidateExperience/<lang>/sites/<site>/job/<id>
  if (/^[a-z0-9-]+\.fa\.[a-z0-9-]+\.oraclecloud\.com$/.test(host)) {
    const si = parts.indexOf("sites")
    const ji = parts.indexOf("job")
    if (si < 0 || ji < 0 || !parts[si + 1] || !/^\d+$/.test(parts[ji + 1] ?? "")) return null
    return { ats: "oracle", board: host, jobId: parts[ji + 1], oracleSite: parts[si + 1] }
  }
  // Njoyn: https://cgi.njoyn.com/corp/xweb/xweb.asp?...&clid=21001&Page=JobDetails&Jobid=J1026-0818
  if (/^[a-z0-9-]+\.njoyn\.com$/.test(host)) {
    const q = new Map([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v]))
    const jobId = q.get("jobid")
    const clid = (q.get("clid") ?? "").replace(/^0+/, "")
    if (!jobId || !/^J[\w-]+$/i.test(jobId) || !/^\d+$/.test(clid)) return null
    return { ats: "njoyn", board: host, jobId: jobId.toUpperCase(), njoynClid: clid }
  }
  const wd = host.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/)
  if (wd) {
    // https://<tenant>.wdN.myworkdayjobs.com/[<locale>/]<site>/job/<...>
    const jobIdx = parts.indexOf("job")
    if (jobIdx < 1) return null
    const site = parts[jobIdx - 1]
    return {
      ats: "workday",
      board: wd[1],
      jobId: "/" + parts.slice(jobIdx).join("/"),
      workdayHost: host,
      workdaySite: site,
    }
  }
  return null
}

/**
 * Greenhouse boards embedded on an employer's own site (stripe.com/jobs/search?gh_jid=123,
 * tower-research.com/open-positions/?gh_jid=123) carry the job id but no board slug.
 * Candidate boards are registered Greenhouse companies whose slug, key or name matches
 * the site's domain label; runDetail confirms the right one by fetching the posting.
 */
export function ghJidCandidates(input: string, companies: Company[]): Array<{ board: string; jobId: string }> {
  let u: URL
  try {
    u = new URL(input.trim())
  } catch {
    return []
  }
  const jobId = u.searchParams.get("gh_jid")
  if (!jobId || !/^\d+$/.test(jobId)) return []
  const labels = u.hostname.toLowerCase().split(".")
  const label = (labels.length >= 2 ? labels[labels.length - 2] : labels[0]).replace(/[^a-z0-9]/g, "")
  if (label.length < 3) return []
  const norm = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "")
  return companies
    .filter((c) => c.ats === "greenhouse" && c.slug)
    .filter((c) => [c.slug, c.key, c.name].map(norm).some((n) => n.length >= 3 && (n.startsWith(label) || label.startsWith(n))))
    .map((c) => ({ board: c.slug!, jobId }))
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  let reg: Registry | null = null
  try {
    reg = opts.registryPath ? loadRegistry(opts.registryPath) : null
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), (e as { code?: string }).code ?? "NO_REGISTRY")
    return 1
  }
  const m = reg ? makeMatcher(reg.market) : null
  let ref = parseRef(opts.id)
  if (!ref) {
    for (const cand of ghJidCandidates(opts.id, reg?.employers ?? [])) {
      const c = findCompany(reg, "greenhouse", cand.board)
      if (c && (await getDetail(c, cand.jobId, m).catch(() => null))) {
        ref = { ats: "greenhouse", board: cand.board, jobId: cand.jobId }
        break
      }
    }
  }
  if (!ref) {
    writeError(`Could not parse a supported ATS posting id or URL from "${opts.id}"`, "BAD_ID")
    return 1
  }
  let company: Company | undefined = findCompany(reg, ref.ats, ref.board)
  if (!company) {
    // Not in the registry: still fetchable for slug-addressed boards, and for Workday URLs.
    if (ref.ats === "workday") {
      if (!ref.workdayHost || !ref.workdaySite) {
        writeError(`Workday board "${ref.board}" is not in the employer registry; pass the posting URL instead`, "UNKNOWN_BOARD")
        return 1
      }
      company = { key: ref.board, name: ref.board, ats: "workday", workday: { host: ref.workdayHost, tenant: ref.board, site: ref.workdaySite } }
    } else if (ref.ats === "oracle") {
      if (!ref.oracleSite) {
        writeError(`Oracle site "${ref.board}" is not in the employer registry; pass the posting URL instead`, "UNKNOWN_BOARD")
        return 1
      }
      company = { key: ref.board, name: ref.board, ats: "oracle", oracle: { host: ref.board, site: ref.oracleSite } }
    } else if (ref.ats === "njoyn") {
      if (!ref.njoynClid) {
        writeError(`Njoyn site "${ref.board}" is not in the employer registry; pass the posting URL instead`, "UNKNOWN_BOARD")
        return 1
      }
      company = { key: ref.board, name: ref.board, ats: "njoyn", njoyn: { host: ref.board, clid: ref.njoynClid } }
    } else {
      company = { key: ref.board, name: ref.board, ats: ref.ats, slug: ref.board }
    }
  }
  try {
    const job = await getDetail(company, ref.jobId, m)
    if (!job) {
      writeError("Posting not found (closed or removed)", "NOT_FOUND")
      return 1
    }
    const mentions = permitMentions(job.description)
    if (opts.format === "plain") {
      const lines = [
        job.title,
        `${job.company} · ${job.location ?? "-"} · ${job.date ?? "-"}`,
        "",
        job.employmentType ? `Employment: ${job.employmentType}` : "",
        job.department ? `Department: ${job.department}` : "",
        job.compensation ? `Compensation: ${job.compensation}` : "",
        `Sponsorship evidence: ${company.sponsor ? [company.sponsor.source, company.sponsor.period, company.sponsor.detail].filter(Boolean).join(", ") : "none recorded"}`,
        `In ${m ? m.country : "the target country"}: ${job.inCountry === null ? "unknown (no --country given)" : job.inCountry ? "yes" : "no"}`,
        mentions.length ? `Work-authorization mentions:\n${mentions.map((m) => `- ${m}`).join("\n")}` : "Work-authorization mentions: none found",
        job.contacts?.length
          ? `Named contacts:\n${job.contacts.map((k) => `- ${k.role}: ${[k.name, k.email].filter(Boolean).join(", ")}`).join("\n")}`
          : "",
        "",
        job.description ?? "(no description)",
        "",
        `URL: ${job.url}`,
        job.applyUrl && job.applyUrl !== job.url ? `Apply: ${job.applyUrl}` : "",
      ].filter((l) => l !== "")
      process.stdout.write(lines.join("\n") + "\n")
    } else {
      process.stdout.write(JSON.stringify({ ...job, sponsorEvidence: company.sponsor ?? null, permitMentions: mentions }, null, 2) + "\n")
    }
    return 0
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "DETAIL_FAILED")
    return 1
  }
}
