# PIN as confirmation of a doubtful face

Objective: when the face is similar but not certain, ask for a PIN instead of leaving the person unable to mark.
Branch: `feat/pin-confirmation`, stacked on `fix/face-recognition`. Delivery: `ask-on-risk`.
Test runner: `node_modules/.bin/tsx --test tests/*.test.ts`; type check `tsc --noEmit`.

## Specs

- S1: "cuando complementas con algún de donde no se tenga una buena pero es muy parecido": a doubtful face (similar, not certain) can be confirmed with a PIN. A certain face marks alone, with no PIN.
- S2: "es una mujer y no está aquí en un hombre": a face that is clearly someone else never marks, even with the right PIN.
- S3 (proposed and accepted): the PIN has 4 digits.
- S4 (proposed and accepted): every mark confirmed with a PIN keeps the photo taken at that moment, is flagged, and an administrator can review it. Identical twins sharing a PIN can only be caught this way.
- S5: the published face-recognition package stays untouched; this ships separately because it adds tables.

Assumptions:
- The PIN is unique inside a company, so it points to exactly one employee.
- The doubt zone ends at cosine distance 0.70. Measured on 310 people with three enrolled photos: the owner passes 99.67%, another person 0.017%.
- The answer to a failed attempt never tells whether the PIN exists.
- The PIN is stored as a keyed hash in its own table, so no employee query can return it.

## Tasks

- T1 (S1-S4): tables, rules, server verification, endpoints and tests. Route: inline. Status: done, `bc55dbe`.
- T2 (S1, S2): PIN pad on the marking screen and the kiosk. Route: inline. Status: done, `90cd3eb`.
- T3 (S3, S4): manage the PIN in employees, review photos in attendance. Route: inline. Status: done, `186189d`.
- T4 (S1-S5): end-to-end check on a separate test database and independent verification (items 1 and 2: new tables and credentials). Status: done. Verifier found no blockers; its two security findings are fixed in `3c298d0`.

## Log

- L1 (2026-12-18), request: "Me gusta la idea del PIN, pero no sé si la podemos conectar. [...] cuando complementas con algún de donde no se tenga una buena pero es muy parecido". Proposal answered with "si proceder".
- Deploy order: create the tables (`prisma/patches/002-pin-confirmation.sql`) before the code. Never run `db push` from this branch against a database that already has the weekly report columns: it would drop them.
- Evidence (2026-12-18): the SQL patch, applied twice on a separate database, matches the Prisma schema exactly. 49/49 API checks with real faces (identical twins, a man's PIN with a woman's face, another company's PIN, lockout, roles, no PIN or photo in any list, marking without the PIN table). Pad driven in Chrome with a fake camera on the marking screen (tablet, phone) and the kiosk: wrong PIN does not mark, right PIN marks in about 0.3 s. Unit tests 21/21, types and lint clean, simulated queue 30/32 with 0 confusions.
- Known limit: an identical twin who knows the other's PIN can mark for them; only the photo review shows it.
- Independent verification: no blockers. Fixed in `3c298d0`: guessing with many faces (now 30 failures per account every 10 minutes, besides 5 per face), an owner clearly behind another employee, a late answer reaching the next person, held keys. Accepted: somebody who looks like an employee can lock that employee's PIN for 10 minutes (the face still marks); counters live in memory (single process). After the fix: API 52/52, the three screens, unit 22/22.
- Pending: a real tablet, and publishing (create the tables first). Nothing pushed or deployed.
