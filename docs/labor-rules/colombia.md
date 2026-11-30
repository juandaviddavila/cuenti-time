# Colombia: reglas de jornada, horas extras, recargos y festivos

**Corte de la investigación:** 30 de noviembre de 2026.
**Alcance:** trabajadores particulares regidos por el Código Sustantivo del Trabajo (CST). No cubre empleados públicos.
**Uso previsto:** informe semanal por empleado (horas trabajadas, clasificación y horas pendientes de reconocer).

> Este documento no es un concepto jurídico. Los puntos de la sección 16 deben ser confirmados por un abogado laboral o un contador antes de liquidar dinero.

## 0. Cómo leer este informe

| Marca | Significado |
|---|---|
| **VERIFICADO** | Se leyó el texto en la URL citada. |
| **NO VERIFICADO** | Inferencia, convención de nómina, fuente secundaria, ausencia de norma o texto oficial no leído. |

La compilación de la Secretaría del Senado consultada indica "Última actualización: 15 de noviembre de 2026 (Diario Oficial No. 53.685)". Los cambios posteriores a esa fecha no están cubiertos por ella.

### Fuentes leídas

| Clave | Fuente |
|---|---|
| CST-132 | [CST, art. 132 (Secretaría del Senado)][cst4] |
| CST-J | [CST, arts. 158 a 176 (Secretaría del Senado)][cst5] |
| CST-D | [CST, arts. 177 a 185 (Secretaría del Senado)][cst6] |
| CST-238 | [CST, art. 238 (Secretaría del Senado)][cst8] |
| L2101 | [Ley 2101 de 2021][l2101] |
| L2466 | [Ley 2466 de 2025][l2466] y [sus notas de jurisprudencia][l2466n] |
| L2578 | [Ley 2578 de 2026][l2578] |
| L1920 | [Ley 1920 de 2018][l1920] |
| DUR | [Decreto 1072 de 2015 (SISJUR Bogotá)][dur] |
| R2708 | [Resolución 2708 de 2026 de MinTrabajo (SISJUR Bogotá)][r2708] |
| MT-8652 | [Concepto MinTrabajo, radicado 02EE2023410600000008652 (copia alojada por un tercero)][mt8652] |
| CST-ANT | [Copia desactualizada del CST (Cancillería), usada solo para el texto anterior a 2025][canc] |

Los enlaces secundarios (reseña de INCP y nota de prensa sobre el festivo) solo se conocieron por resultados de búsqueda; sus páginas no se abrieron y no sustentan ninguna regla marcada como VERIFICADA.

No fue posible leer el Gestor Normativo de Función Pública (error de certificado TLS) ni la Circular 101 en Cancillería (HTTP 403). No se consultó SUIN-Juriscol.

---

## 1. Resumen operativo vigente al 30 de noviembre de 2026

| Parámetro | Valor |
|---|---|
| Jornada máxima semanal | 42 horas |
| Jornada máxima diaria ordinaria | 8 horas; hasta 9 en jornada flexible pactada |
| Horario diurno / nocturno | 06:00–19:00 / 19:00–06:00 |
| Tope de horas extras | 2 diarias y 12 semanales (con excepciones sectoriales) |
| Recargo nocturno | 35 % |
| Hora extra diurna / nocturna | 25 % / 75 % |
| Recargo por descanso obligatorio o festivo | 90 % (100 % desde el 1 de julio de 2027) |

## 2. Trabajo diurno y nocturno (art. 160 CST)

| Vigencia | Diurno | Nocturno | Estado y fuente |
|---|---|---|---|
| Hasta el 24-12-2025 | 06:00–21:00 | 21:00–06:00 | VERIFICADO: art. 160 modificado por Ley 1846 de 2017, art. 1 ([CST-ANT][canc]) |
| Desde el 25-12-2025 | 06:00–19:00 | 19:00–06:00 | VERIFICADO el texto: art. 10 Ley 2466 ([CST-J][cst5], [L2466][l2466]) |

El parágrafo 2 dispone la vigencia "seis (6) meses después de la sanción". La ley se sancionó el 25-06-2025. La fecha exacta 25-12-2025 es el cómputo de ese plazo.

Regla de implementación (NO VERIFICADO, convención): usar intervalos semiabiertos `[06:00, 19:00)` diurno y `[19:00, 06:00)` nocturno.

## 3. Jornada máxima

### 3.1 Reducción gradual (art. 3 Ley 2101 de 2021)

| Desde | Máximo semanal | Estado |
|---|---:|---|
| Antes del 15-07-2023 | 48 h | VERIFICADO ([L2101][l2101]) |
| 15-07-2023 | 47 h | VERIFICADO el plazo ("transcurridos dos años"); fecha calculada |
| 15-07-2024 | 46 h | VERIFICADO el plazo; fecha calculada |
| 15-07-2025 | 44 h | VERIFICADO el plazo; fecha calculada |
| 15-07-2026 | 42 h | VERIFICADO el plazo; fecha calculada |

- La ley es del 15-07-2021 y rige desde su publicación (art. 8).
- **Contradicción:** [MT-8652][mt8652] indica que cada tramo empieza el **16** de julio.
- El empleador podía acogerse anticipadamente a las 42 horas (art. 3).
- La reducción no disminuye el salario ni el valor de la hora ordinaria (art. 4).
- Las referencias del CST a 48 horas semanales se entienden como 42, con la aplicación gradual (art. 5).

### 3.2 Límites diarios y distribución (art. 161 CST, modificado por art. 11 Ley 2466)

