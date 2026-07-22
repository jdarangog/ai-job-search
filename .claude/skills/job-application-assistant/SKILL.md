---
name: job-application-assistant
description: >
  Assists with job applications: evaluating job postings, tailoring CVs, writing cover letters,
  and preparing for interviews. Triggers on keywords like: job posting, job application, CV,
  cover letter, resume, interview prep, job fit, career, application, apply, ansøgning, stilling
allowed-tools: Read, Glob, Grep, WebFetch, WebSearch, Edit, Write, AskUserQuestion
framework_version: 1.0.0
---

# Job Application Assistant

---

## Workflow

Before anything else, read `.active_candidate` (default `carlos` if missing) to get the active
candidate slug, and resolve `PROFILE` = `profiles/<slug>/candidate.md`,
`BEHAVIORAL` = `profiles/<slug>/behavioral.md`, `CV_DIR` = `profiles/<slug>/cv/`,
`COVER_DIR` = `profiles/<slug>/cover_letters/` (same resolution `/rank` and `/apply` use — see
`CLAUDE.md`). This applies whether the user invokes `/apply` directly or just mentions a job
posting in conversation.

When the user provides a job posting (URL or text), follow this workflow:

### Step 1: Research & Evaluate Fit
- Fetch the job posting content (use WebFetch for URLs)
- Analyze the posting for required competencies, keywords, and priorities
- Research the company (website, LinkedIn, mission, recent news)
- Open with a short "De qué trata la vacante" paragraph (what the company does, what the role's
  day-to-day looks like, modality/contract/salary if stated) built only from the fetched posting text
- Score the posting against `PROFILE` using the framework in `04-job-evaluation.md`
- Present the evaluation table and verdict
- Suggest whether the candidate should call the employer before applying (see `04-job-evaluation.md` for guidance)
- Ask the user if they want to proceed with an application

### Step 2: Tailor CV
- Read the most relevant existing CV variant from `CV_DIR` as a starting point
- Follow the guidelines in `05-cv-templates.md`
- Create `CV_DIR/main_<company>.tex` with tailored content
- Adjust: profile statement, skills section, experience bullet emphasis, section order

### Step 3: Write Cover Letter
- Follow the writing style rules in `03-writing-style.md` (critical: no em-dashes, no cliches)
- Follow the template structure in `06-cover-letter-templates.md`
- If `COVER_DIR/cover.cls` is missing, copy it and `OpenFonts/` in from the shared root
  `cover_letters/` before drafting - `cover.cls` hardcodes font paths relative to the compile
  directory, so it must be co-located with this candidate's letters
- Create `COVER_DIR/cover_<company>_<role>.tex`
- Ensure the letter connects specific experience to the role requirements

### Step 4: Interview Preparation
- Follow the framework in `07-interview-prep.md`
- Prepare STAR-format answers for likely questions
- Identify role-specific talking points
- Draft questions the candidate should ask the interviewer

---

## Reference Files

| File | Purpose |
|------|---------|
| `PROFILE` (`profiles/<slug>/candidate.md`) | Education, experience, skills, publications, awards for the active candidate |
| `BEHAVIORAL` (`profiles/<slug>/behavioral.md`) | Behavioral assessment, strengths, ideal environments for the active candidate |
| `03-writing-style.md` | Tone, structure, do's and don'ts (shared) |
| `04-job-evaluation.md` | Scoring framework for job fit (shared) |
| `05-cv-templates.md` | LaTeX CV structure and tailoring rules (shared) |
| `06-cover-letter-templates.md` | LaTeX cover letter structure and tailoring rules (shared) |
| `07-interview-prep.md` | STAR examples, tough questions, roleplay guidelines (shared) |

`01-candidate-profile.md` and `02-behavioral-profile.md` in this folder are legacy/blank — real
candidate data lives in `profiles/<slug>/` since the multicandidate migration. `/setup`, `/reset`,
and `/expand` still read and write the legacy files; see `/candidate` for the current per-candidate
profile workflow.

---

## Quick Commands

The user may also ask for individual steps without the full workflow:
- "Evaluate this job posting" - Step 1 only
- "Write a CV for [company]" - Step 2 only
- "Write a cover letter for [role] at [company]" - Step 3 only
- "Help me prepare for an interview at [company]" - Step 4 only
- "What jobs should I look for?" - Career strategy discussion using profile + evaluation framework
