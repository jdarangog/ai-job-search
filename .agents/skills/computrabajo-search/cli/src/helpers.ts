// Data source: Computrabajo Colombia public search + detail pages (co.computrabajo.com).
// No authentication required. Search returns server-rendered HTML with a list of
// <article class="box_offer"> cards; detail returns a single offer's HTML.
// Parsed with regex (the markup is shallow and stable enough; a full DOM parser
// is unnecessary). Each card is parsed independently so one bad card can't break
// the rest.

export const BASE_URL = "https://co.computrabajo.com"

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

/**
 * True if `url` is an http(s) URL on Computrabajo's own domain. Guards `detail`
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
  // Registrable domain of BASE_URL, e.g. "computrabajo.com" from "co.computrabajo.com".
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
  contractType: string | null
  workday: string | null
  tags: string[]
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

/** Slugify a search term or city for Computrabajo's path-based URLs. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

/**
 * Map a job-age in days to Computrabajo's ?pubdate value. Computrabajo accepts a
 * fixed set of buckets; we snap to the nearest supported one.
 */
export function jobageToPubdate(days: number): string | null {
  if (!days || days <= 0 || days >= 9999) return null
  if (days <= 1) return "1"
  if (days <= 3) return "3"
  if (days <= 7) return "7"
  if (days <= 15) return "15"
  return "30"
}

/**
 * Parse the search-results HTML into job cards. We split on the offer article
 * boundary and parse each chunk independently.
 */
export function parseJobCards(html: string): JobCard[] {
  const results: JobCard[] = []
  const chunks = html.split(/<article class="box_offer/).slice(1)

  for (const chunk of chunks) {
    // Offer id lives in data-id='<HEX>' (also the element id).
    const idMatch = chunk.match(/data-id=['"]([A-Fa-f0-9]{16,})['"]/)
    if (!idMatch) continue
    const id = idMatch[1]

    // Title + relative URL from the primary offer link.
    const linkMatch = chunk.match(
      /<a class="js-o-link[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i,
    )
    if (!linkMatch) continue
    const href = decodeHtmlEntities(linkMatch[1]).split("#")[0]
    const url = href.startsWith("http") ? href : `${BASE_URL}${href}`
    const title = clean(linkMatch[2])
    if (!title) continue

    // Company lives in the <p class="dFlex vm_fx fs16 fc_base mt5"> block. Named
    // employers render an /empresas/ anchor; confidential offers show a plain
    // descriptor (e.g. "Importante empresa del sector") with an optional rating.
    let company: string | null = null
    const compBlock = chunk.match(
      /<p class="dFlex vm_fx fs16 fc_base mt5">([\s\S]*?)<\/p>/i,
    )
    if (compBlock) {
      const linkInside = compBlock[1].match(
        /href="[^"]*\/empresas\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i,
      )
      if (linkInside) {
        company = clean(linkInside[1]) || null
      } else {
        // Drop a leading star-rating token like "4,6" before the descriptor.
        company = clean(compBlock[1]).replace(/^\d+[.,]\d+\s*/, "").trim() || null
      }
    }

    // Location: the plain <p class="fs16 fc_base mt5"> block's inner span.
    let location: string | null = null
    const locMatch = chunk.match(
      /<p class="fs16 fc_base mt5">\s*<span class="mr10">([\s\S]*?)<\/span>/i,
    )
    if (locMatch) location = clean(locMatch[1]) || null

    // Relative posting date, e.g. "Hace 2 horas" / "Ayer" / "Hace 5 días".
    let date: string | null = null
    const dateMatch = chunk.match(/<p class="fs13 fc_aux[^"]*">([\s\S]*?)<\/p>/i)
    if (dateMatch) date = clean(dateMatch[1]) || null

    // Salary (when disclosed).
    let salary: string | null = null
    const salMatch = chunk.match(/i_salary"><\/span>([\s\S]*?)<\/span>/i)
    if (salMatch) salary = clean(salMatch[1]) || null

    results.push({ id, title, company, location, date, salary, url })
  }

  return results
}

/** Parse a single offer detail page. */
export function parseJobDetail(html: string, id: string, url: string): JobDetail {
  const titleMatch = html.match(/<h1 class="fwB fs24[^"]*"[^>]*>([\s\S]*?)<\/h1>/i)
  const title = titleMatch ? clean(titleMatch[1]) : "(sin titulo)"

  // Subtitle line: "Company - Location".
  let company: string | null = null
  let location: string | null = null
  const subMatch = html.match(/<p class="fs16">([\s\S]*?)<\/p>/i)
  if (subMatch) {
    const sub = clean(subMatch[1])
    const idx = sub.indexOf(" - ")
    if (idx !== -1) {
      company = sub.slice(0, idx).trim() || null
      location = sub.slice(idx + 3).trim() || null
    } else {
      location = sub || null
    }
  }

  // Description block: the section flagged div-link="oferta", up to the next section.
  let description: string | null = null
  const afterOferta = html.split('div-link="oferta"')[1]
  if (afterOferta) {
    let block = afterOferta.split(/div-link="(?:empresa|evaluaciones|salarios|similares)"/)[0]
    block = block.replace(/^[^<]*>/, "") // drop the tail of the opening tag left by the split
    block = block.replace(/<[^>]*$/, "") // drop a dangling partial tag left by the split
    const withBreaks = block
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
    let desc = decodeHtmlEntities(stripTags(withBreaks))
      .replace(/^Descripci[oó]n de la oferta\s*/i, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
    // Trim trailing UI chrome that follows the posting body.
    const cut = desc.search(
      /(Aplicar\s+Postulado|Av[ií]same con ofertas|Denunciar empleo|Gracias por ayudarnos a mejorar|Comparte esta oferta|Reportar abuso)/i,
    )
    if (cut > 80) desc = desc.slice(0, cut).trim()
    description = desc || null
  }

  // Meta tags: salary, contract type, workday.
  const tags: string[] = []
  const tagRe = /<span class="tag base[^"]*">([\s\S]*?)<\/span>/gi
  let tm: RegExpExecArray | null
  while ((tm = tagRe.exec(html)) !== null) {
    const t = clean(tm[1])
    if (t && !tags.includes(t)) tags.push(t)
  }
  const salary = tags.find((t) => /\$/.test(t)) ?? null
  const contractType = tags.find((t) => /contrato/i.test(t)) ?? null
  const workday =
    tags.find((t) => /(tiempo completo|medio tiempo|por horas|jornada)/i.test(t)) ?? null

  return {
    id,
    title,
    company,
    location,
    date: null,
    salary,
    url,
    description,
    contractType,
    workday,
    tags,
  }
}