VERIFICADO ([CST-J][cst5]), vigente desde el 25-06-2025 (art. 70 Ley 2466):

- Ordinaria: 8 horas al día y 42 a la semana, con la gradualidad de la Ley 2101.
- La semana puede distribuirse, de común acuerdo, en 5 o 6 días, "garantizando siempre el día de descanso".
- El texto dice: "El número de horas de trabajo diario podrá distribuirse de manera variable". El trabajo en horario nocturno genera recargo nocturno.
- **Literal a), jornada flexible:** requiere acuerdo; máximo 6 días con un día de descanso obligatorio, "que podrá coincidir con el día domingo". Cada día tiene "mínimo cuatro (4) horas continuas y máximo hasta nueve (9) horas diarias sin lugar a ningún recargo por trabajo suplementario", sin exceder el promedio de 42 semanales dentro de la jornada ordinaria.
- **Literal b):** el Gobierno puede reducir la jornada en labores insalubres o peligrosas.
- **Literal c), menores:** de 15 a 17 años, solo diurna, 6 h/día y 30 h/semana; "mayores de diecisiete (17)", 8 h/día y 40 h/semana.
- **Literal d), turnos sucesivos 6x36:** máximo 6 h/día y 36 h/semana. No hay recargo nocturno ni dominical o festivo; se paga el salario de la jornada ordinaria y hay un día de descanso remunerado.
- **Parágrafo 1:** prohíbe dos turnos el mismo día, salvo labores de supervisión, dirección, confianza o manejo.

La Ley 2466 art. 46 permite además pactar horarios flexibles para personas con responsabilidades de cuidado certificadas (VERIFICADO, [L2466][l2466]).

### 3.3 Otras distribuciones y ampliaciones

| Artículo | Regla (VERIFICADO el texto compilado, [CST-J][cst5]) | Observación |
|---|---|---|
| 163 | El límite puede elevarse sin permiso por fuerza mayor, caso fortuito, accidente o urgencias en máquinas o dotación, solo en lo necesario. Se deben registrar las horas. | Excepcional |
| 164 | Ampliar hasta 2 h diarias, por acuerdo, para descansar todo el sábado; no es extra. | El texto aún dice 48 h y tiene notas del editor. Su convivencia con el art. 161 actual es NO VERIFICADA |
| 165 | Turnos en labores no continuas: se puede superar el límite si el promedio en máximo 3 semanas no pasa de 8 h diarias ni 48* semanales; no es extra. | Leer 42 (art. 5 Ley 2101), es decir 126 h en 3 semanas. La aplicación es NO VERIFICADA |
| 166 | Labores sin solución de continuidad por turnos sucesivos: hasta 56 h semanales. | Confirmar cómo se pagan las horas sobre 42 |

El descanso de actividades recreativas o de capacitación (art. 21 Ley 50 de 1990) queda exonerado una vez terminada la gradualidad (art. 6 Ley 2101, VERIFICADO, [L2101][l2101]).

## 4. Descansos dentro de la jornada

| Regla | Estado y fuente |
|---|---|
| La jornada se divide al menos en dos secciones con un intermedio adaptado a la labor y al trabajador. Ese descanso **no se computa** en la jornada (art. 167). | VERIFICADO ([CST-J][cst5]) |
| Lactancia: 2 descansos de 30 minutos dentro de la jornada, sin descuento, los primeros 6 meses; después, 1 de 30 minutos hasta los 2 años, mientras se mantenga la lactancia materna continua. Más descansos con certificado médico (art. 238, modificado por Ley 2306 de 2023). | VERIFICADO ([CST-238][cst8]) |
| No se encontró en los artículos leídos una duración mínima del intermedio del art. 167. | NO VERIFICADO (ausencia) |
| No se revisó un descanso mínimo legal entre turnos. | NO VERIFICADO |

Software: descontar únicamente descansos marcados o pactados. Los descansos de lactancia sí cuentan como tiempo remunerado. No descontar automáticamente sin una política configurada.

## 5. Horas extras

### 5.1 Definición (arts. 158 y 159 CST)

VERIFICADO ([CST-J][cst5]): "Trabajo suplementario o de horas extras es el que excede de la jornada ordinaria, y en todo caso el que excede de la máxima legal". La jornada ordinaria es la pactada y, sin pacto, la máxima legal.

| Criterio | Regla para el software | Estado |
|---|---|---|
| Diario, jornada no flexible | Es extra lo que excede la jornada diaria pactada, aunque la semana no supere 42 h. | VERIFICADO como posición de [MT-8652][mt8652] (no vinculante) |
| Jornada parcial | La referencia es la jornada pactada, aunque sea menor que la máxima. | Misma fuente. Confirmar el recargo en tiempo parcial |
| Flexible, art. 161 a) | Es extra lo que exceda 9 h en el día o el promedio de 42 h en la semana. Lo que exceda el horario flexible pactado requiere confirmación. | VERIFICADO el texto; la combinación es interpretación |
| Semanal | Es extra lo que supere el máximo semanal vigente. | VERIFICADO (art. 159 y art. 161) |
| Sin doble conteo | Una hora ya marcada extra por el criterio diario no vuelve a contarse en el semanal. | NO VERIFICADO (lógica de cálculo) |
| Autorización | El software debe separar "tiempo marcado en exceso" de "extra reconocida". | NO VERIFICADO: no se leyó jurisprudencia sobre extras no autorizadas |

### 5.2 Topes (art. 167A, antes art. 22 Ley 50; modificado por art. 13 Ley 2466)

VERIFICADO ([CST-J][cst5]), desde el 25-06-2025:

- "En ningún caso las horas extras de trabajo, diurnas o nocturnas, podrán exceder de dos (2) horas diarias y doce (12) semanales."
- Se exceptúan el sector de seguridad (Ley 1920 de 2018) y el sector salud.
- El texto anterior prohibía extras el mismo día cuando la jornada se ampliaba a 10 h. Esa frase ya no está en el texto vigente.

**Vigilancia privada** (art. 7 Ley 1920, VERIFICADO, [L1920][l1920]): con acuerdo escrito y firmado, jornadas de máximo 12 h diarias, sin exceder 60 h semanales incluidas las extras; la ordinaria se mantiene en 8 h diarias. El régimen del sector salud no se investigó (NO VERIFICADO).

El tope no elimina el pago: el software debe **alertar** el exceso y seguir clasificando todas las horas trabajadas. La obligación de pagar el exceso es NO VERIFICADA en este informe y debe confirmarse.

### 5.3 Permiso del Ministerio

VERIFICADO ([CST-J][cst5], art. 162 parágrafo): no se requiere permiso para laborar extras. Si se demuestra que no se remuneran, el Ministerio puede suspender por 6 meses la facultad de autorizar trabajo suplementario.

## 6. Recargos y sus combinaciones

### 6.1 Recargos base

| Concepto | Recargo | Artículo y fuente | Estado |
|---|---:|---|---|
| Nocturno ordinario | +35 % sobre la hora diurna | art. 168.1 ([CST-J][cst5]) | VERIFICADO |
| Extra diurna | +25 % sobre la ordinaria diurna | art. 168.2 | VERIFICADO |
| Extra nocturna | +75 % sobre la ordinaria diurna | art. 168.3 | VERIFICADO |
| Descanso obligatorio o festivo | +80/90/100 % según fecha, proporcional a las horas | art. 179 ([CST-D][cst6]) | VERIFICADO |

El art. 168.4 dispone que esos tres recargos (35, 25 y 75 %) son exclusivos entre sí: una extra nocturna es 75 %, **no** 75 % + 35 %. El art. 169 define la base del recargo nocturno y el art. 170 permite salarios uniformes en turnos rotativos si compensan los recargos (VERIFICADO, [CST-J][cst5]).

### 6.2 Calendario gradual del recargo de descanso obligatorio y festivo

| Desde | Hasta | Recargo | Estado |
|---|---|---:|---|
| (anterior) | 30-06-2025 | 75 % | VERIFICADO como texto anterior, transcrito en [MT-8652][mt8652] |
| 01-07-2025 | 30-06-2026 | 80 % | VERIFICADO ([CST-D][cst6]) |
| 01-07-2026 | 30-06-2027 | 90 % | VERIFICADO |
| 01-07-2027 | — | 100 % | VERIFICADO |

El empleador podía acogerse al 100 % desde la entrada en vigencia de la ley. Por eso el porcentaje debe poder configurarse por empresa, nunca por debajo del mínimo legal.

Reglas adicionales del art. 179 (VERIFICADO):

- El recargo se paga "sin perjuicio del salario ordinario a que tenga derecho el trabajador por haber laborado la semana completa".
- Si coincide el descanso obligatorio con otro descanso remunerado, quien trabaja solo tiene derecho a **un** recargo. Un domingo festivo no duplica el recargo.
- Donde el CST diga "dominical" se entiende "día de descanso obligatorio".

### 6.3 Tabla de combinaciones

`H` = valor de la hora ordinaria diurna. `D` = recargo de descanso o festivo vigente. El factor representa el **valor total de la hora trabajada**.

| Código | Tipo de hora | Fórmula | D=80 % | D=90 % | D=100 % |
|---|---|---|---:|---:|---:|
| HOD | Ordinaria diurna | 1 | 1,00 | 1,00 | 1,00 |
| RN | Ordinaria nocturna | 1 + 0,35 | 1,35 | 1,35 | 1,35 |
| HED | Extra diurna | 1 + 0,25 | 1,25 | 1,25 | 1,25 |
| HEN | Extra nocturna | 1 + 0,75 | 1,75 | 1,75 | 1,75 |
| DFD | Descanso/festivo ordinaria diurna | 1 + D | 1,80 | 1,90 | 2,00 |
| DFN | Descanso/festivo ordinaria nocturna | 1 + D + 0,35 | 2,15 | 2,25 | 2,35 |
| HEDDF | Extra diurna en descanso/festivo | 1 + D + 0,25 | 2,05 | 2,15 | 2,25 |
| HENDF | Extra nocturna en descanso/festivo | 1 + D + 0,75 | 2,55 | 2,65 | 2,75 |

**Sustento de la suma:** los porcentajes individuales son VERIFICADOS. La suma de `D` con 35, 25 o 75 % (cada uno sobre la hora ordinaria sencilla, sin interés compuesto) **no está escrita en el CST**. [MT-8652][mt8652] la respalda al citar una sentencia de la Corte Suprema de Justicia (identificada allí como "15820"): con D=100 %, extra diurna 125 %, extra nocturna 175 % y dominical nocturno 135 % de recargo. La sentencia original no se leyó y el concepto no es vinculante.

El factor total no equivale a lo que se **adiciona** en nómina. Con salario mensual, la hora ordinaria dentro de la jornada ya está pagada y solo se adiciona el recargo. En trabajo en descanso o festivo, confirmar si se adiciona `D` o `1 + D` (sección 16). El software debe entregar por separado: horas por código, porcentaje de recargo y factor.

### 6.4 Valor de la hora

