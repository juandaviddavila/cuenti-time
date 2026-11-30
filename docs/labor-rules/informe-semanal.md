# Informe semanal de horas: diseño

**Fecha:** 2026-11-30. **Base:** `arbitraje.md`, con consultas puntuales a `panama.md` y `colombia.md`, y lectura del código en la rama `fix/branch-timezone`.
**No es un dictamen legal.** El código se revisó solo por lectura: no se ejecutó la aplicación ni se consultaron datos.

**Pregunta que responde:** en una semana, cuántas horas trabajó cada empleado, cuántas son ordinarias y cuántas extra, cuántas fueron nocturnas, en descanso o en festivo/feriado, y cuántas le faltaron frente al horario.

**Vocabulario:** la pantalla dice **festivo** en sucursales de Colombia y **feriado** en sucursales de Panamá. Si la vista mezcla países, dice "Festivo / feriado". En el código hay un solo concepto (`holiday`).

---

## 0. Supuestos de trabajo

Rigen hasta que el dueño del producto decida otra cosa. Ninguno está confirmado legalmente.

| ID | Supuesto |
|---|---|
| S1 | La versión 1 muestra **solo horas**: sin dinero, porcentajes, factores ni equivalencias de pago. |
| S2 | Toda hora extra es **"detectada, pendiente de confirmación"**. No hay aprobación en v1 y nunca se borra tiempo. |
| S3 | Las horas **extra** y las **faltantes** se muestran por separado y **nunca se compensan**. No hay saldo neto ni "deuda". |
| S4 | La semana va de lunes a domingo. La jornada pertenece al **día en que inicia** (límite diario y semana). Noche, descanso y festivo se etiquetan por la **fecha y hora local de cada tramo**. |
| S5 | Duración máxima de una sesión: 16:00. Es un valor de producto, no un límite legal. |
| S6 | Se calcula en minutos. Cada marca se trunca al minuto (se ignoran los segundos). No hay otro redondeo y las tolerancias de tardanza no crean ni recortan horas. |
| S7 | El límite diario es la duración neta del horario pactado. Sin horario: 8:00 y alerta de revisión. En Panamá, el tipo de jornada del turno programado fija además el máximo (8:00, 7:30 o 7:00). |
| S8 | Orden: extra antes del turno, luego exceso diario y luego exceso semanal, en orden cronológico. Cada minuto es extra **una sola vez**. La extra antes del turno no consume el límite diario ni el semanal. |
| S9 | Las horas en descanso o festivo **cuentan** para el exceso semanal. La extra semanal que cae en esos días se marca "criterio abierto". Un festivo no trabajado no reduce el umbral (solo alerta). |
| S10 | **Faltantes** = minutos del horario del día (sin la pausa pactada) no cubiertos por tiempo trabajado **dentro de esa franja**. Quien llega una hora tarde y sale una hora después tiene 1:00 faltante y 0:00 extra; la hora posterior es ordinaria porque no supera el límite diario. **Es el supuesto que más conviene validar.** |
| S11 | No hay faltantes en festivo/feriado, en su lunes sustituto, en ausencia justificada (`countsAsAbsence`), en días futuros ni en jornadas en curso. Un permiso que solo excusa tardanza o salida anticipada no elimina el faltante: se muestra junto a la novedad. |
| S12 | Solo computan marcas `SUCCESS` o corregidas manualmente. Las demás se listan para revisión. |
| S13 | La pausa pactada se descuenta solo si la empresa lo activa y la sesión la cubre; se rotula "descanso supuesto". |
| S14 | Dos sesiones forman **una sola jornada** si tocan el mismo turno programado (también nocturno). Sin turno, si la pausa entre ellas es de 2:00 o menos. En los demás casos, cada sesión pertenece a su día de inicio. Ver 1.1. |
| S15 | Con dos entradas seguidas se empareja la **primera** con la siguiente salida; la segunda se marca "entrada repetida, revisar". |
| S16 | El tope diario se evalúa sobre todas las extras de la jornada y el semanal sobre todas las extras de la semana, sea cual sea su motivo. El minuto sobre tope **se cuenta igual**; solo se marca. |
| S17 | Los casos de este documento suponen adultos con régimen estándar. Los demás regímenes muestran horas sin extras automáticas, "revisión manual". |

---

## 1. Diccionario de métricas

### 1.1 Unidades

- **Marca:** entrada o salida con instante UTC, sucursal y estado de validación.
- **Sesión:** una entrada válida y la siguiente salida válida, sin cortar por día, con duración entre 0:01 y 16:00.
- **Jornada:** una o varias sesiones agrupadas según S14. Tiene un solo `workDate`.
- **Tramo:** porción de una sesión en la que ninguna etiqueta cambia.

**Hueco detectado en el arbitraje:** su convención atribuye *la sesión* al día de inicio. Con pausas marcadas, un turno 22:00-06:00 con pausa 02:00-03:00 produce dos sesiones y la segunda caería al día siguiente. Por eso se define la **jornada** (S14), y el límite diario se aplica a la jornada completa.

Los turnos de 24 horas o de más de 16:00 quedan fuera de v1.

### 1.2 Métricas

Los nombres de la columna "Métrica" son los que ve el usuario. Todo se guarda en minutos enteros y se muestra como `h:mm` (no en decimales).

