# RecruiterQ-AI

**The AI Teleprompter for Recruiters.**

RecruiterQ-AI turns a job description and candidate highlights into a
teleprompter-ready interview script — opening, must-ask questions, probing
follow-ups, red-flag checks, and a closing script — with live notes, a
scorecard, and one-click Markdown export. It is a real, usable MVP, not a
landing page, and it runs entirely in the browser.

> **Honest MVP note:** in this version, question generation is **local and
> rule-based** — deterministic templates plus keyword matching over the job
> description and candidate highlights. There is **no backend, no API key,
> and no network call**; nothing you type leaves your device. The generator
> is isolated in `generator.js` so a real AI backend can replace it later
> without touching the UI.

## Features

- **Interview setup** — candidate name, role, company, interview type
  (screening, technical, behavioural, healthcare, sales), job description,
  and candidate highlights / resume notes. A one-click **sample data** button
  loads a complete example interview.
- **Tailored generation** — skills found in both the job description and the
  highlights get depth-check questions; skills in the job description but
  missing from the highlights become honest gap checks; candidate strengths
  get exploration questions. Each question carries a "listen for" note.
  Skill chips show matched / gap / strength detections at a glance.
- **Healthcare question packs** — RN, LPN/LVN, CNA, and Allied packs covering
  licence, certifications, shifts, and unit or discipline experience. The pack
  and unit are detected from the role title (then the job description), or
  picked by hand. If the text is ambiguous, the general questions are used.
- **Teleprompter mode** — large, readable script with:
  - play/pause auto-scroll with speed control,
  - font-size control,
  - section jump (dropdown or arrow keys),
  - elapsed timer with reset,
  - mirror toggle for glass teleprompter rigs,
  - keyboard shortcuts: `Space` play/pause, `↑`/`↓` scroll,
    `←`/`→` jump section, `Esc` exit.
- **Live notes & scorecard** — notes, 1–5 ratings (communication, role fit,
  problem-solving, motivation), strengths, concerns, and a decision.
  Everything persists in `localStorage` on the device.
- **Markdown export** — copy or download a complete interview summary
  (scorecard, notes, decision, and the full script) ready to paste into an
  ATS, email, or doc.
- **Accessible & responsive** — semantic landmarks, labelled controls,
  keyboard-operable teleprompter, visible focus states, reduced-motion
  support, and a layout that collapses cleanly on mobile.
- **Zero dependencies, no build step** — vanilla HTML/CSS/JS. Works by
  opening `index.html` directly or via any static host.

## How to run

Option A — just open the file:

```text
Open index.html in any modern browser.
```

Option B — local static server (recommended for consistent `localStorage`):

```bash
npm run serve
# then visit http://localhost:8080
```

(`npm run serve` uses Python's built-in HTTP server; any static server works,
e.g. `npx serve .` — though nothing needs installing.)

## Tests

The question-generation logic in `generator.js` is pure and unit-tested with
Node's built-in test runner (Node 18+):

```bash
npm test
# equivalent to: node --test tests/*.test.js
```

## Deploy

This is a static site — deploy the folder as-is:

- **GitHub Pages:** push to the repository, then Settings → Pages → deploy
  from the branch root. `index.html` is served automatically.
- **Cloudflare Pages:** connect the repository with no build command and the
  output directory set to the project root (`/` or `.`).
- Any other static host (Netlify, Vercel static, S3, nginx) works the same
  way: serve the files, no build step.

## Project structure

```text
index.html              App shell: setup form, script preview, notes/scorecard,
                        teleprompter overlay
styles.css              All styling (responsive, accessible, teleprompter)
app.js                  UI wiring, teleprompter engine, localStorage, export
healthcare-packs.js     RN / LPN / CNA / Allied question packs and role detection
generator.js            Pure rule-based generation logic (browser + Node)
tests/                  Node tests for the generator and healthcare packs
package.json            test / serve scripts (no dependencies)
```

## Roadmap

- **Real AI backend** — swap the rule-based generator for an LLM-backed
  service (with proper key handling server-side) for deeper, context-aware
  questions and follow-ups generated from live answers.
- **Speech-to-text** — transcribe the interview in real time, auto-fill
  notes, and flag unanswered must-ask questions.
- **ATS integrations** — push summaries and scorecards to Greenhouse, Lever,
  Workable, and similar systems; pull candidate/job data in.
- **Team features** — shared scorecards, interview kits per role, and
  calibration views across interviewers.
- **Candidate experience** — pre-interview briefs and post-interview
  feedback drafts generated from the same script and notes.

## Privacy

In this MVP all data stays in the browser (`localStorage`). Clearing site
data — or the in-app "Clear saved data" button — removes it. When a backend
is added, this section should be revisited before any candidate data is sent
anywhere.