| Criterio | Divisor con 42 h | Estado |
|---|---:|---|
| Convención de mercado: 42 / 6 × 30 | 210 | NO VERIFICADO: solo fuentes secundarias |
| [MT-8652][mt8652] (2023): horas semanales × 4,33 | 181,86 | VERIFICADO que el concepto lo dice; contradice la convención |

No fijar el divisor en el código. La [Resolución 2708 de 2026][r2708] derogó, entre otras, la Circular Externa 0101 de 2025. Mientras no exista un instrumento nuevo, sus fórmulas de liquidación no pueden usarse como fundamento autónomo (art. 5.4). **No usar la Circular 101 como fuente**, aunque muchos sitios todavía la citan.

## 7. Descanso obligatorio, trabajo ocasional y habitual, compensatorio

### 7.1 Día de descanso distinto del domingo

VERIFICADO (art. 179, parágrafo 3, [CST-D][cst6]): las partes pueden convenir **por escrito** un descanso distinto del domingo. Sin pacto expreso en el contrato u otrosí, se presume el domingo.

- El descanso obligatorio dura mínimo 24 horas (art. 172, [CST-J][cst5]).
- Se remunera según los arts. 173 y 174. Con jornada que no cubre todos los días laborales, se paga proporcionalmente (art. 173.5).
- Para el software: si se pactó otro día, el domingo es un día común (salvo que sea festivo) y el día pactado recibe el recargo. La aplicación al domingo común es una inferencia del parágrafo 3.
- El turno 6x36 es la excepción sin recargo dominical.

### 7.2 Ocasional y habitual

VERIFICADO (art. 179, parágrafo 1): es **ocasional** trabajar hasta 2 días de descanso obligatorio en el mes calendario y **habitual** trabajar 3 o más.

| Caso | Derecho | Fuente (VERIFICADO, [CST-D][cst6]) |
|---|---|---|
| Ocasional o excepcional | Descanso compensatorio remunerado **o** retribución en dinero con recargo, a elección del trabajador | art. 180 |
| Habitual | Descanso compensatorio remunerado **y** la retribución en dinero | art. 181 |
| Turno 6x36 que labora en domingo | Solo descanso compensatorio | arts. 175.1.d, 180 y 181 |

- Formas del compensatorio (art. 183): otro día laborable de la semana siguiente, para todo el personal o por turnos; o desde el mediodía o la 1 p. m. del domingo hasta la misma hora del lunes.
- Si la labor no se puede suspender, los descansos se acumulan a la semana siguiente a su terminación o se pagan, a opción del trabajador (art. 184).
- El art. 175 limita el trabajo en descanso obligatorio a ciertas labores, con retribución o compensatorio.
- En trabajo habitual o permanente en domingo, el empleador debe publicar con 12 horas de anticipación la lista del personal, con el día y las horas del compensatorio (art. 185).
- **NO VERIFICADO:** que el trabajo en un festivo que no sea el descanso semanal no genere compensatorio ni cuente para el umbral de 2 o 3. Mantener contadores separados.

El informe semanal debe calcular el contador por **mes calendario**, no por semana.

## 8. Festivos

### 8.1 Regla legal

VERIFICADO ([CST-D][cst6], art. 177, texto de la Ley 51 de 1983; [L2578][l2578]):

- **Fijos:** 1 de enero, 1 de mayo, 20 de julio, 7 de agosto, 8 y 25 de diciembre, Jueves y Viernes Santo.
- **Trasladables al lunes siguiente si no caen en lunes:** 6 de enero, 19 de marzo, 29 de junio, 15 de agosto, 12 de octubre, 1 y 11 de noviembre, Ascensión, Corpus Christi y Sagrado Corazón.
- **Nuevo:** 9 de julio, Nuestra Señora del Rosario de Chiquinquirá (art. 6 Ley 2578, publicada el 02-06-2026, D.O. 53.510). Remite a la Ley 51 para determinar el día de disfrute.
- Los derechos por trabajo en festivo se reconocen en relación con el día trasladado.

Hay demandas de inconstitucionalidad contra el art. 6 de la Ley 2578 según [prensa][prensa2578] (NO VERIFICADO: no se leyó el expediente). No se encontró una sentencia; la compilación del Senado conserva la ley sin nota de inexequibilidad.

### 8.2 Fechas 2026 y 2027

Las reglas son VERIFICADAS. Las fechas se **calcularon** con esas reglas y el cómputo de Pascua (5 de abril de 2026 y 28 de marzo de 2027). No se leyó un calendario oficial.

| Festividad | 2026 | 2027 |
|---|---|---|
| Año Nuevo | 2026-01-01 jue | 2027-01-01 vie |
| Reyes Magos (T) | 2026-01-12 lun | 2027-01-11 lun |
| San José (T) | 2026-03-23 lun | 2027-03-22 lun |
| Jueves Santo (P) | 2026-04-02 jue | 2027-03-25 jue |
| Viernes Santo (P) | 2026-04-03 vie | 2027-03-26 vie |
| Día del Trabajo | 2026-05-01 vie | 2027-05-01 sáb |
| Ascensión (P, T) | 2026-05-18 lun | 2027-05-10 lun |
| Corpus Christi (P, T) | 2026-06-08 lun | 2027-05-31 lun |
| Sagrado Corazón (P, T) | 2026-06-15 lun | 2027-06-07 lun |
| San Pedro y San Pablo (T) | 2026-06-29 lun | 2027-07-05 lun |
| Virgen de Chiquinquirá (T) | 2026-07-13 lun | 2027-07-12 lun |
| Independencia | 2026-07-20 lun | 2027-07-20 mar |
| Batalla de Boyacá | 2026-08-07 vie | 2027-08-07 sáb |
| Asunción (T) | 2026-08-17 lun | 2027-08-16 lun |
| Diversidad Étnica y Cultural, 12 de octubre (T) | 2026-10-12 lun | 2027-10-18 lun |
| Todos los Santos (T) | 2026-11-02 lun | 2027-11-01 lun |
| Independencia de Cartagena (T) | 2026-11-16 lun | 2027-11-15 lun |
| Inmaculada Concepción | 2026-12-08 mar | 2027-12-08 mié |
| Navidad | 2026-12-25 vie | 2027-12-25 sáb |
| **Total** | **19** | **19** |