| Métrica | Definición exacta |
|---|---|
| **Trabajadas (T)** | Suma de minutos de las sesiones válidas de las jornadas con `workDate` en la semana, menos las pausas supuestas (S13). Las pausas marcadas ya quedan fuera. Una sesión sin cerrar o imposible aporta 0. |
| **Ordinarias (O)** | Minutos de T que no son extra. |
| **Extras detectadas (E)** | Minutos de T marcados como extra según S7-S9. Todas quedan "pendientes de confirmación". |
| Motivo de extra | Un motivo principal por minuto: `ANTES_DEL_TURNO`, `DIARIA` o `SEMANAL`. |
| Extra con criterio abierto | Subconjunto de E cuya clasificación depende de una pregunta legal abierta (S9, extra antes del turno). No se suma a E. |
| **Nocturnas (N)** | Minutos de T dentro de la ventana nocturna del país vigente en la fecha y hora del tramo. |
| Diurnas (D) | T − N. |
| **En descanso semanal** | Minutos de T cuya fecha civil es el descanso semanal del empleado (domingo por defecto). |
| **En festivo / feriado** | Minutos de T cuya fecha civil está en el calendario aplicable a la sucursal de la marca. El duelo nacional o local se muestra con su nombre. |
| Descanso sustituto | Subetiqueta de descanso (lunes tras un feriado en domingo en Panamá). No es un feriado. |
| **Faltantes** | Según S10 y S11. Se calcula por jornada programada. Un día programado sin marcas y sin justificación aporta toda su duración neta. **Nunca se resta de E.** |
| Sobre tope | Subconjunto de E que supera el tope diario o semanal (S16). Un minuto que supera ambos cuenta una vez en la columna; el detalle muestra las dos causas. |
| Programadas | Duración neta del horario vigente. Es una referencia y no entra en ninguna suma. |
| Sesiones pendientes | **Cantidad** de marcas o sesiones que no se pueden computar. No se estiman sus horas. |
| Descanso supuesto | Minutos descontados por política. Es informativo y ya está fuera de T. |
| Descansos trabajados del mes (CO) | Fechas distintas de descanso semanal con trabajo en el mes civil: 1-2 ocasional, 3 o más habitual. Es informativo, **provisional** hasta cerrar el mes y se calcula con el mes completo. Que los festivos se cuenten aparte debe confirmarse con `colombia.md` §7. |
| Compensatorios por revisar | Lista de fechas y causas. No es un saldo en días. |

Parámetros usados (en código, con vigencia):

| | Colombia | Panamá |
|---|---|---|
| Noche | `[21:00, 06:00)`; desde 2025-12-25, `[19:00, 06:00)` | `[18:00, 06:00)` |
| Máximo semanal | 42:00 desde 2026-07-15 (44:00 antes) | 48:00 diurna, 45:00 mixta, 42:00 nocturna |
| Máximo diario | 8:00 (flexible pactada: 4:00 a 9:00) | 8:00, 7:30 o 7:00 según tipo |
| Tope de extras | 2:00 diarias, 12:00 semanales | 3:00 diarias, 9:00 semanales |
| Tipo de jornada | No aplica | Más de 3:00 nocturnas = nocturna; si abarca ambos períodos con 3:00 o menos = mixta |

En Panamá con tipos de jornada mezclados en una semana no se decide la extra semanal: se alerta al superar 42:00 y queda "en revisión".

### 1.3 Cómo se cruzan las etiquetas sin contar dos veces

Cada minuto tiene tres ejes **excluyentes dentro de sí**:

| Eje | Valores (exactamente uno) |
|---|---|
| Clase | Ordinaria · Extra |
| Horario | Diurna · Nocturna |
| Tipo de día | Hábil · Solo descanso · Solo festivo · Festivo en descanso |

"Hábil" significa que no es descanso ni festivo. La combinación forma **16 celdas excluyentes** (2 × 2 × 4). La suma de las 16 es T.

La pantalla usa dos bloques separados visualmente:

1. **Reparto (suma el total):** Ordinarias + Extras = Trabajadas.
2. **Etiquetas (se cruzan; no sumar entre sí):** Nocturnas, En descanso, En festivo. Texto fijo: *"Una misma hora puede ser extra, nocturna y en festivo a la vez. Estas columnas no se suman."*

La vista **Cruce** muestra la matriz: filas Ordinaria diurna, Ordinaria nocturna, Extra diurna, Extra nocturna; columnas los cuatro tipos de día. Ahí cada hora aparece una sola vez. Los códigos colombianos (HOD, RN, HED, DFN...) serían una vista derivada posterior.

"En descanso" incluye las celdas "solo descanso" y "festivo en descanso". "En festivo" incluye "solo festivo" y "festivo en descanso". Por eso tampoco se suman entre sí.

Faltantes y sobre tope no son ejes: Faltantes está **fuera** de T y Sobre tope está **dentro** de E.

### 1.4 Invariantes de conciliación

Se comprueban en pruebas, por jornada, por empleado-semana y en los totales. Tolerancia: 0 minutos.

| ID | Invariante |
|---|---|
| I1 | Suma de las 16 celdas = T |
| I2 | O + E = T |
| I3 | D + N = T |
| I4 | Hábil + Solo descanso + Solo festivo + Festivo en descanso = T |
| I5 | En descanso = Solo descanso + Festivo en descanso; En festivo = Solo festivo + Festivo en descanso |
| I6 | Extra antes del turno + diaria + semanal = E |
| I7 | Los tramos no se solapan; su suma = duración de las sesiones válidas − pausas supuestas = T |
| I8 | Total semanal = suma de jornadas por `workDate` (no por fecha civil) |
| I9 | Sobre tope ≤ E; Criterio abierto ≤ E |
| I10 | Cambiar Faltantes no cambia O ni E por compensación; no existe ninguna columna "E − Faltantes" |
| I11 | El total del informe = suma de las filas de empleados incluidos |
| I12 | Pantalla, Excel y PDF salen del mismo resultado calculado |

Cuando no hay reglas (sin país) solo existen T y las sesiones pendientes. Las demás celdas se muestran como "—", no como 0.

---

## 2. Diseño del informe

