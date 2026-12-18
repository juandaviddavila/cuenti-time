# Lunch break per shift

Objective: know who comes back late from lunch, without changing anything for shifts that do not configure it.
Branch: `feat/lunch-break`, stacked on the weekly report, face and PIN branches (merged in its first commit). Delivery: `ask-on-risk`.
Test runner: `node_modules/.bin/tsx --test tests/*.test.ts`; type check `tsc --noEmit`.

## Specs

- S1: "obviamente el que no tenga configurado el marzo normal y el que lo configure nuevo ya funcionaría": a shift without lunch works exactly as before.
- S2: "puede poner, el cliente puede poner como dos posibles horas de almuerzo, de 12 a 1 o de 1 a 2, o sea, como opciones": one or two lunch times per shift; each person uses either.
- S3 flexible: "no es que si la gente salió a almorzar a las 12 y media, pasa algo [...] Lo que sí tiene que cumplir es que yo cumplí mi hora de almuerzo": only the duration counts.
- S4 strict: "soy estricto, y dicen que regresen a la 1 o regresen a la 2": the return time is the end of the chosen option, no matter when the person left. "sí yo puedo tener castigo si sale antes".
- S5: "El umbral [...] no lo voy a castigar tampoco por 5 minutos": separate tolerance for returning late and for leaving early.
- S6: nobody has to mark lunch ("no marcan [...] porque simplemente no salen al marzo"), unless the shift makes it mandatory (proposed and accepted).
- S7 (accepted table, tolerance 10): out 12:00 back 13:05 fine in both; 12:30-13:30 flexible fine, strict 30 min late; 12:30-14:00 flexible 30 min over, strict 60 min late; 12:55-14:00 fine in both (strict: second option); 11:30-12:30 flexible fine, strict left early; not marked is fine; out and never back is "No regresó del almuerzo".
- S8 (accepted): the tablet says "Salida a almuerzo" and "Regreso de almuerzo" by itself; consequences are report entries, never money.

Assumptions:
- The chosen option is the last one already started when leaving, counting the early tolerance.
- Lunch applies only on days whose schedule contains the whole option (a Saturday until 12:00 has none).
- Minutes are counted in full once the tolerance is exceeded, as in the accepted table.
- When in doubt, an exit is not lunch: it has to overlap the lunch time for at least half of its length, or last about as long as a lunch within one hour of it. Going home for good is a missing return only at lunch time.
- A day whose marks look inverted (somebody forgot one) is shown as "por revisar" instead of hours of delay.

## Tasks

- T1 (S1-S7): shift fields, rules, day evaluation, tests. Route: inline. Status: done, `a55b478`.
- T2 (S2-S6): lunch section in the shift form and its endpoints. Route: inline. Status: done, `c975def`.
- T3 (S8): tablet messages, lunch report, daily report, exports and dashboard. Route: inline. Status: done, `8d3e527`.
- T4: end to end on a separate test database and independent verification (item 1: schema change; item 3: shared day evaluation). Status: done. Verifier found no blockers; its four important findings are fixed in `60b6530`.

## Log

- L1 (2026-12-18), request (dictated): "Entonces, vamos a necesitar hacer algo donde uno pueda poner la hora de entrada y de salida, o sea, el horario, pero también cuál es la hora [de almuerzo] [...] mi cliente quiere saber que están llegando tarde". The proposal with the S7 table was answered "si procedas".
- Evidence (2026-12-18): 17 lunch tests cover the whole S7 table, limits, night shift, live day and reports; unit total 130/130. The SQL patch, applied twice, matches the schema. End to end on a separate database: 19 API checks plus form, tablet message, report and dashboard in Chrome at tablet, phone and kiosk sizes.
- Known limit: marks alternate, so a forgotten one turns the next into its opposite. The tablet message helps the person notice; the report shows "Marcas de almuerzo por revisar" and the weekly report corrects it.
- Independent verification: no blockers. Results without lunch are byte-identical to the previous version in 400 randomized scenarios (4 zones, daylight saving, night shifts, novelties), repeated after the fixes. Fixed in `60b6530`: short exits near lunch, going home for good and a forgotten return no longer accuse anybody; partial shift updates are validated. Accepted: while somebody is out near lunch time the tablet says "Salida a almuerzo" even if they went elsewhere; a lunch inside the repeated hour of a daylight saving change is measured by the clock (no such change in Colombia or Panama).
- After the fixes: unit 132/132, end to end 25/25.
- Pending: a real tablet and publishing. Deploy order: weekly report schema, then `002-pin-confirmation.sql`, then `003-shift-lunch.sql`, then the code. Nothing pushed or deployed.
