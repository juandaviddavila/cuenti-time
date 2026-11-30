# Weekly hours report (Panama and Colombia)
Branch `feat/weekly-hours-report` (stacked on `fix/branch-timezone`). Delivery: ask-on-risk. Runner: `pnpm exec tsx --test tests/*.test.ts` (node:test), `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm mcp:test`, `pnpm mcp:build`.

## Specs
- S1. User quote: "nos falta unos informes pero para eso creo que debemos poermitir marcar que dias son feridos palabra panama o festivo palabra colombia, y la marcacion desde y hasta que horas son las horas norturnas etso es parara hacer un informe que me permita visualzar en una semana cuantas horas extras a comulo un empleado cuantas horas trabajo  dee esas horas que trabajo  cuales son extras y si fuero norturnas o festivos o feriados esto es util para ele mprearaio saber si le deben horas o cuantas fueros extras y si fueros en festivos o norturna"
- S2. Design: `docs/labor-rules/informe-semanal.md` (phases in section 4, acceptance tests AT in section 5). Where `docs/labor-rules/rrhh-criterios.md` differs, rrhh-criterios.md wins.
- S3. First delivery = phases 0, 1 and 1b. Acceptance: `docs/labor-rules/rrhh-criterios.md` section 5, points 1-22.
- S4. Owner approved the HR recommendations: extras and uncovered schedule shown separately, never netted; hours only, no money; not a legal or pay record yet; unmarked lunch not deducted by default (per-company opt-in later, labelled as assumed break); platform keeps legal holidays and companies add their own; no overtime approval in v1; night shifts allowed, 16 h maximum session, 24 h shifts out; supervisors see their own staff, including other sites, read-only; lawyer per country before overtime is final.

## Tasks
- T1 (S3 points 1-7): phase 0, overnight capture and session pairing. Delegated (context backstop). Done and verified; HR accepted with observations.
- T2 (S3 points 8-22): phases 1 and 1b, weekly worked hours and mark correction. Delegated (same writer, depends on T1). Done and verified; HR accepted with observations.
- T3: phases 2-5. Not started; each accepted by HR before the next.

## Log
- L1 (2026-11-30, user, verbatim): S1 text plus "para eso y que nos quede muy bn contrata un agente de ia experto en norma panama de planilla y otro de colombia, un arbitro que encuentre los puntoss en comun los que no sean en comun tener los caminos depende del apis un analista de datos para saber mostrar el informe y otra gente de recjrosos humanos que le diga como deberia dever se y reciba el trabajo final si me fakta algo puedes agregarlo"
- L2 (user, verbatim): "luego de ellos y probar y aprobar publica"
- L3: Panama and Colombia experts, arbiter, analyst and HR finished; reports in docs/labor-rules/. Legal findings are not independently validated.
- L4 (user): "si" to the HR recommendations and to building by phases starting with the first delivery.
- L5 (2026-11-30): commits ed776c8, 09ad1d5, ee0ea22, 6e3f8a4. Independent verification fixed: cross-week hidden exit, parallel duplicate writes. HR rejected once (note-only edit made a rejected mark count), fixed and rechecked over HTTP; HR verdict ACCEPTED WITH OBSERVATIONS. Before deploy, a person must run HR checklist (a): restorable backup and schema rehearsal, kiosk/face with camera, panel note-only and accept, dashboard/MCP, list old rejected marks that stop counting, night-shift assignments, Excel vs screen, mobile. Pending owner decision: night-shift anchoring. Native review not run for either branch (consent unanswered). Later: forgotten lunch insert, ANNUL audit filter, duplicate Excel alert, kiosk showing open-entry date. Not published.