Ruta propuesta: tarjeta nueva en `/reports`, "Horas de la semana" (`/reports/weekly-hours`).

### 2.1 Filtros

| Filtro | Comportamiento |
|---|---|
| Semana | Selector con anterior y siguiente. Por defecto, la última semana **completa**. La semana actual se rotula "En curso". |
| Sucursal | Selecciona empleados con marcas o turno en ella, pero **sus totales incluyen todas las sedes**. Recortar por sede falsearía la extra semanal. |
| Empleado, cargo, turno | Igual que en los informes actuales. Seleccionan filas; no recortan horas. |
| País | Todos, Colombia, Panamá, Sin reglas. |
| Estado | Todos, con extras, con faltantes, con nocturnas, con descanso o festivo, con pendientes, sobre tope. |
| Incluir inactivos | Activado cuando tienen marcas en la semana. El motor actual solo carga activos, y un empleado retirado puede ser justo quien reclama horas. |

Todas las consultas filtran por empresa. El supervisor ve los empleados de su sucursal; hay que decidir si ve las horas que hicieron en otras sedes (propuesta: solo el total y la indicación "incluye otra sede").

### 2.2 Resumen semanal (una fila por empleado)

| Grupo | Columnas |
|---|---|
| Identificación | Empleado, documento, sucursal(es), país |
| Reparto (suma) | **Trabajadas**, Ordinarias, Extras detectadas |
| Etiquetas (no sumar) | Nocturnas, En descanso, En festivo / feriado |
| Control | Faltantes, Sobre tope, Alertas |
| Estado | `Completo` · `Parcial` (hay pendientes: totales incompletos) · `En revisión` · `Sin reglas` · `En curso` |

**Totales:** tarjetas y fila final con Trabajadas, Ordinarias, Extras, Faltantes y número de empleados con pendientes. Las etiquetas se totalizan en su bloque. Si alguna fila es `Parcial`, el total dice "parcial: N sesiones pendientes".

**Textos para "saber si le deben horas":** "Extras detectadas (pendientes de confirmar)" y "Faltantes frente al horario". No usar "te deben" ni "debe": sin registro de pagos ni compensatorios, el sistema no sabe si algo está pagado.

Fila expandible: matriz de cruce (1.3) y desglose de extras por motivo.

### 2.3 Detalle diario

Un renglón por `workDate`, incluidos los días sin marcas:

- Fecha, día, distintivos (`Descanso`, nombre del festivo o feriado, `Sustituto`).
- Horario vigente y pausa; sesiones con hora y sucursal; `+1` cuando la salida es del día siguiente.
- Trabajadas, ordinarias, extras (motivo), nocturnas, descanso, festivo, faltantes, sobre tope.
- Novedad, marca manual o editada y alertas.
- Al abrir el día: **tramos** (desde, hasta, minutos, clase, horario, tipo de día, motivo). Es la explicación de cada número.
- Acceso a corregir marcas, según el rol.

Si la jornada cruza medianoche: "Incluye 2:00 del domingo 22 (descanso)".

### 2.4 Alertas

| Código | Cuándo | Efecto |
|---|---|---|
| `SIN_SALIDA` | Entrada sin salida y ya pasaron 16:00 | 0 minutos; fila `Parcial` |
| `EN_CURSO` | Entrada abierta con menos de 16:00 | Informativa |
| `SIN_ENTRADA` | Salida sin entrada | 0 minutos; `Parcial` |
| `SESION_IMPOSIBLE` | Más de 16:00, duración 0 o sesiones solapadas | 0 minutos; `Parcial` |
| `ENTRADA_REPETIDA` | Dos entradas seguidas (S15) | Revisión |
| `MARCA_NO_VALIDA` | Validación distinta de `SUCCESS`, sin corrección | No computa; revisión |
| `PAIS_SIN_CONFIRMAR` | Sin país, país no soportado o sin confirmar | Solo trabajadas. No se asume Colombia |
| `SEMANA_MIXTA_PAIS` | Marcas en Colombia y Panamá | Etiquetas por sucursal; sin extra semanal; revisión |
| `CALENDARIO_FALTANTE` | El año no tiene calendario publicado para el país | Festivo = "desconocido", no 0; revisión |
| `SIN_TURNO` / `DESCANSO_SIN_HORARIO` | No hay referencia diaria | Límite 8:00 supuesto; revisión |
| `DESCANSO_SUPUESTO` / `SIN_PAUSA_DESCONTADA` | Pausa descontada por política, o pausa pactada no marcada ni descontada | Informativa |
| `SOBRE_TOPE` | Supera el tope | Se cuenta todo |
| `TIPO_JORNADA` (PA) | Turno que excede el máximo de su tipo, o lo trabajado cambiaría el tipo | Revisión |
| `SEMANA_MIXTA_PA` | Tipos de jornada mezclados | Sin extra semanal automática |
| `SEMANA_CAMBIO_REGLA` | Cambia el máximo dentro de la semana | Se usa el límite vigente al terminar |
| `MARCA_EDITADA` | Marca manual o editada | Informativa |

Banner superior: empleados con pendientes, sucursales sin país y años sin calendario, cada uno con enlace a la pantalla que lo resuelve.

Pie fijo: **"Informe preliminar, recalculado el [fecha y hora]. Clasificación informativa; no es liquidación ni concepto legal."** Además: versión de reglas, políticas aplicadas y zona horaria por sucursal. "Preliminar" es obligatorio porque editar un turno cambia informes pasados.

### 2.5 Ejemplo trabajado (ficticio, Colombia, 16 al 22 de noviembre de 2026)

Empleado A. Horario: lunes a viernes 08:00-17:00 con pausa 12:00-13:00 (40:00) y sábado 18:00-20:00 (2:00). Total 42:00. Descanso: domingo. El lunes 16 es festivo. Las pausas están marcadas. Se asume que no hay otros trabajos en descanso en el mes.