T = trasladable. P = depende de la Pascua. Los nombres son descriptivos.

El art. 178 CST regula otras fiestas en las que el empleador suspende labores: debe pagar el día, salvo convenio o reglamento sobre suspensión o compensación en otro día hábil ([CST-D][cst6]).

## 9. Banco de horas, compensación y "horas adeudadas"

No se encontró en las normas leídas un banco de horas general que permita reemplazar el pago de horas extras por tiempo libre (**NO VERIFICADO**: es una ausencia, no una prohibición expresa leída).

Figuras legales de redistribución (VERIFICADAS en la sección 3): jornada flexible (art. 161 a), sábado libre (art. 164), promedio en turnos (art. 165), compensación de días suspendidos (art. 178, no es trabajo suplementario) y descanso compensatorio por descanso obligatorio (arts. 180 a 183).

Saldos propuestos para el informe semanal (diseño, NO VERIFICADO):

| Saldo a favor del empleado | Cómo calcularlo | Cómo cerrarlo |
|---|---|---|
| Extras pendientes de pago | Horas HED, HEN, HEDDF, HENDF | Referencia de nómina |
| Recargos pendientes | Horas RN, DFD, DFN | Referencia de nómina |
| Compensatorio pendiente (habitual) | Por cada descanso obligatorio trabajado en un mes con 3 o más | Fecha en que se disfrutó |
| Elección pendiente (ocasional) | Con 1 o 2 en el mes | Elección documentada: descanso o dinero |

- No hablar de "horas adeudadas" como una bolsa canjeable. Las extras son una obligación de pago.
- **No compensar automáticamente** déficits de un día con excesos de otro, salvo un esquema legal pactado (NO VERIFICADO; confirmar).
- Mostrar el déficit frente a la jornada pactada solo como dato informativo, sin descuento automático.
- Los saldos de un mes en curso son provisionales: el tercer descanso trabajado convierte el caso en habitual.

## 10. Trabajadores excluidos y regímenes especiales

| Grupo | Efecto | Estado y fuente |
|---|---|---|
| Dirección, confianza o manejo | Excluidos de la jornada máxima legal (art. 162.1.a) | VERIFICADO ([CST-J][cst5]); la compilación registra exequibilidad en C-372 de 1998 |
| Los mismos: recargo nocturno y descanso o festivo | Según el Concepto MinTrabajo 14332 de 2025, conservan esos recargos, sin horas extras ([reseña secundaria][incp]) | NO VERIFICADO: no se leyó el concepto |
| Labores discontinuas o intermitentes y de simple vigilancia **cuando residan en el sitio** | Excluidos de la jornada máxima (art. 162.1.c) | VERIFICADO |
| Servicio doméstico | Ya **no** está excluido: el art. 162.1.b fue derogado (art. 70 Ley 2466) | VERIFICADO ([L2466][l2466]) |
| Turno 6x36 | Sin recargo nocturno ni dominical o festivo | VERIFICADO (art. 161 d) |
| Vigilancia privada y salud | Excepción a los topes de extras | VERIFICADO (art. 167A); salud no investigada en detalle |
| Menores de edad | Límites propios (art. 161 c). El art. 171 contiene reglas antiguas sobre trabajo nocturno, con notas del editor | VERIFICADO el texto; armonización NO VERIFICADA |
| Salario integral (más de 10 SMLMV, pacto escrito) | Puede compensar anticipadamente recargos nocturnos, extras y dominicales (art. 132.2) | VERIFICADO ([CST-132][cst4]) |

La exclusión debe ser un atributo del contrato con fecha de vigencia y sustento, no una deducción por el nombre del cargo. Un salario integral cambia el pago, pero el tiempo se debe seguir registrando (recomendación, NO VERIFICADA como obligación).

## 11. Obligaciones de registro del empleador

VERIFICADO (art. 162.2 CST, modificado por art. 12 Ley 2466, [CST-J][cst5]):

1. Registrar el trabajo suplementario de **cada trabajador** con nombre, actividad desarrollada y número de horas, precisando si son diurnas o nocturnas. El formato puede adaptarse a la empresa.
2. Entregar al trabajador que lo solicite la relación de sus horas extras, con las mismas especificaciones, **junto con el soporte del pago**.
3. Aportar el registro a autoridades judiciales y administrativas cuando lo requieran; si no, la autoridad administrativa puede sancionar.
4. Registrar las extras excepcionales del art. 163.

Otras reglas:

- El [Decreto 1072][dur], arts. 2.2.1.2.1.1 y 2.2.1.2.1.2, aún muestra en la copia consultada la autorización previa y un registro diario por duplicado con edad, sexo y liquidación, entregado al trabajador. Está ligado a un permiso que la ley ya no exige. Su vigencia es **NO VERIFICADA**.
- Registro de menores de 18 años con fecha de nacimiento (art. 171.4, [CST-J][cst5]).
- Prescripción general: 3 años desde que la obligación es exigible, con las excepciones legales (art. 488, modificado por art. 62 Ley 2466, VERIFICADO, [L2466][l2466]). No es un plazo de conservación documental. No se verificó un plazo específico de conservación.

