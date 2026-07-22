#!/usr/bin/env bun
// ============================================================================
// Scrape automático recurrente — MULTICANDIDATO.
//
// Corre las búsquedas del candidato indicado, deduplica contra su seen_jobs.json
// y su tracker, y escribe SOLO las vacantes nuevas relevantes en su reporte .md.
//
// Uso:
//   bun run job_scraper/auto_scrape.ts <slug>   # candidato explícito (recomendado)
//   bun run job_scraper/auto_scrape.ts          # cae a .active_candidate
//
// La tarea programada de Windows DEBE pasar el slug explícito: `.active_candidate`
// cambia mientras trabajas en interactivo (`/candidate use ...`), y una tarea de
// fondo que dependa de él acabaría scrapeando para la persona equivocada en
// silencio. Con el slug fijo, la tarea siempre es de quien dice ser.
//
// Toda la estrategia (queries, relevancia, scoring, umbrales) vive en
// profiles/<slug>/scrape-config.json — este archivo es candidato-agnóstico.
// ============================================================================

const REPO = "C:/Users/josed/ai-job-search"
const CLI: Record<string, string> = {
  computrabajo: `${REPO}/.agents/skills/computrabajo-search/cli/src/cli.ts`,
  elempleo: `${REPO}/.agents/skills/elempleo-search/cli/src/cli.ts`,
  linkedin: `${REPO}/.agents/skills/linkedin-search/cli/src/cli.ts`,
}

// ---- Resolución del candidato: argumento > .active_candidate > carlos ----
const argSlug = process.argv[2]?.trim()
let slug = argSlug
if (!slug) {
  try {
    slug = (await Bun.file(`${REPO}/.active_candidate`).text()).trim()
  } catch {}
  slug = slug || "carlos"
}

const DIR = `${REPO}/profiles/${slug}`
const SEEN = `${DIR}/seen_jobs.json`
const TRACKER = `${DIR}/job_search_tracker.csv`
const REPORT = `${DIR}/nuevas-vacantes.md`
const CONFIG = `${DIR}/scrape-config.json`
const LOG = `${REPO}/job_scraper/auto_scrape.log`

// ---- Config del candidato. Sin config no se inventa una: se aborta ruidoso.
type Search = { portal: string; cat?: string; args: string[] }
type Config = {
  candidate_name: string
  searches: Search[]
  relevant: string
  drop: string
  score: {
    remote: number
    title: [string, number][]
    location: [string, number][]
    level: [string, number][]
  }
  fit_thresholds: { high: number; medium: number }
}

