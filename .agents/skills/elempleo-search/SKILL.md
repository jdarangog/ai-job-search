---
name: elempleo-search
version: 1.0.0
description: >
  Explora ofertas de empleo en elempleo.com Colombia usando sus feeds públicos por
  ciudad (Bogotá, Medellín, Cali…) y por modalidad (remoto/teletrabajo, sin
  experiencia), con filtro de título del lado del cliente. Úsala para buscar
  trabajo remoto o en una ciudad específica en Colombia, o para ver una oferta
  concreta. Trigger phrases (ES): empleos remotos, trabajo remoto Colombia, ofertas
  en Medellín/Bogotá, vacantes teletrabajo, empleos sin experiencia, elempleo.
  Trigger phrases (EN): remote jobs Colombia, jobs in Medellin/Bogota, entry-level
  jobs Colombia, elempleo listings.
context: fork
allowed-tools: Bash(bun run skills/elempleo-search/cli/src/cli.ts *)
---

# elempleo.com Search Skill

Explora ofertas en vivo desde las páginas públicas de **elempleo.com Colombia**.
Sin autenticación y **cero dependencias de runtime** — corre solo con `bun`.

## ⚠️ Importante: búsqueda por palabra clave = login-gated

La búsqueda por palabra clave de elempleo la sirve una API autorizada
(`/co/api/joboffers/findbyfilter` → **401 sin sesión**), así que **no** es posible
buscar por keyword arbitrario en páginas públicas. Lo que **sí** es público son los
**feeds curados** de elempleo: por **ciudad** (`bogota`, `medellin`, `cali`…) y por
**modalidad** (`trabajo-teletrabajo`, `trabajo-sin-experiencia`…). Esta skill navega
esos feeds y **filtra por título del lado del cliente** con `--query`.

## ⚠️ Solo para uso personal

Usa las páginas públicas de elempleo. Mantén el volumen bajo y no lo uses con fines
comerciales ni de recolección masiva. Corre bajo tu propia responsabilidad.

## Comandos

### Buscar (navegar un feed + filtrar por título)

```bash
bun run skills/elempleo-search/cli/src/cli.ts search [feed] [--query "<filtro>"] [flags]
```

Selección de feed (elige una dimensión; precedencia: `--feed` > `--remote`/`--no-experience` > `--city`):
- `--city`, `-l <nombre>` — feed por ciudad: `"bogota"`, `"medellin"`, `"cali"`.
- `--remote` — feed de teletrabajo (`trabajo-teletrabajo`).
- `--no-experience` — feed sin experiencia (`trabajo-sin-experiencia`); combínalo con `--remote` para el feed remoto sin experiencia.
- `--feed <slug>` — slug de taxonomía crudo (override).
- (nada) — feed de últimas ofertas.

Otros flags:
- `--query`, `-q <texto>` — **filtro de TÍTULO** (insensible a mayúsculas/acentos; todas las palabras deben aparecer). Al usarlo se escanean hasta 5 páginas del feed para juntar coincidencias.
- `--page <n>` — página inicial (~20 ofertas/página). Por defecto 1.
- `--limit`, `-n <n>` — límite de resultados.
- `--format <fmt>` — `json` (por defecto) | `table` | `plain`.

`--jobage` **no** está soportado (el filtro de fecha de elempleo usa códigos inestables);
cada resultado trae una fecha **relativa** ("Hoy", "Ayer", "Hace N días") — filtra por
recencia del lado del cliente.

### Ver detalle de una oferta

```bash
bun run skills/elempleo-search/cli/src/cli.ts detail "<url>" [--format json|plain]
```

Pasa la **URL** que devuelve `search`.

## Ejemplos (perfil ingeniería mecánica/biomédica, remoto/Medellín)

```bash
# Ingenieros en modalidad remota (teletrabajo)
bun run skills/elempleo-search/cli/src/cli.ts search --remote -q "ingeniero" --format table

# Ingenieros en Medellín
bun run skills/elempleo-search/cli/src/cli.ts search --city medellin -q "ingeniero" --limit 15 --format table

# Biomédico en Bogotá
bun run skills/elempleo-search/cli/src/cli.ts search --city bogota -q "biomedico" --format plain

# Feed remoto sin experiencia (ideal para perfil junior)
bun run skills/elempleo-search/cli/src/cli.ts search --remote --no-experience --format table

# Detalle de una oferta
bun run skills/elempleo-search/cli/src/cli.ts detail "https://www.elempleo.com/co/ofertas-trabajo/...-<ID>" --format plain
```

## Formato de salida

`search --format json` devuelve:

```json
{
  "meta": { "count": 8, "page": 1, "feed": "trabajo-teletrabajo", "filter": "ingeniero" },
  "results": [
    {
      "id": "1886722039",
      "title": "Ingeniero aplicaciones y automatización",
      "company": "Cinte Colombia SAS",
      "location": "Bogotá",
      "date": "Hace 1 mes",
      "salary": "$3 a $4 millones",
      "url": "https://www.elempleo.com/co/ofertas-trabajo/..."
    }
  ]
}
```

Campos siempre presentes: `id`, `title`, `company`, `location`, `date`, `salary`, `url`
(los faltantes son `null`). Los errores van a **stderr** como `{ "error": "...", "code": "..." }`
con exit code `1`.

## Notas y particularidades del portal

- **Datos de la tarjeta:** cada oferta trae un atributo `data-ga4-offerdata` con JSON
  (id, título, empresa, ubicación, salario) — el parseo se basa en ese JSON (robusto).
- **Empresas confidenciales:** muchas ofertas muestran "Empresa confidencial" y
  "Salario confidencial".
- **Feeds mutuamente excluyentes:** ciudad y modalidad no se combinan en un solo slug
  aquí (elige una). Para "ingeniero remoto en Medellín", usa `--remote -q "ingeniero medellin"`
  o revisa por separado `--city medellin` y `--remote`.
- **detail requiere la URL completa** devuelta por `search`.
