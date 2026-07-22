# elempleo.com Colombia — URL & Parsing Reference

Documentation of the endpoints and HTML anchors the CLI relies on. Update this file
if elempleo changes its markup.

## Base

`https://www.elempleo.com`

## Search — public taxonomy feeds only

**Keyword search is NOT public.** The keyword/filter API `POST /co/api/joboffers/findbyfilter`
returns `401 Authorization has been denied` without a logged-in session, and `GET` on it
is `405`. Passing `?Search=`/`?Keyword=` to the results page is ignored (returns the
default latest listing). So the CLI uses elempleo's public **taxonomy feed** pages:

```
/co/ofertas-empleo/                                  (latest)
/co/ofertas-empleo/<city>                            e.g. /medellin, /bogota, /cali
/co/ofertas-empleo/trabajo-teletrabajo               (remote)
/co/ofertas-empleo/trabajo-sin-experiencia           (entry-level)
/co/ofertas-empleo/trabajo-sin-experiencia-modalidad-remoto
```

- **Pagination** → `?PageIndex=<n>` (1-indexed, ~20 offers/page). Confirmed to return
  distinct results per page.
- **Keyword filtering** is done **client-side** by the CLI over the offer titles
  (accent/case-insensitive, all tokens must match); it scans up to 5 feed pages to
  collect matches.

### Result card anchors

Each result is a `<div class="col-md-12 result-item ...">`. The CLI splits on
`class="col-md-12 result-item` and parses each chunk independently. The key source is
the **`data-ga4-offerdata`** attribute — an HTML-entity-encoded JSON blob:

```json
{"id":1886738486,"title":"...","company":"...","location":"...","salary":"...", ...}
```

| Field | Source |
|-------|--------|
| `id`, `title`, `company`, `location`, `salary` | `data-ga4-offerdata` JSON (decode `&quot;`→`"` to rebuild JSON, `JSON.parse`, then decode `&#NNN;` in the values) |
| `url` | `data-url="/co/ofertas-trabajo/<slug>-<ID>"` attribute, prefixed with base |
| `date` | `<span class="... js-offer-date ...">Hoy / Ayer / Hace N días</span>` (relative) |

## Detail

Addressed by the **full slug URL** emitted by search:

```
/co/ofertas-trabajo/<slug>-<ID>
```

### Detail anchors

| Field | Anchor |
|-------|--------|
| `title` | `.js-offer-title` element, else first `<h1>` |
| `company` | `class="... js-company-name ..."` (else "Empresa confidencial") |
| `location` | `class="... js-joboffer-city ..."` |
| `salary` | `class="... js-joboffer-salary ..."` (often "Salario confidencial") |
| `description` | content of `<div class="description-block e-container-keywords">` (heading "Descripción del cargo"); bounded before `offer-data-additional` / `ee-related` / `ee-keywords` / "Habilidades clave"; note `<p class="js-description">` is an EMPTY placeholder — do not use it |

## Access notes

- Public pages, HTTP 200, server-rendered HTML (~250-680 KB). The page references a
  captcha for the LOGIN form only; it does not block the public feed/detail pages.
- Browser User-Agent required; the CLI sends a Chrome UA and retries with exponential
  backoff on 429/5xx.
- Keep volume low (personal use). elempleo is an ASP.NET site (Leadearsearch S.A.S).
