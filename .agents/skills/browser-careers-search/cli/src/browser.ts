// Headless browser plumbing: launch the locally installed Chrome or Edge through
// playwright-core (no bundled browser download), block images/fonts/media to keep
// page loads light, and space out navigations to the same host.

import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core"
import { BlockedError, detectBlock, type BlockInfo } from "./helpers.js"

export type { Browser, BrowserContext, Page }

/**
 * Launch order: BROWSER_PATH (an executable), else BROWSER_CHANNEL, else
 * Chrome then Edge. Headless unless BROWSER_HEADFUL=1 (for debugging a site).
 */
export async function launchBrowser(): Promise<Browser> {
  const headless = process.env.BROWSER_HEADFUL !== "1"
  if (process.env.BROWSER_PATH) return chromium.launch({ executablePath: process.env.BROWSER_PATH, headless })
  const channels = process.env.BROWSER_CHANNEL ? [process.env.BROWSER_CHANNEL] : ["chrome", "msedge"]
  const errors: string[] = []
  for (const channel of channels) {
    try {
      return await chromium.launch({ channel, headless })
    } catch (e) {
      errors.push(`${channel}: ${(e instanceof Error ? e.message : String(e)).split("\n")[0]}`)
    }
  }
  const err = new Error(
    `no usable browser found (${errors.join("; ")}). Install Google Chrome or Microsoft Edge, or set BROWSER_PATH to a Chromium executable`,
  )
  ;(err as Error & { code?: string }).code = "NO_BROWSER"
  throw err
}

const BLOCKED = new Set(["image", "font", "media"])

export async function newContext(browser: Browser): Promise<BrowserContext> {
  // Locale and timezone follow the machine unless BROWSER_LOCALE / BROWSER_TIMEZONE say otherwise.
  const ctx = await browser.newContext({
    locale: process.env.BROWSER_LOCALE || undefined,
    timezoneId: process.env.BROWSER_TIMEZONE || undefined,
    viewport: { width: 1366, height: 900 },
  })
  await ctx.route("**/*", (route) => (BLOCKED.has(route.request().resourceType()) ? route.abort() : route.continue()))
  return ctx
}

const lastVisit = new Map<string, number>()
export const HOST_GAP_MS = Number(process.env.BROWSER_CAREERS_GAP_MS ?? 2000)

/** Wait so that two navigations to the same host are at least HOST_GAP_MS apart. */
export async function politeGap(url: string): Promise<void> {
  const host = new URL(url).host
  const last = lastVisit.get(host)
  const now = Date.now()
  if (last !== undefined && now - last < HOST_GAP_MS) await new Promise((r) => setTimeout(r, HOST_GAP_MS - (now - last)))
  lastVisit.set(host, Date.now())
}

/** Classify the loaded page as a bot-protection block, or null. */
export async function pageBlock(page: Page, status: number | null): Promise<BlockInfo | null> {
  const [title, html] = await Promise.all([page.title().catch(() => ""), page.content().catch(() => "")])
  return detectBlock({ url: page.url(), status, title, html: html.slice(0, 30000) })
}

/**
 * Navigate politely; returns the main response status (null when none). Throws
 * BlockedError when the site answers with a bot-protection page (checkBlock=false
 * leaves that to the caller, as capture does).
 */
export async function gotoPolite(page: Page, url: string, timeoutMs = 45000, checkBlock = true): Promise<number | null> {
  await politeGap(url)
  const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: timeoutMs })
  try {
    await page.waitForLoadState("networkidle", { timeout: 15000 })
  } catch {
    // Long-polling / analytics keep some sites from ever going idle; the DOM is loaded.
  }
  const status = res ? res.status() : null
  if (checkBlock) {
    const block = await pageBlock(page, status)
    if (block) throw new BlockedError(page.url(), block)
  }
  return status
}
