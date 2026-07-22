---
name: computrabajo-search
version: 1.0.0
description: >
  Busca ofertas de empleo en Computrabajo Colombia (co.computrabajo.com), el
  portal de empleo general más grande del país. Úsala cuando el usuario quiera
  buscar trabajo, empleos, vacantes u ofertas en Colombia, o consultar una oferta
  específica. Trigger phrases (ES): empleos, ofertas de trabajo, buscar trabajo,
  vacantes, ofertas de empleo, trabajo en Colombia, Computrabajo. Trigger phrases
  (EN): find a job in Colombia, job search Colombia, Colombian job listings,
  vacancies in Bogota/Medellin.
context: fork
allowed-tools: Bash(bun run skills/computrabajo-search/cli/src/cli.ts *)
---

# Computrabajo Search Skill

Busca ofertas de empleo en vivo desde las páginas públicas de **Computrabajo Colombia**
(`co.computrabajo.com`). Sin autenticación, sin API key y **cero dependencias de
runtime** — corre solo con `bun`.

## ⚠️ Solo para uso personal

Usa las páginas públicas de Computrabajo. Mantén el volumen bajo (unas pocas consultas,
no un crawl masivo) y no lo uses con fines comerciales ni de recolección de datos en
lote. Corre bajo tu propia responsabilidad.

## Cuándo usar esta skill

- Buscar vacantes en Colombia por palabra clave (cargo, habilidad, rol), con filtro
  opcional de ciudad y de recencia.
- Obtener la descripción completa de una oferta específica (salario, tipo de contrato,
  jornada y funciones).

## Comandos

### Buscar ofertas

```bash
bun run skills/computrabajo-search/cli/src/cli.ts search --query "<palabras clave>" [flags]
```

Flags:
- `--query`, `-q <texto>` — **requerido.** Palabras clave (cargo, habilidad, rol).
- `--location`, `-l <texto>` — ciudad a filtrar, p. ej. `"Bogota"`, `"Medellin"`. Opcional.
- `--jobage <días>` — publicadas en los últimos N días (se ajusta a 1/3/7/15/30). Por defecto: todas.
- `--page <n>` — página 1-indexada (~20 resultados/página). Por defecto 1.
- `--limit`, `-n <n>` — límite de resultados emitidos (client-side).
- `--format <fmt>` — `json` (por defecto) | `table` | `plain`.

### Ver detalle de una oferta

```bash
bun run skills/computrabajo-search/cli/src/cli.ts detail "<url>" [--format json|plain]
```

Pasa la **URL** que devuelve `search` (el `id` hexadecimal por sí solo no reconstruye la
ruta con slug de Computrabajo).

## Ejemplos (perfil ingeniería mecánica/biomédica, Bogotá/Medellín/remoto)

```bash
# Ingeniería mecánica en Bogotá, últimas 2 semanas
bun run skills/computrabajo-search/cli/src/cli.ts search -q "ingeniero mecanico" -l "Bogota" --jobage 15 --format table

# Ingeniería biomédica / dispositivos médicos en Medellín
bun run skills/computrabajo-search/cli/src/cli.ts search -q "ingeniero biomedico" -l "Medellin" --format table

# Diseño mecánico con SolidWorks (cualquier ciudad)
bun run skills/computrabajo-search/cli/src/cli.ts search -q "diseño mecanico solidworks" --limit 15 --format json

# Dispositivos médicos, formato legible
bun run skills/computrabajo-search/cli/src/cli.ts search -q "dispositivos medicos" -l "Bogota" --limit 10 --format plain

# Roles remotos
bun run skills/computrabajo-search/cli/src/cli.ts search -q "ingeniero remoto" --jobage 7 --format table

# Detalle de una oferta
bun run skills/computrabajo-search/cli/src/cli.ts detail "https://co.computrabajo.com/ofertas-de-trabajo/oferta-de-trabajo-de-...-<ID>" --format plain
```

## Formato de salida

`search --format json` devuelve:

```json
{
  "meta": { "count": 6, "page": 1 },
  "results": [
    {
      "id": "01C68CA06CB7...",
      "title": "Ingeniero Mecánico",
      "company": "Saitemp S.A",
      "location": "Bogotá, D.C., Bogotá, D.C.",
      "date": "Ayer",
      "salary": "$ 3.200.000,00 (Mensual)",
      "url": "https://co.computrabajo.com/ofertas-de-trabajo/..."
    }
  ]
}
```

Campos siempre presentes: `id`, `title`, `company`, `location`, `date`, `salary`, `url`
(los faltantes son `null`, nunca se omiten). Los errores van a **stderr** como
`{ "error": "...", "code": "..." }` con exit code `1`.

## Notas y particularidades del portal

- **Ubicación por URL:** el filtro de ciudad se aplica como segmento de ruta
  (`/trabajo-de-<cargo>-en-<ciudad>`), no como parámetro. Usa nombres de ciudad simples
  (`Bogota`, `Medellin`, `Cali`) — los acentos se normalizan automáticamente.
- **Recencia:** Computrabajo solo acepta buckets fijos de `?pubdate` (1, 3, 7, 15, 30 días);
  `--jobage` se ajusta al más cercano. La fecha del listado es **relativa** ("Hace 2 horas",
  "Ayer", "Hace 5 días"), no una fecha ISO.
- **Empresas confidenciales:** muchas ofertas ocultan el nombre real y muestran un
  descriptor ("Importante empresa del sector"); se devuelve ese texto como `company`.
- **Salario:** se incluye cuando la oferta lo publica (muchas no lo hacen → `null`).
- **detail requiere la URL completa** devuelta por `search`.