Campos mínimos sugeridos: trabajador, actividad, fecha, inicio y fin, descansos, horas por código, diurna o nocturna, origen de la marcación, ediciones con auditoría, aprobación, soporte de pago y versión de las reglas aplicadas. Incluir edad y sexo como campos exportables opcionales hasta confirmar la vigencia del decreto. El tratamiento de esos datos personales requiere revisión de protección de datos.

## 12. Cambios previstos hasta 2027

| Fecha | Cambio | Estado |
|---|---|---|
| 01-07-2027 | Recargo de descanso obligatorio y festivo: 100 % | VERIFICADO ([CST-D][cst6]) |
| 2027 | La Ley 2101 no prevé otra reducción después de 42 h | VERIFICADO ([L2101][l2101]) |
| Pendiente | Decisión sobre las demandas contra el festivo del 9 de julio | NO VERIFICADO ([prensa][prensa2578]) |
| Pendiente | La R2708 ordenó revisar las reglas de reducción de jornada y trabajo a destajo (art. 5.4). No se encontró un instrumento sustituto | VERIFICADA la orden; NO VERIFICADO el resultado |

Las notas leídas de la Ley 2466 registran las sentencias C-030, C-081 y C-320 de 2026 sobre apartes que no son de jornada ni de recargos ([notas][l2466n]). No se hizo una búsqueda exhaustiva en la relatoría de la Corte Constitucional ni de proyectos de ley en trámite.

## 13. Algoritmo de clasificación sugerido

1. Convertir marcaciones a la zona `America/Bogota`.
2. Restar descansos no computables.
3. Partir cada intervalo en 00:00, 06:00, la hora de inicio nocturno vigente, los cambios de regla y el umbral de extra.
4. Para cada tramo, determinar por la **fecha y hora del tramo**: diurno o nocturno, descanso o festivo y porcentajes vigentes.
5. Determinar ordinaria o extra: criterio diario y luego semanal, en orden cronológico y sin doble conteo.
6. Asignar un solo código de la tabla 6.3.
7. Alertar excesos de topes, dos turnos en un día y restricciones de menores.
8. Actualizar contadores mensuales y saldos.

### Políticas asumidas (NO VERIFICADAS; deben ser configurables y confirmadas)

| ID | Política |
|---|---|
| P1 | En el descanso obligatorio o festivo, las horas dentro de la jornada diaria pactada se clasifican DFD/DFN y no pasan a extra solo porque la semana supere el máximo. Las que excedan esa jornada diaria son HEDDF/HENDF. |
| P2 | El carácter festivo o de descanso se aplica por día civil, de 00:00 a 24:00. Un turno que cruza medianoche se parte. |
| P3 | El turno que cruza medianoche pertenece, para el límite diario, al día en que inicia. |
| P4 | La semana va de lunes a domingo. |
| P5 | El exceso semanal se asigna a las últimas horas trabajadas cronológicamente. |
| P6 | No se redondean las marcaciones; se calcula en minutos. |
| P7 | Las horas de descanso o festivo clasificadas DFD/DFN no consumen el umbral semanal de extra. El efecto de un festivo no trabajado sobre ese umbral queda sin resolver y debe marcarse para revisión. |

## 14. Casos de prueba

Supuestos comunes: trabajador adulto, no excluido, salario ordinario; `H = $10.000` ficticio (no depende del divisor); descanso semanal el domingo; el descanso intermedio no se computa; políticas P1 a P7. "Equivalente" = suma de horas × factor. Es el valor total de las horas trabajadas, **no** el pago adicional de nómina. Los resultados que dependen de políticas no son reglas legales confirmadas.

### Caso 1: cambio del horario nocturno

Jornada pactada de 8 h, 13:00–22:00, descanso 17:00–18:00.

| Fecha | HOD | RN | Equivalente | Valor |
|---|---:|---:|---:|---:|
| 2025-12-16 (martes) | 7 h (13–17, 18–21) | 1 h (21–22) | 7 + 1×1,35 = **8,35** | $83.500 |
| 2026-01-13 (martes) | 5 h (13–17, 18–19) | 3 h (19–22) | 5 + 3×1,35 = **9,05** | $90.500 |

Frontera adicional: repetir el 2025-12-24 (resultado 8,35) y el 2025-12-25, ya con el nuevo horario nocturno. El 25 es festivo, así que sus códigos son DFD 5 h y DFN 3 h con D=80 %: 5×1,80 + 3×2,15 = **15,45**.

### Caso 2: extra diurna y nocturna en día ordinario

2026-03-04 (miércoles). Jornada pactada de 8 h: 09:00–18:00, descanso 12:00–13:00. Marcación: 09:00–20:00.

| Tramo | Código | Horas × factor |
|---|---|---:|
| 09–12 y 13–18 | HOD | 8 × 1,00 = 8,00 |
| 18–19 | HED | 1 × 1,25 = 1,25 |
| 19–20 | HEN | 1 × 1,75 = 1,75 |
| **Total** | 10 h; 2 extras (en el tope) | **11,00** = $110.000 |

### Caso 3: cambio de recargo de 80 % a 90 %

Domingo, 14:00–23:00, descanso 17:00–18:00 (8 h, jornada diaria pactada de 8 h).