let cfg: Config
try {
  cfg = JSON.parse(await Bun.file(CONFIG).text())
} catch (e) {
  console.error(`ERROR: no se pudo leer la config de scrape de "${slug}" en ${CONFIG}`)
  console.error(`Cada candidato necesita su propia estrategia de búsqueda; scrapear con las`)
  console.error(`queries de otra persona produce resultados basura archivados como propios.`)
  console.error(`Crea ${CONFIG} (copia el de otro candidato y adáptalo) y vuelve a correr.`)
  console.error(`Detalle: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
}

const NAME = cfg.candidate_name || slug
console.log(`Candidato: ${NAME} (${slug})${argSlug ? " [slug explícito]" : " [desde .active_candidate]"}`)

const norm = (s: string) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim()

const reRelevant = new RegExp(cfg.relevant, "i")
const reDrop = new RegExp(cfg.drop, "i")
const scoreTitle = cfg.score.title.map(([re, n]) => [new RegExp(re, "i"), n] as const)
const scoreLoc = cfg.score.location.map(([re, n]) => [new RegExp(re, "i"), n] as const)
const scoreLevel = cfg.score.level.map(([re, n]) => [new RegExp(re, "i"), n] as const)

function score(r: any): number {
  const t = norm(r.title || "")
  const loc = norm(r.location || "")
  const rem = /remoto|teletrabajo|remote|hibrido|virtual/.test(t) || /remoto|teletrabajo|remote/.test(loc)
  let s = 0
  for (const [re, n] of scoreTitle) if (re.test(t)) s += n
  if (rem) s += cfg.score.remote
  else for (const [re, n] of scoreLoc) if (re.test(loc)) { s += n; break }
  for (const [re, n] of scoreLevel) if (re.test(t)) s += n
  return s
}

const fitOf = (s: number) =>
  s >= cfg.fit_thresholds.high ? "high" : s >= cfg.fit_thresholds.medium ? "medium" : "low"

async function runSearch(portal: string, args: string[]): Promise<any[]> {
  const cli = CLI[portal]
  if (!cli) {
    console.error(`  ! portal desconocido: ${portal}`)
    return []
  }
  try {
    const proc = Bun.spawn(["bun", "run", cli, ...args], { stdout: "pipe", stderr: "pipe", cwd: REPO })
    // stdout y stderr se leen EN PARALELO, nunca uno tras otro: si el CLI hijo
    // escribe suficiente a stderr como para llenar el buffer del pipe mientras
    // el padre todavía está drenando stdout en exclusiva, el hijo se bloquea
    // escribiendo y el padre se queda esperando un stdout que nunca termina de
    // llegar — un cuelgue silencioso en una tarea programada desatendida.
    const [out, err] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ])
    await proc.exited
    if (proc.exitCode !== 0) {
      console.error(`  ! ${portal} exit ${proc.exitCode}: ${err.slice(0, 140)}`)
      return []
    }
    const data = JSON.parse(out)
    return data.results || []
  } catch (e) {
    // Un portal caído no aborta la corrida: se registra y se sigue con los demás.
    console.error(`  ! ${portal} falló: ${e instanceof Error ? e.message : e}`)
    return []
  }
}

// ---- Cargar seen ----
let seenData: any = { seen: {} }
try {
  seenData = JSON.parse(await Bun.file(SEEN).text())
} catch {}
if (!seenData.seen) seenData.seen = {}
const seenKeys = new Set<string>()
for (const [k, v] of Object.entries<any>(seenData.seen)) {
  seenKeys.add(k)
  seenKeys.add((v.url || "").split("#")[0])
  seenKeys.add(norm(v.company || "") + "|" + norm(v.title || ""))
}

// Parser CSV mínimo (RFC4180): respeta campos entre comillas que contienen
// comas literales (frecuente en razones sociales, p. ej. "ABC, S.A.S."), a
// diferencia de un simple line.split(","). Comillas escapadas como "" dentro
// de un campo entrecomillado se resuelven a una sola ".
function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ""
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (inQuotes) {
      if (c === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++ } else { inQuotes = false }
      } else {
        cur += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ",") {
      out.push(cur)
      cur = ""
    } else {
      cur += c
    }
  }
  out.push(cur)
  return out
}

// ---- Cargar tracker (empresa+cargo ya postulados quedan fuera de scope) ----
const trackerKeys = new Set<string>()
try {
  const csv = await Bun.file(TRACKER).text()
  for (const line of csv.split("\n").slice(1)) {
    if (!line.trim()) continue
    const c = splitCsvLine(line)
    if (c.length >= 3) trackerKeys.add(norm(c[1]) + "|" + norm(c[2]))
  }
} catch {}

console.log(`seen: ${Object.keys(seenData.seen).length} · tracker: ${trackerKeys.size} · búsquedas: ${cfg.searches.length}\n`)

// ---- Ejecutar búsquedas ----
const all: any[] = []
for (const s of cfg.searches) {
  const res = await runSearch(s.portal, s.args)
  console.log(`  ${s.portal.padEnd(12)} ${(s.cat ?? "").padEnd(13)} -> ${res.length}`)
  for (const r of res) all.push({ ...r, source: s.portal, category: s.cat })
}

// ---- Dedup + filtrar nuevas ----
// Nota: url puede venir vacía (algún CLI/portal a veces no la reporta). Una
// cadena vacía NUNCA se trata como clave de dedup — de lo contrario, el primer
// resultado sin url "reserva" la cadena vacía en los sets y cada resultado SIN
// url que llegue después (aunque sea una vacante totalmente distinta) se
// descartaría como si fuera un duplicado del primero. k2 (empresa+cargo)
// sigue siendo la clave real de dedup en ese caso.
const local = new Set<string>()
const nuevas: any[] = []
for (const r of all) {
  const url = (r.url || "").split("#")[0]
  const k2 = norm(r.company || "") + "|" + norm(r.title || "")
  if ((url && seenKeys.has(url)) || seenKeys.has(k2)) continue
  if (trackerKeys.has(k2)) continue
  if ((url && local.has(url)) || local.has(k2)) continue
  const t = norm(r.title || "")
  if (!reRelevant.test(t) || reDrop.test(t)) continue
  if (url) local.add(url)
  local.add(k2)
  nuevas.push({ ...r, url, score: score(r) })
}
nuevas.sort((a, b) => b.score - a.score)

const now = new Date()
const fecha = now.toISOString().slice(0, 10)

// ---- Guardar en seen (schema aditivo: no rompe el dedup ni los campos de /rank) ----
for (const j of nuevas) {
  seenData.seen[j.url || (j.company + "|" + j.title)] = {
    title: j.title,
    company: j.company,
    location: j.location,
    url: j.url,
    source: j.source,
    date: j.date,
    salary: j.salary ?? null,
    first_seen: fecha,
    fit: fitOf(j.score),
    status: "new",
  }
}
await Bun.write(SEEN, JSON.stringify(seenData, null, 2))

// ---- Reporte .md (prepend de la sección del día) ----
const header = `# Vacantes nuevas — ${NAME}\n\n`
let sec = `## ${fecha} — ${nuevas.length} vacante(s) nueva(s)\n\n`
if (nuevas.length === 0) {
  sec += `_Sin vacantes nuevas relevantes en esta corrida._\n\n`
} else {
  sec += `| Fit | Cargo | Empresa | Ubicación | Salario | Fuente | Link |\n|---|---|---|---|---|---|---|\n`
  const label: Record<string, string> = { high: "🟢 alta", medium: "🟡 media", low: "⚪ baja" }
  const cell = (s: any) => String(s ?? "—").replace(/\|/g, "/").trim() || "—"
  for (const j of nuevas.slice(0, 60)) {
    sec += `| ${label[fitOf(j.score)]} | ${cell(j.title)} | ${cell(j.company)} | ${cell(j.location)} | ${cell(j.salary)} | ${cell(j.source)} | [Ver](${j.url}) |\n`
  }
  sec += `\n`
}
let prev = ""
try {
  prev = await Bun.file(REPORT).text()
} catch {}
// Se despoja cualquier encabezado H1 inicial (línea + salto en blanco) en vez
// de exigir que coincida byte a byte con el `header` de ESTA corrida: si
// `candidate_name` cambia en scrape-config.json, un match exacto fallaría y
// el reporte viejo completo —encabezado antiguo incluido— quedaría anidado
// como cuerpo bajo el encabezado nuevo, dejando una línea "# ..." huérfana
// enterrada a mitad del documento.
const body = prev.replace(/^# [^\n]*\r?\n\r?\n?/, "")
await Bun.write(REPORT, header + sec + body)

// ---- Log ----
const resumen = `[${now.toISOString()}] [${slug}] ${nuevas.length} vacantes nuevas. Total en seen: ${Object.keys(seenData.seen).length}.`
console.log(`\n${resumen}\nReporte: ${REPORT}`)
try {
  let lg = ""
  try {
    lg = await Bun.file(LOG).text()
  } catch {}
  await Bun.write(LOG, lg + resumen + "\n")
} catch {}
