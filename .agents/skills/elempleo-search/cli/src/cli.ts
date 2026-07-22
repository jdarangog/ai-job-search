#!/usr/bin/env bun
// Self-contained CLI for browsing jobs on elempleo.com Colombia's public pages.
//
// IMPORTANT: elempleo's keyword search is served by an authorized API
// (/co/api/joboffers/findbyfilter → 401 without login), so arbitrary keyword
// search is NOT available on public pages. What IS public is elempleo's curated
// taxonomy feeds — by city (bogota, medellin, cali...) and by modality
// (trabajo-teletrabajo, trabajo-sin-experiencia...). This CLI browses those feeds
// and can filter the results by title client-side (--query / -q).
//
// Personal use only. Keep volume low; do not use commercially or for bulk data.

import { runSearch, type SearchOpts } from "./commands/search.js"
import { runDetail, type DetailOpts } from "./commands/detail.js"
import { normalizeText } from "./helpers.js"

interface Flags {
  _: string[]
  [k: string]: string | boolean | string[]
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] }
  const alias: Record<string, string> = { q: "query", l: "city", n: "limit" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith("--") || a.startsWith("-")) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "")
      const next = argv[i + 1]
      if (next === undefined || next.startsWith("-")) {
        flags[key] = true
      } else {
        flags[key] = next
        i++
      }
    } else {
      ;(flags._ as string[]).push(a)
    }
  }
  return flags
}

const HELP = `elempleo-cli — browse jobs on elempleo.com Colombia (public taxonomy feeds)

NOTE: elempleo's keyword search is login-gated, so this browses public feeds
(by city / by modality) and filters by title client-side with --query.

USAGE
  bun run src/cli.ts search [feed flags] [--query "<title filter>"] [flags]
  bun run src/cli.ts detail <url|id> [--format json|plain]

FEED FLAGS (pick one dimension; precedence: --feed > --remote/--no-experience > --city)
  --city, -l <name>       City feed, e.g. "bogota", "medellin", "cali".
  --remote                Remote-work feed (trabajo-teletrabajo).
  --no-experience         Entry-level feed (trabajo-sin-experiencia). Combine with
                          --remote for the remote entry-level feed.
  --feed <slug>           Raw elempleo taxonomy slug override.
  (none)                  Latest offers feed.

OTHER FLAGS
  --query, -q <text>      Client-side TITLE filter (accent/case-insensitive; all
                          words must appear). e.g. -q "ingeniero". When set, up to
                          5 feed pages are scanned to collect matches.
  --page <n>              1-indexed start page (~20 offers/page). Default 1.
  --limit, -n <n>         Cap results emitted.
  --format <fmt>          json (default) | table | plain.

EXAMPLES
  bun run src/cli.ts search --remote -q "ingeniero" --format table
  bun run src/cli.ts search --city medellin -q "ingeniero" --limit 15 --format table
  bun run src/cli.ts search --remote --no-experience --format table
  bun run src/cli.ts search --city bogota -q "biomedico" --format plain
  bun run src/cli.ts detail "https://www.elempleo.com/co/ofertas-trabajo/...-<ID>" --format plain

Personal use only — uses elempleo's public pages; keep volume low.
`

function resolveFeed(flags: Flags): string {
  if (typeof flags.feed === "string") return flags.feed.replace(/^\/+|\/+$/g, "")
  const remote = flags.remote === true || flags.remote === "true"
  const noExp = flags["no-experience"] === true || flags["no-experience"] === "true"
  if (remote && noExp) return "trabajo-sin-experiencia-modalidad-remoto"
  if (remote) return "trabajo-teletrabajo"
  if (noExp) return "trabajo-sin-experiencia"
  if (typeof flags.city === "string" && flags.city.trim()) {
    return normalizeText(flags.city).replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
  }
  return ""
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2)
  const flags = parseFlags(argv)
  const cmd = (flags._ as string[])[0]

  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP)
    return cmd ? 0 : 1
  }

  if (cmd === "search") {
    const fmt = (flags.format as string) || "json"

    const parseIntFlag = (name: string, raw: string | boolean | string[]): number | null => {
      const val = parseInt(raw as string, 10)
      if (isNaN(val)) {
        process.stderr.write(
          JSON.stringify({ error: `--${name} must be a number, got "${raw}"`, code: "BAD_ARG" }) + "\n",
        )
        return null
      }
      return val
    }

    if (flags.page !== undefined) {
      const v = parseIntFlag("page", flags.page)
      if (v === null) return 1
      flags.page = String(v)
    }
    if (flags.limit !== undefined) {
      const v = parseIntFlag("limit", flags.limit)
      if (v === null) return 1
      flags.limit = String(v)
    }

    const opts: SearchOpts = {
      feedSlug: resolveFeed(flags),
      filter: typeof flags.query === "string" ? flags.query : undefined,
      page: flags.page ? Math.max(1, parseInt(flags.page as string, 10)) : 1,
      limit: flags.limit ? parseInt(flags.limit as string, 10) : undefined,
      format: (["json", "table", "plain"].includes(fmt) ? fmt : "json") as SearchOpts["format"],
    }
    return runSearch(opts)
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1]
    if (!id) {
      process.stderr.write(
        JSON.stringify({ error: "detail requires an <url|id>", code: "NO_ID" }) + "\n",
      )
      return 1
    }
    const fmt = (flags.format as string) || "json"
    const opts: DetailOpts = {
      id,
      format: (fmt === "plain" ? "plain" : "json") as DetailOpts["format"],
    }
    return runDetail(opts)
  }

  process.stderr.write(JSON.stringify({ error: `Unknown command "${cmd}"`, code: "BAD_CMD" }) + "\n")
  return 1
}

main().then((code) => process.exit(code))
