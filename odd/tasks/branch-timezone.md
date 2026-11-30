# Per-branch timezone
Branch `fix/branch-timezone` (base `1f20a38`). Delivery: ask-on-risk. Runner: no root test script; use `node:test` through `pnpm exec tsx --test`, plus `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm mcp:test`.

## Specs
- S1. User quote: "por ejemplo un emepleo entro a las 8.15 y tu en el front se muetsra 13.15". A mark at `13:15Z` for a `America/Bogota` branch shows `08:15` in reports (web table, Excel, PDF, dashboard quick report, HR APIs, MCP HR tools), with the server process in UTC.
- S2. User quote: "el werver esta en utc y esta bn que sea asi". Server and stored timestamps stay UTC. No rewrite of existing rows. Results must not depend on the server process timezone.
- S3. User quote: "tu ajustes o permitas configurara en la sucursal el gtm a usar". New additive field `Branch.timezone` (IANA name, default `America/Bogota`), validated in the create and update APIs, editable in the branch form, listed in `v1/branches` and `public/openapi.yml`.
- S4. User quote: "para que los infoirmes se veean bn". Report computations use the branch zone: shift "HH:mm" wall-clock times, late and early-leave minutes, weekday, day grouping, date-range filters, "today" and default ranges. (Assumption: wrong computed values are part of the reports being correct.)
- S5. (Assumption) The same zone applies to the other attendance views and rules: dashboard, attendance page (display, date filter, edit `datetime-local`), kiosk time and "today" attendance window, duplicate-mark and check-out-needs-check-in day rule (internal and v1 APIs), MCP raw records and present-now.
- S6. (Assumption) Calendar-date fields (incident dates, shift assignment dates, hire date) keep showing and matching the same calendar day as today for GMT-5 data. Company-wide "today" with several branches resolves per branch.
- Out of scope: billing, audit log, super-admin, marketing, `seed.ts`; `get_incidents` missing end-of-day bug (separate); public v1 timestamps already in ISO UTC stay unchanged.

## Tasks
- T1 (S1, S2, S4): timezone helper with tests, HR engine and report APIs. Delegated (context backstop). Done; commit: see git log for "fix(time)".
- T2 (S3): schema field, branch APIs, form, OpenAPI. Delegated (same writer, depends on T1). Done; commit: see git log for "fix(time)".
- T3 (S5, S6): dashboard, attendance, kiosk, duplicate rules, MCP. Delegated (same writer, depends on T1). Done; commit: see git log for "fix(time)".

## Log
- L1 (2026-11-30, user, verbatim): "tengo un detalle en los informes que tenemos por ejemplo un emepleo entro a las 8.15 y tu en el front se muetsra 13.15 creo que es por la zona horaria porque en utc seria las 13.15 pero en gtm -5 seria las 8.15 pedes ajustar para que los infoirmes se veean bn els werver esta en utc y esta bn que sea asi es que tu ajustes o permitas configurara en la sucursal el gtm a usar"
- L2: Root cause confirmed at `src/lib/hr/day-evaluation.ts:104-106` (server-side `format(date,"HH:mm")`). `src/lib/hr/shift-schedule.ts:69-77` also applies shift times with `setHours` in the process zone. No timezone field on Branch or Company; no timezone library. Writer delegated because the session passed the context backstop. No commit/push/deploy to production requested for this change.
- L3 (2026-11-30): writer finished T1-T3; parent fixed scripts/smoke-hr-reports.ts. Independent verifier found one blocker (shift filter included unassigned employees); fixed with RED/GREEN test, recheck matched baseline. tsc 0, 18/18 tests (UTC and Asia/Tokyo), mcp:test 29/29, mcp:build 0. Open advisories: noon-UTC calendar values move a day; reversed range on reports/detailed now returns 400; get_incidents end-of-day bug out of scope. Screens and HTTP routes not exercised.