| Día | Marcas | Trabajadas | Ordinarias | Extras | Nocturnas | En descanso | En festivo | Faltantes | Sobre tope |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Lun 16 (festivo) | 08:00-12:00, 13:00-17:00 | 8:00 | 8:00 | 0:00 | 0:00 | 0:00 | 8:00 | 0:00 | 0:00 |
| Mar 17 | 08:00-12:00, 13:00-20:00 | 11:00 | 8:00 | 3:00 | 1:00 | 0:00 | 0:00 | 0:00 | 1:00 |
| Mié 18 | 08:00-12:00, 13:00-16:00 | 7:00 | 7:00 | 0:00 | 0:00 | 0:00 | 0:00 | 1:00 | 0:00 |
| Jue 19 | 08:00-12:00, 13:00-17:00 | 8:00 | 8:00 | 0:00 | 0:00 | 0:00 | 0:00 | 0:00 | 0:00 |
| Vie 20 | 08:00-12:00, 13:00-17:00 | 8:00 | 8:00 | 0:00 | 0:00 | 0:00 | 0:00 | 0:00 | 0:00 |
| Sáb 21 | 18:00-02:00 (+1) | 8:00 | 2:00 | 6:00 | 7:00 | 2:00 | 0:00 | 0:00 | 4:00 |
| Dom 22 (descanso) | 10:00-13:00 | 3:00 | 1:00 | 2:00 | 0:00 | 3:00 | 0:00 | 0:00 | 0:00 |
| **Semana** | | **53:00** | **42:00** | **11:00** | **8:00** | **5:00** | **8:00** | **1:00** | **5:00** |

Explicación:

- Martes: extra diaria 17:00-20:00; es nocturna desde las 19:00. Desde las 19:00 supera el tope de 2:00.
- Sábado: ordinaria 18:00-20:00; extra diaria 20:00-02:00. La parte 00:00-02:00 es del domingo. Sobre tope: 22:00-02:00.
- Domingo: antes de este día había 41:00 ordinarias. La primera hora completa las 42:00; 11:00-13:00 es extra **semanal**, con criterio abierto (S9). No tiene turno: alerta `DESCANSO_SIN_HORARIO`.
- El 1:00 faltante del miércoles **no** reduce las 11:00 extra.

Matriz de cruce:

| | Hábil | Solo descanso | Solo festivo | Festivo en descanso | Total |
|---|---:|---:|---:|---:|---:|
| Ordinaria diurna | 32:00 | 1:00 | 8:00 | 0:00 | 41:00 |
| Ordinaria nocturna | 1:00 | 0:00 | 0:00 | 0:00 | 1:00 |
| Extra diurna | 2:00 | 2:00 | 0:00 | 0:00 | 4:00 |
| Extra nocturna | 5:00 | 2:00 | 0:00 | 0:00 | 7:00 |
| **Total** | **40:00** | **5:00** | **8:00** | **0:00** | **53:00** |

Conciliación: 42 + 11 = 53; diurnas 45 + nocturnas 8 = 53; 40 + 5 + 8 + 0 = 53; extras por motivo: diaria 9 + semanal 2 = 11. Criterio abierto: 2:00. Pendientes: 0. Descansos trabajados del mes: 1 (domingo 22), provisional; compensatorio por revisar.

### 2.6 Exportación

Se generan desde el mismo resultado del servidor (I12), con los filtros aplicados. Las librerías `xlsx`, `jspdf` y `jspdf-autotable` ya se usan en `report-viewer.tsx`.

**Excel, cinco hojas.** Cada duración tiene dos columnas: `… (min)` numérica, para sumar, y `… (h:mm)` de texto.

| Hoja | Columnas |
|---|---|
| `Resumen` | Semana desde, Semana hasta, Empleado, Documento, Cargo, Sucursales, País, Estado, Programadas, Trabajadas, Ordinarias, Extras detectadas, Extra antes del turno, Extra diaria, Extra semanal, Extra con criterio abierto, Estado de confirmación, Diurnas, Nocturnas, En descanso, En festivo/feriado, Faltantes, Sobre tope, Descanso supuesto, Sesiones pendientes, Descansos trabajados del mes (CO) |
| `Cruce` | Empleado, Documento y las 16 celdas (por ejemplo, "Extra nocturna festivo (min)") |
| `Detalle diario` | Fecha de jornada, Día, Empleado, Documento, Horario, Pausa pactada, Sesiones, Sucursales, Distintivo de día, Nombre del festivo/feriado, columnas de métricas, Novedad, Marca editada, Alertas |
| `Tramos` | Empleado, Documento, Fecha de jornada, Fecha civil, Desde (local), Hasta (local), Zona, Sucursal, Minutos, Clase, Horario, Descanso (sí/no), Sustituto (sí/no), Tipo y nombre de festivo, Motivo de extra, Sobre tope, Alertas |
| `Alertas y reglas` | Alertas (empleado, fecha, código, texto, efecto); empresa, filtros, generado por y fecha, versión de reglas, políticas, supuestos y aviso legal |

No exportar edad, sexo, fotos, ubicación ni datos biométricos. Las celdas de texto que empiecen con `=`, `+`, `-` o `@` deben neutralizarse.

**PDF:** horizontal. (1) Resumen con dos grupos de encabezado ("Reparto" y "Etiquetas, no sumar"): Empleado, Documento, Trabajadas, Ordinarias, Extras, Nocturnas, Descanso, Festivo, Faltantes, Sobre tope, Estado. (2) Opcional, una **relación individual** por empleado: detalle diario, matriz de cruce y alertas, entregable al trabajador. Repetir encabezados y mostrar el aviso en cada página. No presentarla como soporte de pago.

