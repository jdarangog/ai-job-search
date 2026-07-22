# /candidate - Seleccionar y gestionar el candidato activo

Gestiona qué persona (Carlos o un amigo) usan `/rank`, `/apply` y demás comandos. El candidato
activo se guarda en el archivo `.active_candidate` (una línea, el slug). Cada candidato vive en
`profiles/<slug>/`.

`$ARGUMENTS` puede ser:
- vacío o `list`        → listar candidatos en `profiles/` y marcar el activo
- `use <slug>`          → fijar `<slug>` como candidato activo
- `add <slug>`          → crear `profiles/<slug>/` con la estructura base y activarlo

## Pasos

### list (o sin argumentos)
1. Listar subcarpetas de `profiles/`. Leer `.active_candidate` (si no existe, asumir `carlos`).
2. Mostrar tabla: slug · nombre (primera línea con contenido de `candidate.md`, después del
   encabezado) · nº de postulaciones en su `job_search_tracker.csv` (líneas menos la cabecera, o
   0 si el archivo no existe) · marcar con ✅ el activo.
3. Si `profiles/` no existe o está vacío, decir que no hay candidatos y sugerir `/candidate add <slug>`.

### use <slug>
1. Verificar que `profiles/<slug>/candidate.md` existe. Si no, decir que use `/candidate add <slug>`
   primero y detener.
2. Escribir `<slug>` en `.active_candidate` (sin salto de línea final es aceptable). Confirmar:
   "Candidato activo: <slug>".

### add <slug>
1. Si `profiles/<slug>/` ya existe, avisar y detener (no sobrescribir).
2. Crear la estructura:
   - `profiles/<slug>/candidate.md`  → plantilla de perfil (ver más abajo)
   - `profiles/<slug>/behavioral.md` → opcional, dejar solo encabezados (mismo formato blanco que
     `.claude/skills/job-application-assistant/02-behavioral-profile.md`)
   - `profiles/<slug>/cv/` (carpeta vacía)
   - `profiles/<slug>/cover_letters/` — copiar ahí `cover_letters/cover.cls` y la carpeta
     `cover_letters/OpenFonts/` completas:
     ```bash
     cp cover_letters/cover.cls profiles/<slug>/cover_letters/
     cp -r cover_letters/OpenFonts profiles/<slug>/cover_letters/
     ```
     `cover.cls` referencia sus fuentes con una ruta relativa al directorio de compilación
     (`Path = OpenFonts/fonts/...`), así que deben quedar junto a las cartas de este candidato,
     no solo en la carpeta compartida de la raíz. Sin esta copia, `/apply` no podrá compilar la
     carta de presentación de `<slug>`.
   - `profiles/<slug>/job_search_tracker.csv` con la cabecera:
     `fecha,empresa,cargo,ubicacion,fuente,url,estado,cv,carta,notas`
   - `profiles/<slug>/seen_jobs.json` con `{"seen": {}}`
3. Fijar `<slug>` como activo (mismo efecto que `use <slug>`).
4. Pedir al usuario que rellene `profiles/<slug>/candidate.md` con los datos reales del amigo
   (a partir del CV/perfil que ya tiene). NO inventar datos: dejar en blanco o quitar cualquier
   campo que no se conozca — nunca rellenar con contenido de ejemplo.

## Plantilla de candidate.md

```markdown
# Perfil del candidato — [NOMBRE]

- **Nombre:** [NOMBRE_COMPLETO]
- **Profesión:** [TÍTULO / CARRERA, INSTITUCIÓN]
- **Contacto:** [TELÉFONO] · [EMAIL]
- **Ubicación:** [CIUDAD, DEPARTAMENTO, PAÍS]
- **Idiomas:** [IDIOMAS Y NIVEL]
- **Disponibilidad:** [TURNOS, VIAJES, REUBICACIÓN]
- **No asumir:** [cualquier dato que NO deba inventarse: certificaciones, LinkedIn, fecha de
  grado, nivel de dominio de software, etc.]

## Experiencia profesional

**[CARGO]** — [EMPRESA] — [FECHA INICIO] a [FECHA FIN].

- [LOGRO O RESPONSABILIDAD 1]
- [LOGRO O RESPONSABILIDAD 2]

<!-- Repetir el bloque anterior por cada rol -->

## Formación y proyectos académicos

- [TÍTULO/PROGRAMA — INSTITUCIÓN]
- [PROYECTO ACADÉMICO, si aplica]

## Competencias

- [COMPETENCIAS TÉCNICAS]
- [HABILIDADES BLANDAS]

## Enfoque de búsqueda

[Qué cargos priorizar, ubicaciones viables, restricciones de reubicación/viaje.]
```

Dejar en blanco (o quitar la línea) cualquier campo que no se conozca — no inventar información.
`/rank` y `/apply` tratan un vacío real como un vacío, nunca como texto a rellenar.

## Confirmación

Después de `use` o `add`, terminar con una línea de estado:

> **Candidato activo: `<slug>`** — `/rank` y `/apply` ahora operan sobre `profiles/<slug>/`.
