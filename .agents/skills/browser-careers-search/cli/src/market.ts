// The target market: which country a posting must be in, and how to recognise that
// country in the free-text locations ATS boards return. Read from the "market" block
// of employers.json (written by /market-setup). Everything but the country code is
// optional; the country's English name is always included.

export interface Market {
  /** ISO 3166-1 alpha-2 code, e.g. "GB", "DE", "CA". */
  country: string
  /** The country's names as postings write them, in every language used there: "Germany", "Deutschland". */
  names?: string[]
  /** Case-sensitive tokens that also name the country: alpha-3 ("DEU"), common abbreviations ("UK"). */
  codes?: string[]
  /** Regions and cities whose names aren't shared with well-known places abroad. */
  places?: string[]
  /** Region abbreviations as they follow a comma ("Munich, BY") or the country code ("DE-BY"). Case-sensitive. */
  regionCodes?: string[]
}

export interface Matcher {
  country: string
  /** True when a free-text location names the country, one of its listed places, codes or regions. */
  text(location: string | null | undefined): boolean
  /** True when a structured country value (an ISO code or a country name) is this country. */
  isCountry(value: string | null | undefined): boolean
}

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "")
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** The English name of an ISO 3166-1 alpha-2 country code, or null if the code is unknown. */
export function englishName(code: string): string | null {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase())
    return name && name !== code.toUpperCase() ? name : null
  } catch {
    return null
  }
}

export function makeMatcher(market: Market): Matcher {
  const cc = (market.country ?? "").trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(cc)) throw new Error(`market.country must be an ISO 3166-1 alpha-2 code, got "${market.country}"`)
  const names = [...new Set([...(market.names ?? []), englishName(cc)].filter((n): n is string => !!n && !!n.trim()))]
  const words = [...names, ...(market.places ?? [])].map((w) => fold(w).trim()).filter(Boolean)
  // Unicode-aware word edges, so "Köln" and "Montréal" match as whole words after accent folding.
  const wordRe = words.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "iu") : null
  const codes = (market.codes ?? []).filter(Boolean)
  const regions = (market.regionCodes ?? []).filter(Boolean)
  const codeParts = codes.map((c) => `\\b${esc(c)}\\b`)
  if (regions.length) {
    const alt = regions.map(esc).join("|")
    codeParts.push(`,\\s*(?:${alt})\\b`, `\\b${cc}[-_ ](?:${alt})\\b`)
  }
  // Case-sensitive on purpose: "CA" after a comma is California for a US board, "ON" is Ontario.
  const codeRe = codeParts.length ? new RegExp(codeParts.join("|")) : null
  const nameSet = new Set(names.map((n) => fold(n).trim().toLowerCase()))
  return {
    country: cc,
    text(location) {
      if (!location) return false
      const t = fold(location)
      return !!(wordRe?.test(t) || codeRe?.test(t))
    },
    isCountry(value) {
      if (!value) return false
      const v = fold(value).trim()
      return v.toUpperCase() === cc || codes.includes(v) || nameSet.has(v.toLowerCase())
    },
  }
}

// Offices that global boards list. A board marked allInCountry still drops a row naming one of
// these, unless the market itself claims the place (London is foreign for Canada, home for the UK).
const FOREIGN_PLACES = [
  "London", "New York", "Chicago", "Boston", "San Francisco", "Seattle", "Austin", "Atlanta", "Toronto", "Vancouver",
  "Montreal", "Singapore", "Hong Kong", "Tokyo", "Sydney", "Melbourne", "Dublin", "Paris", "Berlin", "Munich", "Frankfurt",
  "Amsterdam", "Zurich", "Luxembourg", "Madrid", "Barcelona", "Milan", "Stockholm", "Copenhagen", "Warsaw", "Krakow",
  "Mumbai", "Bengaluru", "Bangalore", "Pune", "Hyderabad", "Chennai", "Gurugram", "Manila", "Mexico City", "Sao Paulo",
  "United States", "USA", "United Kingdom", "UK", "India", "Canada", "Germany", "France", "Ireland", "Australia",
  "Netherlands", "Poland", "Spain", "Brazil", "China", "Japan", "Mexico",
]

/** True when a location names a well-known place outside the market. */
export function namesForeignPlace(location: string | null | undefined, m: Matcher): boolean {
  if (!location) return false
  const t = fold(location)
  return FOREIGN_PLACES.some((p) => !m.text(p) && new RegExp(`(?<![\\p{L}\\p{N}])${esc(p)}(?![\\p{L}\\p{N}])`, "iu").test(t))
}