### 2.7 Móvil

- Sin tabla ancha: una tarjeta por empleado con Trabajadas grande, Ordinarias y Extras debajo, Faltantes aparte y estado.
- Etiquetas como distintivos bajo el rótulo "De las trabajadas": "Nocturnas 8:00", "Descanso 5:00", "Festivo 8:00".
- Al tocar: lista de días y, dentro, sus tramos. La matriz se muestra como lista de celdas distintas de cero.
- Filtros en un panel inferior; selector de semana fijo arriba.
- Alertas con texto e icono, no solo color.

---

## 3. Pantallas de configuración

### 3.1 Calendario de festivos / feriados (`/settings/holidays`)

Es la función que pidió el usuario: marcar qué días son festivo o feriado.

- Selector de país y año; vista de lista (y calendario opcional).
- Columnas: fecha, nombre, tipo, alcance (nacional, empresa, sucursal), origen (**Legal** o **De la empresa**), fuente o nota, estado.
- **Superadministrador de plataforma:** carga y publica el año, edita, agrega o retira días legales, siempre con referencia y auditoría.
- **Administrador de empresa:** ve los legales y **agrega, edita o elimina los suyos**, por empresa o sucursal. No puede quitar un festivo legal. Los días propios se muestran "de empresa" y no como legales.
- Antes de guardar un cambio sobre una fecha pasada: aviso de que recalcula informes ya vistos.
- Estado del año: `Publicado` o `Sin cargar`. Nunca se interpreta "sin filas" como "sin festivos".

Si el dueño quiere que cada empresa pueda quitar días legales, es una decisión contraria al arbitraje y necesita validación aparte.

**Precarga Colombia** (fechas calculadas, no tomadas de un calendario oficial):

| Año | Fechas (19 por año) |
|---|---|
| 2026 | 01-01, 01-12, 03-23, 04-02, 04-03, 05-01, 05-18, 06-08, 06-15, 06-29, 07-13, 07-20, 08-07, 08-17, 10-12, 11-02, 11-16, 12-08, 12-25 |
| 2027 | 01-01, 01-11, 03-22, 03-25, 03-26, 05-01, 05-10, 05-31, 06-07, 07-05, 07-12, 07-20, 08-07, 08-16, 10-18, 11-01, 11-15, 12-08, 12-25 |

Los nombres están en `colombia.md` §8.2. La fecha de Chiquinquirá (07-13 y 07-12) lleva nota: el traslado es una lectura de la remisión legal y hay demandas reportadas sin verificar.

**Precarga Panamá:**

| Año | Feriado o duelo nacional | Descanso sustituto | Local |
|---|---|---|---|
| 2026 | 01-01, 01-09, 02-17, 04-03, 05-01, 11-03, 11-05, 11-10, 11-28, 12-08, 12-20, 12-25 | 12-21 | 07-08, solo Changuinola |
| 2027 | 01-01, 01-09, 02-09, 03-26, 05-01, 11-03, 11-05, 11-10, 11-28, 12-08, 12-20, 12-25 | 11-29 | 07-08, solo Changuinola |

- Los nombres y el tipo (fiesta o duelo) están en `panama.md` §8. Son un cálculo, no el calendario de MITRADEL.
- El 8 de julio se asigna por sucursal con confirmación. No hay catálogo de distritos.
- Traslados entre semana y puentes: desactivados; carga manual con referencia.
- El sustituto es una fila revisable. Si el feriado cae en un descanso distinto del domingo, solo hay alerta de compensatorio, sin fecha.

El caso de prueba AT04 usa 2025-12-25 como dato de prueba; 2025 no forma parte de la precarga.

### 3.2 País de la sucursal (`/branches`)

- País y zona horaria visibles juntos, con confirmación explícita ("Confirmo que esta sucursal aplica reglas de Panamá").
- Quitar el valor "CO" por defecto al crear **y al editar**: hoy, guardar una sucursal sin país le asigna Colombia.
- Lista de sucursales existentes por confirmar. No deducir el país de la zona ni de `Company.country`.

### 3.3 Reglas laborales vigentes (`/settings/labor-rules`, solo lectura)

- Por país: ventana nocturna, máximos diario y semanal, topes de extra y tipos de jornada.
- Cada valor con **vigente desde / hasta**, fuente, estado de verificación y versión del paquete.
- Línea de tiempo. En Colombia, entre otros: noche 21:00 hasta 2025-12-24 y 19:00 desde 2025-12-25; máximo 44 h hasta 2026-07-14 y 42 h desde 2026-07-15 (la fecha exacta, 15 o 16, está en disputa).
- **No hay editor en v1.** Las reglas viven en código, probadas y versionadas. La pantalla no muestra recargos (S1).

### 3.4 Horario, descanso semanal y pausas

| Dónde | Campos |
|---|---|
| Turnos | Permitir fin menor que inicio con rótulo "termina al día siguiente"; pausa (inicio, fin, `computa como trabajo`); duración neta calculada. v1: una pausa por turno, la misma para todos sus días; más pausas se resuelven con marcas |
| Asignación de turno | Día de descanso semanal (domingo por defecto), referencia del acuerdo, vigencia |
| Perfil laboral del empleado | Régimen (`Estándar`, `Flexible`, `Excluido`, `Revisión manual`), jornada semanal pactada, soporte, vigencia. La exclusión nunca se deduce del cargo |
| Política de la empresa, por país y con vigencia | Descontar pausa no marcada (apagado por defecto); ver como aplicadas las políticas S4 y S9. Solo son editables las que el motor soporte y pruebe |

No se puede configurar por debajo de un mínimo legal verificado. "Día sin turno" no equivale a "descanso semanal": son datos distintos.