| Fecha | DFD (14–17, 18–19) | DFN (19–23) | Equivalente | Valor |
|---|---|---|---:|---:|
| 2026-06-28 | 4 h × 1,80 | 4 h × 2,15 | **15,80** | $158.000 |
| 2026-07-05 | 4 h × 1,90 | 4 h × 2,25 | **16,60** | $166.000 |

### Caso 4: turno que cruza de sábado a domingo (P2, P3)

Inicio 2026-07-18 (sábado) 22:00; fin 2026-07-19 (domingo) 07:00; descanso 02:00–03:00. Jornada pactada de 8 h, sin exceso semanal.

| Tramo | Código | Horas × factor |
|---|---|---:|
| Sáb 22:00–24:00 | RN | 2 × 1,35 = 2,70 |
| Dom 00:00–02:00 y 03:00–06:00 | DFN | 5 × 2,25 = 11,25 |
| Dom 06:00–07:00 | DFD | 1 × 1,90 = 1,90 |
| **Total** | 8 h | **15,85** = $158.500 |

### Caso 5: festivo trasladado, antes y después del 100 %

Marcación 09:00–20:00, descanso 13:00–14:00; jornada diaria pactada de 8 h.

| Fecha | 8 h ordinarias | 18–19 | 19–20 | Equivalente |
|---|---|---|---|---:|
| 2026-07-13 (festivo, 90 %) | DFD 8×1,90 = 15,20 | HEDDF 2,15 | HENDF 2,65 | **20,00** = $200.000 |
| 2027-07-12 (festivo, 100 %) | DFD 8×2,00 = 16,00 | HEDDF 2,25 | HENDF 2,75 | **21,00** = $210.000 |
| 2027-07-09 (viernes **no** festivo) | HOD 8,00 | HED 1,25 | HEN 1,75 | **11,00** = $110.000 |

### Caso 6: cambio de 44 a 42 horas semanales (P4, P5)

Jornada flexible pactada. Lunes a jueves 07:00–17:00 con descanso 12:00–13:00 (9 h cada día). Viernes 07:00–16:00 con el mismo descanso (8 h). Total: 44 h diurnas.

| Semana | Máximo | HOD | HED | Equivalente |
|---|---:|---:|---:|---:|
| 2026-07-06 a 2026-07-10 | 44 | 44 | 0 | **44,00** = $440.000 |
| 2026-09-21 a 2026-09-25 | 42 | 42 | 2 (viernes 14:00–16:00) | 42 + 2×1,25 = **44,50** = $445.000 |

Se asume que el acuerdo flexible se ajustó al máximo de cada fecha. `H` constante es solo un supuesto de prueba: en una nómina real el valor de la hora cambia con el divisor.

### Casos de borde adicionales

| Entrada | Resultado esperado |
|---|---|
| Julio de 2026, trabaja los domingos 5 y 12 | Ocasional (2) |
| Julio de 2026, trabaja los domingos 5, 12 y 19 | Habitual (3); compensatorio y dinero |
| Domingo que coincide con festivo (por ejemplo, 2027-08-15 es domingo y el festivo se traslada al 16) | El 15 recibe recargo solo por ser descanso; el 16 por ser festivo |
| Festivo en domingo sin traslado, trabajado | Un solo recargo `D` |
| 3 horas extras en un día, sector general | Clasificar las 3 y alertar exceso de 1 h |

## 15. Parámetros configurables

Cada parámetro legal debe tener `vigente_desde`, `vigente_hasta`, fuente y versión. La regla se resuelve por la fecha del tramo trabajado. Recalcular un periodo pasado usa las reglas de ese periodo. Los periodos cerrados no se sobrescriben sin auditoría.

### Legales con vigencia

| Parámetro | Valores y vigencia |
|---|---|
| `night_window` | 21:00–06:00 hasta 2025-12-24; 19:00–06:00 desde 2025-12-25 |
| `weekly_max_hours` | 48; 47 desde 2023-07-15; 46 desde 2024-07-15; 44 desde 2025-07-15; 42 desde 2026-07-15 |
| `daily_max_ordinary` | 8 |
| `flex_daily_min` / `flex_daily_max` / `flex_max_days` | 4 / 9 / 6 (texto vigente desde 2025-06-25) |
| `overtime_cap_day` / `overtime_cap_week` | 2 / 12, con excepción por sector |
| `private_security_limits` | 12 h/día; 60 h/semana |
| `surcharge_night` | 35 % |
| `surcharge_ot_day` / `surcharge_ot_night` | 25 % / 75 % |
| `surcharge_rest_holiday` | 75 %; 80 % desde 2025-07-01; 90 % desde 2026-07-01; 100 % desde 2027-07-01 |
| `rest_day_habitual_threshold` | 3 por mes calendario (texto desde 2025-06-25) |
| `holiday_calendar` | Tabla editable por año; permite agregar o retirar festivos (caso Ley 2578) |
| `minor_limits` | 6/30 y 8/40 |
| `lactation_breaks` | 2×30 min hasta 6 meses; 1×30 min hasta 2 años |
| `shift_6x36` | 6/36 sin recargo nocturno ni dominical o festivo |
| `continuous_shift_weekly_max` | 56 |
| `shift_average_window` | 3 semanas |

Los valores anteriores a 2025 sirven como referencia mínima. No se auditó todo el historial normativo previo; no usar esta tabla para liquidaciones antiguas sin revisarlo.

### Por empresa o contrato (con vigencia propia)

