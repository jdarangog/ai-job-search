import { BASE_URL, htmlFetch, isAllowedUrl, parseJobDetail, writeError } from "../helpers.js"

export interface DetailOpts {
  id: string
  format: "json" | "plain"
}

/**
 * Computrabajo detail pages are addressed by their full slug URL (the offer id
 * alone does not reconstruct the slug), so `detail` expects the URL emitted by
 * `search`. We still accept a bare id and fall back to a best-effort URL.
 */
function normalizeUrl(input: string): { url: string; id: string } | null {
  // Full URL or relative offer path.
  if (input.includes("/ofertas-de-trabajo/")) {
    const url = input.startsWith("http") ? input.split("#")[0] : `${BASE_URL}${input.split("#")[0]}`
    // Reject absolute URLs that point off-domain (only relative paths, which we
    // prefix with BASE_URL above, or on-site absolute URLs are trusted).
    if (!isAllowedUrl(url)) return null
    const idMatch = url.match(/-([A-Fa-f0-9]{16,})(?:\?|$)/)
    return { url, id: idMatch ? idMatch[1] : input }
  }
  // Bare hex id — best effort (Computrabajo usually redirects to the canonical slug).
  const bare = input.match(/^[A-Fa-f0-9]{16,}$/)
  if (bare) {
    return { url: `${BASE_URL}/ofertas-de-trabajo/-${input}`, id: input }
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
        "",
        job.salary ? `Salario: ${job.salary}` : "",
        job.contractType ? `Contrato: ${job.contractType}` : "",
        job.workday ? `Jornada: ${job.workday}` : "",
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