### 3.5 Corrección de marcas (`/attendance`)

Es un requisito para que las alertas se puedan resolver: **agregar** una salida o entrada olvidada con fecha, hora, sucursal y motivo obligatorio, guardada como manual y auditada. Editar existe; agregar desde el panel no (ver P9).

---

## 4. Plan por fases

### 4.1 Requisitos previos verificados en el código

| ID | Hallazgo | Evidencia | Veredicto |
|---|---|---|---|
| P1 | El panel busca la última marca solo dentro de "hoy" de la sucursal y rechaza una salida sin marca ese día | `src/app/api/attendance/route.ts:153-166`, `182-187` | Confirmado |
| P2 | La API v1 hace lo mismo con el día de `at` | `src/app/api/v1/attendance/route.ts:164-178`, `193-200` | Confirmado |
| P3 | Kiosco y registro facial proponen entrada si la última marca no es de hoy: tras medianoche crean una **entrada falsa** | `src/lib/attendance-window.ts:37-39`; usos en `src/app/kiosk/kiosk-content.tsx:355` y `facial-registration-content.tsx:433` | Confirmado |
| P4 | El motor HR agrupa por día civil y toma primera entrada y última salida: el turno nocturno queda sin salida y las pausas marcadas quedan dentro del intervalo | `src/lib/hr/day-evaluation.ts:182-196`, `255-258`, `278-289` | Confirmado. Matiz: el motor **no suma horas**; el efecto en horas ocurriría si se reutilizara |
| P5 | **El formulario de turnos rechaza inicio mayor o igual que fin**: hoy no se puede crear un turno nocturno desde la interfaz. La API solo valida el formato `HH:mm` | `src/app/(dashboard)/shifts/shifts-client.tsx:144-157`; `src/app/api/shifts/route.ts:10-27` | **Nuevo** (no está en el arbitraje) |
| P6 | Tardanza y salida anticipada anclan la hora programada al día civil de la marca: fallan en turnos nocturnos | `src/lib/shift-schedule.ts:66-68`, `79-113` | **Nuevo** |
| P7 | `Shift` no tiene pausas, descanso semanal ni versiones | `prisma/schema.prisma:116-142` | Confirmado. No se encontraron campos de pausa ni de festivo en `prisma/` y `src/` |
| P8 | `countryCode` es opcional; el formulario pone "CO" al crear y al editar; `Company.country` tiene "Colombia" por defecto | `prisma/schema.prisma:21`, `75`; `branches-client.tsx:98`, `124`, `138` | Confirmado y ampliado (edición) |
| P9 | El panel no permite agregar una marca con hora pasada: el alta no recibe `recordedAt` y la edición solo cambia hora y notas. La API v1 sí recibe `recordedAt`, pero la guarda como no manual | `attendance/route.ts:19-44`; `attendance/[id]/route.ts:12-15`, `62-70`; `v1/attendance/route.ts:19-24`, `202-211` | Resuelve el "hay que revisar" del arbitraje §7 |
| P10 | El motor HR no lee `validationStatus`; el alta del panel acepta el estado que envía el cliente y guarda también marcas fallidas | `load-hr-evaluations.ts:144-150`; `attendance/route.ts:21-32`, `189-196` | Confirmado |
| P11 | El motor HR usa la sucursal **actual** del empleado, no la de la marca, y solo carga activos | `load-hr-evaluations.ts:108`, `132`, `255-262` | Confirmado; el filtro de activos es nuevo |
| P12 | El borrado de marcas es físico (queda en auditoría) | `attendance/[id]/route.ts:123-137` | Confirmado |

**Matices al arbitraje:**

- "Un turno que cruza medianoche no se puede cerrar" es cierto para una salida en tiempo real sin otra marca ese día. La edición o un `recordedAt` falso permitirían forzarlo alterando los hechos.
- En P2, con `recordedAt` retroactivo, la "última marca del día" puede ser **posterior** a `at`; los minutos salen negativos y se tratan como dentro de la ventana anti-duplicados. El arreglo debe buscar la última marca **anterior** a `at` y validar la posterior.
- Con dos entradas fuera de la ventana, las rutas actuales aceptan la segunda: el emparejador debe tolerar datos así (S15).
- `get_present_now` del MCP (`packages/hr-mcp-server/src/tools.ts:475-512`) y el "presentes hoy" del tablero miran solo las marcas del día: quien siga en turno nocturno no aparecerá.
- No se probó la concurrencia de marcas simultáneas.

No se encontraron pruebas del motor HR, de asistencia ni de zona horaria en `src/`; las pruebas halladas allí son de BigInt y facturación, y el `package.json` raíz no tiene script `test`. La Fase 0 incluye dejar un ejecutor.

### 4.2 Fases

Tamaños en líneas cambiadas escritas a mano, con pruebas. Son estimaciones gruesas para planificar, no mediciones.

