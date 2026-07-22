# elempleo-cli

Zero-dependency Bun/TypeScript CLI that browses **elempleo.com Colombia** public
taxonomy feeds (by city / by modality) and fetches single-offer details. Part of the
`ai-job-search` portal-skill family.

> **Note:** elempleo's keyword search is login-gated (`/co/api/joboffers/findbyfilter`
> → 401), so this CLI browses public city/modality feeds and filters by title
> client-side (`--query`). See `../url-reference.md`.

## Install

```bash
cd .agents/skills/elempleo-search/cli
bun install   # dev types only — no runtime dependencies
```

## Usage

```bash
# Remote engineering jobs
bun run src/cli.ts search --remote -q "ingeniero" --format table

# Engineering jobs in Medellín
bun run src/cli.ts search --city medellin -q "ingeniero" --limit 15 --format table

# Detail (pass the URL from search results)
bun run src/cli.ts detail "<offer-url>" --format plain
```

See `../SKILL.md` for the full flag reference and examples.

## Develop / test

```bash
bun run typecheck   # tsc --noEmit
bun test            # unit tests (offline) + one live network smoke test
```

## How it works

- `src/cli.ts` — arg parsing, help, feed resolution, command dispatch.
- `src/helpers.ts` — fetch with backoff, `data-ga4-offerdata` JSON card parser, detail parser, title filter.
- `src/commands/search.ts` — builds the feed URL, scans pages for client-side filter matches, renders json/table/plain.
- `src/commands/detail.ts` — fetches an offer by URL and parses its full description.

Personal use only — uses elempleo's public pages; keep volume low.
