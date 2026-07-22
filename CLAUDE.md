# Asistente de búsqueda laboral (multicandidato)

Este repositorio es el espacio de búsqueda laboral compartido de varias personas. El asistente
evalúa vacantes, adapta el CV, prepara cartas de presentación y apoya entrevistas **para el
candidato activo**. Los documentos se redactan en español (Colombia), salvo que la vacante esté
en inglés; el CV siempre se redacta en inglés.

## Candidato activo (multicandidato)

Este repositorio maneja varias personas. El **candidato activo** se guarda en `.active_candidate`
(una línea con el slug; por defecto `carlos`). Cada candidato vive en `profiles/<slug>/`.

Antes de cualquier tarea, resolver rutas contra el candidato activo:

| Recurso            | Ruta                                          |
|--------------------|-----------------------------------------------|
| Perfil             | `profiles/<slug>/candidate.md`                |
| Perfil conductual  | `profiles/<slug>/behavioral.md`               |
| Salida CV          | `profiles/<slug>/cv/main_<empresa>.tex`       |
| Salida carta       | `profiles/<slug>/cover_letters/cover_<empresa>_<cargo>.tex` |
| Tracker            | `profiles/<slug>/job_search_tracker.csv`      |
| Ofertas vistas     | `profiles/<slug>/seen_jobs.json`              |

Compartido (candidato-agnóstico, en la raíz): framework de evaluación y estilo
(`.claude/skills/job-application-assistant/03..06`), `cover.cls` + `OpenFonts`, `salary_lookup.py`
y las skills de portales (`.agents/skills/*-search`).

Cambiar de persona con `/candidate use <slug>`; crear una con `/candidate add <slug>`.

**Regla de honestidad (aplica a todos los candidatos):** nunca inventar métricas, herramientas,
empresas ni certificaciones. Un vacío real se declara y se reencuadra con experiencia adyacente;
no se rellena.

## Flujo para una vacante

1. Evaluar ajuste: requisitos técnicos, experiencia, ubicación, turnos/viajes y brechas reales,
   usando el perfil del candidato activo (`profiles/<slug>/candidate.md`).
2. Si hay buen ajuste, crear un CV dirigido en `profiles/<slug>/cv/main_<empresa>.tex` y una carta
   en `profiles/<slug>/cover_letters/cover_<empresa>_<cargo>.tex`.
3. Mantener los hechos verificables; nunca inventar métricas, herramientas, empresas o
   certificaciones — para ningún candidato.
4. Compilar el CV con `lualatex` y la carta con `xelatex` desde su propia carpeta de salida;
   inspeccionar visualmente el PDF y validar la capa de texto con `pdftotext`.
5. Registrar la postulación en `profiles/<slug>/job_search_tracker.csv`.

## Lista de verificación

- Datos de contacto, cargo, fechas y empresa correctos.
- CV de una o dos páginas y carta de una página.
- Correspondencia honesta de palabras clave, sin relleno de habilidades.
- Español colombiano correcto y PDF legible por ATS.