| Fase | Entrega | Cierra | Tamaño |
|---|---|---|---|
| **0. Captura correcta** | Ejecutor de pruebas; emparejador puro de sesiones y jornadas; cerrar la entrada abierta del día anterior en ambas rutas y en `decideAttendanceMarkType`; sesión vencida permite nueva entrada; se mantiene el anti-duplicado | P1-P3 | M, 350-500 |
| **1. "Horas trabajadas de la semana"** | Resumen y detalle: sesiones y **trabajadas**; alertas de pendientes; marcas válidas; sucursal de la marca; inactivos con marcas; Excel | P4 (informe nuevo), P10, P11 | M, 400-600 |
| 1b. Corrección | Agregar marca olvidada con motivo y auditoría | P9 | S-M, 200-350 |
| **2. Contexto laboral y noche** | Confirmación de país; pantalla de reglas con vigencia; paquetes por país; **nocturnas**; turnos nocturnos en el formulario junto con la corrección de tardanzas y del motor HR; pausas y descanso semanal | P4-P8 | L, 600-900 (dividir en 2 o 3 entregas) |
| **3. Calendario** | Modelo `Holiday`, precarga 2026-2027, pantalla, permisos; etiquetas de **festivo/feriado**, descanso y sustituto | Pedido del usuario | M-L, 500-700 |
| **4. Extras y faltantes** | Estrategias CO y PA, perfil laboral, políticas, topes, 16 celdas, invariantes | Pedido del usuario | L, 700-1000 (una entrega por país) |
| **5. Informe completo** | Cruce, filtros, PDF, relación individual, Excel completo, móvil | Pedido del usuario | M-L, 500-700 |
| 6. Consistencia | Panel, informes HR, API v1 y MCP sobre el mismo emparejador | P4 en el resto | M, 300-500 |
| 7. Soporte formal | Aprobación de extras, cierre de semana (`WorkWeekClose`), historial de turnos, retención | P12 | L, por diseñar |
| Fuera de alcance | Dinero y factores | Solo con validación legal y contable | — |

**Primera entrega útil más pequeña: Fases 0 + 1**, en dos cortes separados. El empleador ve cuántas horas trabajó cada persona en la semana, incluidas las que cruzan medianoche, y qué marcas faltan. No promete extras, noche ni festivos. Si en la prueba piloto hay olvidos frecuentes, sumar 1b de inmediato.

Notas de orden:

- No habilitar turnos nocturnos en el formulario sin corregir en la misma entrega P4 y P6, o los informes actuales mostrarán tardanzas y salidas falsas. En Fase 0 y 1 se emparejan marcas nocturnas sin depender del horario (S14 usa la regla sin turno).
- Antes de la Fase 4, las pausas deben estar configuradas: sin duración neta, un horario 08:00-17:00 daría un límite de 9:00 y faltantes falsos.
- Validar S9 y S10 con el dueño antes de la Fase 4, y las extras con un abogado de cada país antes de presentarlas como definitivas.
- Desde la Fase 6 en adelante no es aceptable que dos pantallas muestren horas distintas; antes, rotular la diferencia.

---

## 5. Pruebas de aceptación

### 5.1 Notación

- Minutos en la prueba, escritos aquí como `h:mm`. Horas locales de la sucursal; Bogotá y Panamá.
- Celda = Clase·Horario·Día. Clase: `O` ordinaria, `E` extra. Horario: `D`, `N`. Día: `H` hábil, `R` descanso, `F` festivo, `RF` ambos. Ejemplo: `EN·R` es extra nocturna en descanso.
- "08-12, 13-17" son dos pares entrada-salida marcados.
- "Turno 08-17 (p 12-13)": horario de 8:00 netas.
- Descanso domingo, régimen estándar, sin otras horas en la semana, salvo que se diga otra cosa. Cada caso evalúa los minutos de sus marcas; los faltantes se refieren solo a los días citados.
- Las celdas no listadas valen 0. En todos se comprueban los invariantes I1-I12 aplicables a la fase (en las Fases 0 y 1 solo existen sesiones, trabajadas y alertas).
- Estas expectativas siguen los supuestos S1-S17; no confirman la interpretación legal.

### 5.2 Sesiones y datos (desde Fase 0 y 1)

| ID | Entrada | Esperado |
|---|---|---|
| AT01 | CO mar 2026-11-17, 08-12, 13-17; turno 08-17 (p 12-13) | T 8:00; `OD·H` 8:00 |
| AT02 | Solo entrada 2026-11-18 08:00; evaluado el 11-20 | T 0; `SIN_SALIDA`; estado `Parcial`. El 11-19 a las 08:00 se acepta una nueva entrada |
| AT03 | Turno 22-06 sin pausa; entrada mar 11-17 22:00, salida 11-18 06:00 | La salida se acepta; una jornada del 17; T 8:00; `ON·H` 8:00 |
| AT03b | Con la entrada de AT03 abierta, kiosco a las 06:00 | Propone **salida** |
| AT03c | Con entrada abierta hace exactamente 16:00 y con 16:01 | A las 16:00 propone salida y la sesión computa; a las 16:01 propone entrada y la anterior queda `SIN_SALIDA` |
| AT05 | Entrada 2026-11-17 08:00, salida 11-18 08:00 (cargadas como datos) | T 0; `SESION_IMPOSIBLE` |
| AT06 | Solo salida a las 17:00 | T 0; `SIN_ENTRADA` |
| AT07 | Entradas 08:00 y 08:30, salida 17:00; sin pausa configurada | T 9:00; `ENTRADA_REPETIDA` |
| AT08 | Entrada `SUCCESS` 08:00; salida `LOW_CONFIDENCE` 17:00 | T 0; `MARCA_NO_VALIDA` y `SIN_SALIDA`. Tras corregir manualmente la salida: T 9:00 |
| AT09 | Lun a dom: entrada 2026-11-22 (dom) 22:00, salida 11-23 06:00 | T 8:00 en la semana 16-22; 0 en la semana 23-29. En Fase 3 y 4, sin turno: `ON·R` 2:00, `ON·H` 6:00 |

### 5.3 Noche, pausas y calendario