- Horario pactado por día, jornada semanal, tipo (estándar, flexible, turnos 164/165/166, 6x36, tiempo parcial).
- Adopción anticipada de 42 h o de recargo de 100 %; recargos convencionales superiores.
- Día de descanso obligatorio y referencia del pacto escrito.
- Exclusión (dirección, confianza y manejo; art. 162.1.c), sector, salario integral, fecha de nacimiento.
- Descansos intermedios: duración, marcados o fijos, y si son remunerados.
- Elección de compensatorio o dinero.
- Salario, modalidad y **divisor de hora**, sin valor oculto en el código.
- Qué se adiciona en nómina por trabajo en descanso o festivo (`D` o `1 + D`).
- Políticas P1 a P7, aprobación de extras, tolerancia y redondeo.

## 16. Contradicciones y ambigüedades por confirmar

| # | Tema | Pregunta para el abogado o contador |
|---|---|---|
| 1 | Fechas de la Ley 2101 | ¿Cada tramo inicia el 15 de julio (cómputo legal usado aquí) o el 16 (MT-8652)? ¿Cómo tratar la semana en que cambia el máximo? |
| 2 | Divisor | ¿210 u otro? ¿Cambia desde el 15-07-2026? MT-8652 plantea semanas × 4,33. |
| 3 | Acumulación de recargos | ¿Se confirma la suma de la tabla 6.3? La base es jurisprudencia citada de forma indirecta y un concepto no vinculante. |
| 4 | Pago en descanso o festivo | Con salario mensual, ¿se adiciona `D` o `1 + D`? ¿Cambia entre festivo en día hábil, domingo extra y descanso trabajado? |
| 5 | Semana y descanso trabajado | ¿Las horas dominicales cuentan para las 42? ¿Superado el máximo son extra (P1, P7)? |
| 6 | Semana con festivo | ¿Un festivo no trabajado reduce el umbral semanal de extra (por ejemplo, de 42 a 35 h en 6 días)? |
| 7 | Cruce de medianoche | Confirmar P2 y P3. No se leyó una fuente oficial que lo resuelva. |
| 8 | 8 h diarias frente a 5 días | 42 h en 5 días son 8,4 h. ¿Basta la "distribución variable" o se requiere el pacto flexible del literal a)? |
| 9 | Jornada flexible | ¿Qué significa "promedio" de 42 h y cuál es el periodo, si el mismo párrafo habla de la respectiva semana? ¿Un día de menos de 4 h es válido? |
| 10 | Arts. 164, 165 y 166 | Mantienen cifras antiguas o especiales (48 y 56 h). ¿Cómo se aplican con 42 h? MT-8652 aún usa 144 h en 3 semanas. |
| 11 | Menores | "15 a 17" y "mayores de 17" generan una frontera ambigua. Los límites horarios de tarde y noche de la Ley 2101 no aparecen en el texto de 2025. Revisar Ley 1098 de 2006 y art. 171. |
| 12 | Dirección, confianza y manejo | ¿Conservan recargo nocturno y dominical? Falta leer el concepto y la jurisprudencia. |
| 13 | Compensatorio | ¿Los festivos cuentan para habitualidad y generan compensatorio? ¿Cómo opera la elección del art. 180? |
| 14 | Decreto 1072 | ¿Subsiste alguna obligación de los arts. 2.2.1.2.1.1 y 2.2.1.2.1.2? |
| 15 | Vigilancia y salud | ¿El tope de 60 h de la Ley 1920 se mantiene con jornada de 42 h? ¿Cuál es el régimen de salud? |
| 16 | Servicio doméstico interno | La compilación conserva la sentencia C-507 de 2023 (52,5 h), dictada sobre el texto de la Ley 2101. ¿Qué efecto tiene después de la Ley 2466? |
| 17 | Festivo del 9 de julio | Verificar el estado en la Corte Constitucional antes de cerrar el calendario de 2027. |
| 18 | Banco de horas y déficits | ¿Existe alguna forma válida de compensar extras o déficits fuera de las figuras de la sección 9? |
| 19 | Extras no autorizadas o sobre el tope | ¿Cuándo son exigibles y cómo se reportan? |
| 20 | Convenciones y reglamento interno | Pueden mejorar los mínimos; deben revisarse por empresa. |

[cst4]: http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr004.html
[cst5]: http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr005.html
[cst6]: http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr006.html
[cst8]: http://www.secretariasenado.gov.co/senado/basedoc/codigo_sustantivo_trabajo_pr008.html
[l2101]: http://www.secretariasenado.gov.co/senado/basedoc/ley_2101_2021.html
[l2466]: http://www.secretariasenado.gov.co/senado/basedoc/ley_2466_2025.html
[l2466n]: http://www.secretariasenado.gov.co/senado/basedoc/js/ley_2466_2025.js
[l2578]: http://www.secretariasenado.gov.co/senado/basedoc/ley_2578_2026.html
[l1920]: http://www.secretariasenado.gov.co/senado/basedoc/ley_1920_2018.html
[dur]: https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=62506
[r2708]: https://www.alcaldiabogota.gov.co/sisjur/normas/Norma1.jsp?i=193993
[mt8652]: https://cdn.actualicese.com/normatividad/2023/Conceptos/C08652-23.pdf
[canc]: https://cancilleria.gov.co/sites/default/files/Normograma/docs/codigo_sustantivo_trabajo_pr005.htm
[incp]: https://incp.org.co/publicaciones/infoincp-publicaciones/2025/08/los-trabajadores-de-direccion-confianza-y-manejo-tienen-derecho-a-cobrar-horas-extras-y-recargos/
[prensa2578]: https://www.eltiempo.com/justicia/investigacion/puede-caerse-el-festivo-del-9-julio-las-claves-de-la-demanda-que-llego-a-la-corte-constitucional-3567129
