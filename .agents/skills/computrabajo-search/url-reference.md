# Computrabajo Colombia — URL & Parsing Reference

Documentation of the endpoints and HTML anchors the CLI relies on. Update this file
if Computrabajo changes its markup.

## Base

`https://co.computrabajo.com`

## Search

Path-based (no keyword query param):

```
/trabajo-de-<cargo-slug>[-en-<ciudad-slug>][?pubdate=<n>][&p=<page>]
```

- **Keyword** → slug: NFD-normalized, accents stripped, lowercased, non-alphanumerics
  collapsed to `-`. e.g. `"Ingeniero Mecánico"` → `trabajo-de-ingeniero-mecanico`.
- **Location** → appended path segment `-en-<ciudad-slug>`. e.g. `Bogota` →
  `/trabajo-de-ingeniero-mecanico-en-bogota`. (Confirmed 200; `/empleos-en-...` form 404s.)
- **Recency** → `?pubdate=<n>` where `n ∈ {1,3,7,15,30}` days. `--jobage` snaps to the
  nearest bucket.
- **Pagination** → `?p=<page>` (1-indexed), ~20 results/page.

### Result card anchors

Each result is an `<article class="box_offer ...">`. The CLI splits on
`<article class="box_offer` and parses each chunk independently.

| Field | Anchor |
|-------|--------|
| `id` | `data-id='<HEX>'` attribute (32-char uppercase hex; also the element `id`) |
| `title` + `url` | `<a class="js-o-link ..." href="/ofertas-de-trabajo/...-<ID>#lc=...">Title</a>` — url is the href before `#`, prefixed with the base |
| `company` (named) | `<p class="dFlex vm_fx fs16 fc_base mt5">` → inner `<a href=".../empresas/...">Company</a>` |
| `company` (confidential) | same `<p>` block, plain text descriptor (e.g. "Importante empresa del sector"); a leading `\d+,\d+` rating token is stripped |
| `location` | `<p class="fs16 fc_base mt5"><span class="mr10">City</span></p>` (note: distinct from the company `<p>`, which starts with `dFlex`) |
| `date` | `<p class="fs13 fc_aux mt15">Hace 2 horas</p>` (relative text) |
| `salary` | `<span class="icon i_salary"></span> $ 3.200.000,00 (Mensual)` (when present) |

## Detail

Addressed by the **full slug URL** emitted by search (the id alone does not reconstruct
the slug). Path form:

```
/ofertas-de-trabajo/oferta-de-trabajo-de-<slug>-<ID>
```

### Detail anchors

| Field | Anchor |
|-------|--------|
| `title` | `<h1 class="fwB fs24 mb5 box_detail w100_m">Title</h1>` |
| `company` + `location` | `<p class="fs16">Company - Location</p>` (split on first ` - `) |
| `tags` (salary / contract / workday) | `<span class="tag base mb10">...</span>` (repeated) |
| `description` | content of the `<div class="mb40 pb40 bb1" div-link="oferta">` section (heading "Descripción de la oferta"), with `<br>`/block-close tags → newlines; trailing UI chrome ("Aplicar Postulado", "Denunciar empleo", feedback modal) trimmed |

## Access notes

- Public pages, HTTP 200, server-rendered HTML (~300 KB per results page). No Cloudflare
  challenge or captcha on search/detail as of build time.
- Browser User-Agent required; the CLI sends a Chrome UA and retries with exponential
  backoff on 429/5xx.
- No robots-blocked paths encountered for `/trabajo-de-*` and `/ofertas-de-trabajo/*`
  during testing. Keep volume low (personal use).
