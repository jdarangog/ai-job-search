import {
  BASE_URL,
  htmlFetch,
  parseJobCards,
  titleMatches,
  writeError,
  type JobCard,
} from "../helpers.js"

export interface SearchOpts {
  feedSlug: string // resolved taxonomy slug, e.g. "trabajo-teletrabajo", "medellin", or "" for the default latest feed
  filter?: string // client-side title filter (elempleo keyword search is login-gated)
  page: number
  limit?: number
  format: "json" | "table" | "plain"
}

const MAX_FILTER_PAGES = 5

export function buildUrl(feedSlug: string, page: number): string {
  const path = feedSlug ? `/co/ofertas-empleo/${feedSlug}` : "/co/ofertas-empleo/"
  const qs = page > 1 ? `?PageIndex=${page}` : ""
  return `${BASE_URL}${path}${qs}`
}

function renderTable(cards: JobCard[]): string {
  if (cards.length === 0) return "No results."
  const rows = cards.map((c) => {
    const title = (c.title || "").slice(0, 40).padEnd(40)
    const company = (c.company || "—").slice(0, 24).padEnd(24)
    const loc = (c.location || "—").slice(0, 20).padEnd(20)
    const date = c.date || "—"
    return `${c.id.slice(0, 11).padEnd(11)} ${title} ${company} ${loc} ${date}`
  })
  const header =
    "ID".padEnd(11) +
    " " +
    "TITLE".padEnd(40) +
    " " +
    "COMPANY".padEnd(24) +
    " " +
    "LOCATION".padEnd(20) +
    " DATE"
  return [header, "-".repeat(header.length), ...rows].join("\n")
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const limit = opts.limit ?? (opts.filter ? 20 : 100)
    let cards: JobCard[] = []

    if (opts.filter) {
      // Feed pages are not keyword-filtered server-side, so pull a few pages and
      // keep the ones whose title matches the filter, until we have `limit`.
      const seen = new Set<string>()
      for (let i = 0; i < MAX_FILTER_PAGES; i++) {
        const html = await htmlFetch(buildUrl(opts.feedSlug, opts.page + i))
        const page = parseJobCards(html)
        if (page.length === 0) break
        for (const c of page) {
          if (seen.has(c.id)) continue
          seen.add(c.id)
          if (titleMatches(c.title, opts.filter)) cards.push(c)
        }
        if (cards.length >= limit) break
      }
      cards = cards.slice(0, limit)
    } else {
      const html = await htmlFetch(buildUrl(opts.feedSlug, opts.page))
      cards = parseJobCards(html)
      if (limit >= 0) cards = cards.slice(0, limit)
    }

    if (opts.format === "table") {
      process.stdout.write(renderTable(cards) + "\n")
    } else if (opts.format === "plain") {
      process.stdout.write(
        cards
          .map(
            (c) =>
              `${c.title}\n  ${c.company || "—"} · ${c.location || "—"} · ${c.date || "—"}${
                c.salary ? ` · ${c.salary}` : ""
              }\n  id: ${c.id}\n  ${c.url}`,
          )
          .join("\n\n") + "\n",
      )
    } else {
      process.stdout.write(
        JSON.stringify(
          {
            meta: { count: cards.length, page: opts.page, feed: opts.feedSlug || "latest", filter: opts.filter ?? null },
            results: cards,
          },
          null,
          2,
        ) + "\n",
      )
    }
    return 0
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED")
    return 1
  }
}
