# computrabajo-cli

Zero-dependency Bun/TypeScript CLI that searches **Computrabajo Colombia**
(`co.computrabajo.com`) public job listings and fetches single-offer details.
Part of the `ai-job-search` portal-skill family (same command/flag/output contract
as `linkedin-search`).

## Install

```bash
cd .agents/skills/computrabajo-search/cli
bun install   # dev types only — no runtime dependencies
```

## Usage

```bash
# Search
bun run src/cli.ts search -q "ingeniero mecanico" -l "Bogota" --jobage 15 --format table
bun run src/cli.ts search -q "ingeniero biomedico" -l "Medellin" --format json

# Detail (pass the URL from search results)
bun run src/cli.ts detail "<offer-url>" --format plain
```

See `../SKILL.md` for the full flag reference and examples, and `../url-reference.md`
for the parsing anchors.

## Develop / test

```bash
bun run typecheck   # tsc --noEmit
bun test            # unit tests (offline) + one live network smoke test
```

## How it works

- `src/cli.ts` — arg parsing, help, command dispatch.
- `src/helpers.ts` — fetch with backoff, slugify, HTML entity decode, card + detail parsers.
- `src/commands/search.ts` — builds the path-based search URL, renders json/table/plain.
- `src/commands/detail.ts` — fetches an offer by URL and parses its full description.

Personal use only — uses Computrabajo's public pages; keep volume low.