| ID | Entrada | Esperado |
|---|---|---|
| AT04 | CO sin turno; 2025-12-24 18:00 a 12-25 02:00; fixture: 12-25 festivo | `OD·H` 3:00 (18-21), `ON·H` 3:00 (21-24), `ON·F` 2:00; `SIN_TURNO` |
| AT10 | CO lun 2026-11-16, 08-12, 13-17; turno 08-17 (p 12-13) | `OD·F` 8:00; faltantes 0 |
| AT11 | Mismo festivo y turno, sin marcas | T 0; faltantes 0 |
| AT12 | CO turno mar 22-06 (p 02-03); marcas 11-17 22:00 a 11-18 02:00 y 03:00 a 06:00 | **Una** jornada del 17; T 7:00; `ON·H` 7:00; faltantes 0 |
| AT13 | CO mar 11-17, un solo par 08:00-17:00; turno 08-17 (p 12-13); política activa | T 8:00; `OD·H` 8:00; descanso supuesto 1:00 |
| AT14 | Igual que AT13, política apagada | T 9:00; `OD·H` 8:00, `ED·H` 1:00 (diaria); `SIN_PAUSA_DESCONTADA` |
| AT15 | PA mar 2026-11-03 (feriado), 08-12, 13-17; turno 08-17 (p 12-13) | `OD·F` 8:00 |
| AT16 | PA dom 2027-11-28, 08:00-12:00, sin turno | `OD·RF` 4:00; alerta sin horario en descanso |
| AT17 | PA lun 2027-11-29, 08:00-12:00, sin turno | `OD·R` 4:00, subetiqueta sustituto; en festivo 0 |
| AT18 | PA 8 de julio de 2026, 08:00-12:00: sucursal con Changuinola y sucursal sin él | Primera: `OD·F` 4:00; segunda: `OD·H` 4:00 |
| AT19 | Sucursal sin país; 22:00-06:00 | T 8:00; demás métricas "—"; `PAIS_SIN_CONFIRMAR` |
| AT20 | CO semana de 2028 sin calendario publicado | `CALENDARIO_FALTANTE`; festivo "desconocido" |
| AT21 | Empresa A agrega un día propio; empleado de empresa B marca ese día | B no lo ve ni lo recibe como festivo |

### 5.4 Extras y faltantes

| ID | Entrada | Esperado |
|---|---|---|
| AT22 | CO mar 11-17, 08-12, 13-20; turno 08-17 (p 12-13) | `OD·H` 8:00, `ED·H` 2:00, `EN·H` 1:00; extra diaria 3:00; sobre tope 1:00 |
| AT23 | CO mar 11-17, 07-12, 13-17; mismo turno | `ED·H` 1:00 (07-08, antes del turno, criterio abierto), `OD·H` 8:00 |
| AT24 | CO mar 11-17, 09-12, 13-18; mismo turno | `OD·H` 8:00; extra 0; faltantes 1:00 |
| AT25 | CO mar 11-17 08-12, 13-15; mié 11-18 08-12, 13-19; mismo turno | `OD·H` 14:00, `ED·H` 2:00; extra 2:00; faltantes 2:00 (nunca netear a 0). El miércoles aporta O 8:00 y E 2:00; sobre tope 0 |
| AT26 | CO turno sáb 18-20; sáb 11-21 18:00 a dom 02:00 | `OD·H` 1:00, `ON·H` 1:00, `EN·H` 4:00, `EN·R` 2:00; sobre tope 4:00 |
| AT27 | La semana completa de 2.5 | Matriz y totales exactos de 2.5; extra diaria 9:00, semanal 2:00; faltantes 1:00; sobre tope 5:00 |
| AT28 | CO semana 2026-09-21 a 09-27; turno lun a sáb 08-17 (p 12-13); seis días 08-12, 13-17 | T 48:00; `OD·H` 42:00; `ED·H` 6:00, **solo semanal** (sábado desde las 10:00, descontando la pausa); sobre tope 4:00; alerta de turno que supera el máximo. Cubre la prueba semanal que faltaba |
| AT29 | CO ausencia justificada el mar 11-17, sin marcas, turno 08-17 (p 12-13); repetir sin novedad | Con novedad: faltantes 0. Sin novedad: faltantes 8:00 |
| AT30 | PA mar 11-17, 08-12, 13-19; turno 08-17 (p 12-13) | `OD·H` 8:00, `ED·H` 1:00, `EN·H` 1:00 |
| AT31 | PA turno 13:30-21:00 sin pausa; marcas iguales | Mixta; `OD·H` 4:30, `ON·H` 3:00; extra 0 |
| AT32 | PA turno 13:31-21:01 sin pausa; marcas iguales | Nocturna, límite 7:00; `OD·H` 4:29, `ON·H` 2:31, `EN·H` 0:30; alerta `TIPO_JORNADA` |
| AT33 | Misma semana, CO y PA: lun 11-23 en CO 8:00 y mar 11-24 en PA 8:00 | T 16:00; noche y calendario según la sucursal de cada marca; sin extra semanal; `SEMANA_MIXTA_PAIS` |

**Pruebas pendientes de escribir** (necesitan decisión o fase posterior): semana del 13 al 19 de julio de 2026 con cambio de máximo; semana mixta panameña; extra semanal con tope semanal superado; traslado entre sucursales del mismo país; contador mensual que cruza semanas; novedad que sustituye el horario; régimen excluido o flexible.

### 5.5 Pruebas transversales

- Los mismos datos dan el mismo resultado con el proceso del servidor en cualquier zona horaria.
- Excel y PDF coinciden minuto a minuto con la pantalla.
- Un filtro por sucursal no cambia los totales de un empleado.
- Ninguna consulta devuelve datos de otra empresa; el supervisor queda limitado a su alcance.
- Una marca de la semana anterior o siguiente necesaria para cerrar una sesión se carga, sin sumar jornadas ajenas a la semana.

---

## 6. Decisión pendiente más urgente

**S10:** si alguien llega una hora tarde y se queda una hora más, ¿el informe debe mostrar "1:00 faltante y 0:00 extra" (propuesta actual), u otra cosa? Afecta directamente la lectura de "si le deben horas". El resto de decisiones está en `arbitraje.md` §6. No bloquea las Fases 0 a 3.
