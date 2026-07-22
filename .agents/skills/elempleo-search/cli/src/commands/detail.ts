import { BASE_URL, htmlFetch, isAllowedUrl, parseJobDetail, writeError } from "../helpers.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
}

/**
 * elempleo detail pages are addressed by their full slug URL (the numeric id
 * alone does not reconstruct the slug), so `detail` expects the URL emitted by
 * `search`. A bare numeric id is accepted as a best-effort fallback.
 */
function normalizeUrl(input: string): { url: string; id: string } | null {
  if (input.includes("/ofertas-trabajo/")) {
    const url = input.startsWith("http") ? input.split("#")[0] : `${BASE_URL}${input.split("#")[0]}`
    // Reject absolute URLs that point off-domain (only relative paths, which we
    // prefix with BASE_URL above, or on-site absolute URLs are trusted).
    if (!isAllowedUrl(url)) return null
    const idMatch = url.match(/-(\d{5,})(?:\?|$)/) || url.match(/(\d{5,})/)
    return { url, id: idMatch ? idMatch[1] : input }
  }
  const bare = input.match(/^\d{5,}$/)
  if (bare) {
    // Best effort; elempleo usually redirects a partial slug to the canonical URL.
    return { url: `${BASE_URL}/co/ofertas-trabajo/oferta-${input}`, id: input }
  }
  return null
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  const norm = normalizeUrl(opts.id)
  if (!norm) {
    writeError(
      `Could not parse an offer URL or id from "${opts.id}" (pass the URL from search results)`,
      "BAD_ID",
    )
    return 1
  }
  try {
    const html = await htmlFetch(norm.url)
    if (!html) {
      writeError("Offer not found", "NOT_FOUND")
      return 1
    }
    const job = parseJobDetail(html, norm.id, norm.url)

    if (opts.format === "plain") {
      const lines = [
        job.title,
        `${job.company || "—"} · ${job.location || "—"}`,
        job.salary ? `Salario: ${job.salary}` : "",
        "",
        job.description || "(sin descripción)",
        "",
        `URL: ${job.url}`,
      ].filter((l) => l !== "")
      process.stdout.write(lines.join("\n") + "\n")
    } else {
      process.stdout.write(JSON.stringify(job, null, 2) + "\n")
    }
    return 0
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "DETAIL_FAILED")
    return 1
  }
}
