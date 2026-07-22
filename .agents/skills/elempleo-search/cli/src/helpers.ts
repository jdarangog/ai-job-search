// Data source: elempleo.com Colombia public search + detail pages.
// No authentication required. Each search result card carries a
// `data-ga4-offerdata` attribute holding a JSON blob with the offer's id, title,
// company, location and salary — we parse that (robust) rather than scraping
// individual spans. Detail pages expose the full description in <p class="js-description">.

export const BASE_URL = "https://www.elempleo.com"

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

/**
 * True if `url` is an http(s) URL on elempleo's own domain. Guards `detail`
 * against being pointed at an arbitrary host (the offer-path substring alone is
 * not enough to trust a URL).
 */
export function isAllowedUrl(url: string): boolean {
  let host: string
  try {
    const u = new URL(url)
    if (u.protocol !== "https:" && u.protocol !== "http:") return false
    host = u.hostname.toLowerCase()
  } catch {
    return false
  }
  // Registrable domain of BASE_URL, e.g. "elempleo.com" from "www.elempleo.com".
  const domain = new URL(BASE_URL).hostname.toLowerCase().split(".").slice(-2).join(".")
  return host === domain || host.endsWith("." + domain)
}

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

/** Fetch HTML with exponential backoff on 429/5xx. Returns "" on a 404. */
export async function htmlFetch(url: string): Promise<string> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-CO,es;q=0.9,en;q=0.8",
      },
      redirect: "follow",
    })
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) {
        throw new Error(`Request failed: ${response.status} ${response.statusText}`)
      }
      const jitter = Math.floor(Math.random() * 500)
      await new Promise((r) => setTimeout(r, delay + jitter))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (response.status === 404) return ""
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status} ${response.statusText}`)
    }
    return response.text()
  }
  throw new Error("Request failed after max retries")
}

export interface JobCard {
  id: string
  title: string
  company: string | null
  location: string | null
  date: string | null
  salary: string | null
  url: string
}

export interface JobDetail extends JobCard {
  description: string | null
}

function numericEntity(cp: number): string {
  return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => numericEntity(parseInt(dec, 10)))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_, hex) => numericEntity(parseInt(hex, 16)))
    .replace(/&nbsp;/g, " ")
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
}

function clean(html: string): string {
  return decodeHtmlEntities(stripTags(html))
}

function emptyToNull(s: string | undefined | null): string | null {
  const t = (s ?? "").trim()
  return t ? t : null
}

/** Lowercase + strip accents, for accent-insensitive client-side title filtering. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
}

/** True if every whitespace-separated token of `filter` appears in `title`. */
export function titleMatches(title: string, filter: string): boolean {
  const t = normalizeText(title)
  return normalizeText(filter)
    .split(/\s+/)
    .filter(Boolean)
    .every((tok) => t.includes(tok))
}

interface Ga4Offer {
  id?: number | string
  title?: string
  company?: string
  location?: string
  salary?: string
}

/**
 * Parse the search-results HTML into job cards by reading each card's
 * `data-ga4-offerdata` JSON. Cards are parsed independently so one malformed
 * card can't break the rest.
 */
export function parseJobCards(html: string): JobCard[] {
  const results: JobCard[] = []
  const chunks = html.split(/class="col-md-12 result-item/).slice(1)

  for (const chunk of chunks) {
    const ga4Match = chunk.match(/data-ga4-offerdata="([^"]*)"/)
    if (!ga4Match) continue

    // The attribute encodes JSON quotes as &quot;. Rebuild valid JSON, parse,
    // then decode any remaining numeric entities in the string values.
    const jsonStr = ga4Match[1]
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, "&")
    let offer: Ga4Offer
    try {
      offer = JSON.parse(jsonStr) as Ga4Offer
    } catch {
      continue
    }
    if (offer.id === undefined || offer.title === undefined) continue

    const id = String(offer.id)
    const title = decodeHtmlEntities(String(offer.title)).trim()
    if (!title) continue

    const company = emptyToNull(offer.company ? decodeHtmlEntities(offer.company) : null)
    const location = emptyToNull(offer.location ? decodeHtmlEntities(offer.location) : null)
    const salary = emptyToNull(offer.salary ? decodeHtmlEntities(offer.salary) : null)

    // Offer URL from data-url (fallback: reconstruct from id is not possible
    // without the slug, so skip if absent).
    let url: string | null = null
    const urlMatch = chunk.match(/data-url="([^"]*ofertas-trabajo[^"]*)"/)
    if (urlMatch) {
      const href = decodeHtmlEntities(urlMatch[1])
      url = href.startsWith("http") ? href : `${BASE_URL}${href}`
    }
    if (!url) continue

    // Relative posting date from the offer-date badge (text after the clock icon).
    let date: string | null = null
    const dateMatch = chunk.match(/js-offer-date[^"]*"[^>]*>([\s\S]*?)<\/span>/i)
    if (dateMatch) date = emptyToNull(clean(dateMatch[1]))

    results.push({ id, title, company, location, date, salary, url })
  }

  return results
}

/** Parse a single offer detail page. */
export function parseJobDetail(html: string, id: string, url: string): JobDetail {
  // Title: prefer the js-offer-title element, fall back to the first <h1>.
  let title = "(sin titulo)"
  const t1 = html.match(/class="[^"]*js-offer-title[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i)
  if (t1 && clean(t1[1])) {
    title = clean(t1[1])
  } else {
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
    if (h1 && clean(h1[1])) title = clean(h1[1])
  }

  const companyMatch = html.match(/class="[^"]*js-company-name[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i)
  const company = companyMatch ? emptyToNull(clean(companyMatch[1])) : null

  const cityMatch = html.match(/class="[^"]*js-joboffer-city[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i)
  const location = cityMatch ? emptyToNull(clean(cityMatch[1])) : null

  const salaryMatch = html.match(/class="[^"]*js-joboffer-salary[^"]*"[^>]*>([\s\S]*?)<\/[a-z0-9]+>/i)
  const salary = salaryMatch ? emptyToNull(clean(salaryMatch[1])) : null

  // Description: the real body lives in <div class="description-block e-container-keywords">.
  let description: string | null = null
  let afterDesc = html.split('class="description-block e-container-keywords"')[1]
  if (afterDesc) {
    // Bound to the description container: everything after it is hidden field
    // data and related-offer / footer chrome.
    afterDesc = afterDesc.split(/offer-data-additional|ee-related|ee-keywords|Habilidades clave/)[0]
    afterDesc = afterDesc.replace(/^[^<]*>/, "") // drop the tail of the opening tag left by the split
    afterDesc = afterDesc.replace(/<[^>]*$/, "") // drop a dangling partial tag left by the split
    const withBreaks = afterDesc
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
    let desc = decodeHtmlEntities(stripTags(withBreaks))
      .replace(/^Descripci[oó]n del cargo\s*/i, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
    // Trim trailing chrome that follows the posting body.
    const cut = desc.search(
      /(Palabras clave|Criterios de b[uú]squeda|Cargos? relacionados?|Empleos? relacionados?|Vacantes? similares|Ver m[aá]s ofertas|Datos complementarios)/i,
    )
    if (cut > 60) desc = desc.slice(0, cut).trim()
    description = desc || null
  }

  return { id, title, company, location, date: null, salary, url, description }
}
