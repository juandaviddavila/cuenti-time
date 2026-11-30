# Arbitraje Panamá / Colombia: informe semanal de horas

**Fecha:** 2026-11-30. **Insumos:** `panama.md`, `colombia.md`, `prisma/schema.prisma`, `src/lib/hr/`, `src/lib/shift-schedule.ts`, `src/lib/timezone.ts` y las rutas de asistencia.
**No es un dictamen legal.** Las "recomendaciones" son valores por defecto de producto.

**Cotejo propio (solo texto, no interpretación ni reformas posteriores):**

- Panamá: Ley 28 de 2015, arts. 46, 47, 49 y 50, texto extraído del PDF oficial. Coincide con lo que cita `panama.md`.
- Colombia (compilación del Senado): CST arts. 160, 161, 162, 167, 167A, 168, 172 a 175 y 179 a 185 (los consultados para este arbitraje), y Ley 2578 art. 6.
- **No** se cotejaron de nuevo los arts. 30 a 39 del CT de Panamá, la Ley del 20 de diciembre, la Ley 2101 ni el concepto MT-8652.

---

## 0. Veredicto

1. **Un solo motor es viable**, con una estrategia por país. Debe producir **tramos con etiquetas independientes**, no un código único ni un factor.
2. **La versión 1 debe clasificar horas y no calcular dinero.**
3. **Antes del informe hay que corregir la captura.** Hoy un turno que cruza medianoche no se puede cerrar (verificado en el código):
   - `POST /api/attendance` y `POST /api/v1/attendance` buscan la última marca **solo del día de la sucursal** y rechazan un `CHECK_OUT` sin entrada ese día.
   - `decideAttendanceMarkType` (kiosco y registro facial) propone `CHECK_IN` si la última marca no es de hoy.
   - El motor HR agrupa por día y toma la primera entrada y la última salida: un turno nocturno queda "sin salida" y una pausa marcada se cuenta como trabajada.

   Sin esto, las horas nocturnas del informe serían falsas o no existirían.
4. Los casos de prueba **cuadran aritméticamente**. Los problemas están en sus premisas y en lo que no cubren (sección 3).

---

## 1. Modelo común: un motor de clasificación

### 1.1 Entradas

| Entrada | Contenido | Estado actual |
|---|---|---|
| Marcas | `CHECK_IN` / `CHECK_OUT`, instante UTC, sucursal, origen, manual, `validationStatus` | Existe |
| Sucursal | Zona IANA, `countryCode`, calendario local | `countryCode` es opcional; no hay distrito |
| Horario | Turno por día "HH:mm"; la novedad puede sustituir inicio y fin | **No hay descansos** en `Shift` (verificado) ni día de descanso |
| Perfil laboral | Régimen, jornada pactada, descanso semanal, con vigencia | No existe |
| Calendario | Festivos o feriados por fecha y alcance | No existe |
| Reglas | Paquete por país, versionado, con `vigente_desde` | No existe |
| Política de empresa | Respuestas a las preguntas abiertas, con vigencia | No existe (solo tolerancias) |

### 1.2 Pasos

1. **Sesiones:** emparejar cada entrada con la siguiente salida **sin cortar por día**. Con duración máxima configurable (propuesta de producto: 16 h; no es un límite legal). Lo que no empareje va a "requiere revisión" y no suma horas. No inventar salidas.
2. **Descansos:** usar las pausas marcadas. Si no las hay, descontar la pausa pactada solo con política activa, y señalar "descanso supuesto".
3. **Cortes:** partir en 00:00, inicio y fin de la noche, inicio y fin programados, cambios de regla y puntos donde se alcanza un límite.
4. **Etiquetas de calendario**, según la fecha y hora local de cada tramo: diurno o nocturno, descanso semanal, festivo o feriado, descanso sustituto.
5. **Extras:** la estrategia del país marca el exceso diario y luego el semanal, en orden cronológico y sin doble conteo.
6. **Alertas** y agregación semanal (en Colombia, además, un contador mensual).

Se trabaja en **minutos enteros**, sin redondeo. Las tolerancias de tardanza (`lateToleranceMinutes`, `earlyLeaveToleranceMinutes`) **no** deben recortar ni crear horas.

**Convención de atribución (ningún informe la cierra para la semana):** la sesión pertenece al **día de inicio** para el límite diario y la semana; las etiquetas de noche y festivo se asignan por la **hora civil de cada tramo**. Así, un turno que empieza el domingo a las 22:00 cuenta en la semana que termina, aunque sus horas del lunes lleven las etiquetas del lunes.

### 1.3 Salidas

```ts
interface Segment {
  startUtc: Date; endUtc: Date; minutes: number;
  workDate: string;              // día de la jornada (límites y semana)
  calendarDate: string;          // día civil (noche y festivo)
  period: "DAY" | "NIGHT";
  isRestDay: boolean;
  holiday: HolidayKind | null;
  isSubstituteRestDay: boolean;
  overtime: null | {
    reasons: ("DAILY" | "WEEKLY" | "BEFORE_SCHEDULE")[];
    category: string;            // propio del país
    overCap: boolean;
  };
  flags: ReviewFlag[];           // incluye la pregunta abierta aplicada
}
```

El resultado semanal incluye: trabajadas, ordinarias, extras detectadas, nocturnas, en descanso semanal, en festivo, sobre tope, déficit frente al horario, descansos compensatorios por revisar, sesiones sin cerrar, versión de reglas y política aplicada.

**Invariantes comprobables:**

- Los tramos no se solapan y suman las horas trabajadas.
- `ordinarias + extras = trabajadas`.
- Noche, descanso y festivo son **etiquetas que se cruzan** con lo anterior; esas columnas **no se suman** entre sí. La pantalla debe decirlo.
- El informe permite ver el cruce que pidió el usuario: extra nocturna, extra en festivo, ordinaria nocturna, etc.

**Conflicto resuelto:** `panama.md` usa etiquetas no excluyentes; `colombia.md` §13 asigna "un solo código" (tabla 6.3). Se adopta el modelo de Panamá. El código colombiano (HOD, RN, HED, DFN...) es una **vista derivada** de las etiquetas.

---

## 2. Qué cambia por país

**País por sucursal:** se usa `Branch.countryCode` de la **sucursal donde se marcó** (`AttendanceRecord.branchId`), junto con su zona horaria.

- No usar `Company.country` (texto libre con valor por defecto "Colombia"), ni deducir el país de la zona horaria.
- El motor HR actual usa la sucursal **actual** del empleado. No sirve si hubo traslados o marca en otra sede.
- Sin país, o con un país distinto de CO y PA: mostrar solo horas trabajadas y "sin reglas laborales". **No asumir Colombia en silencio.** El formulario hoy propone "CO": hay que pedir confirmación de las sucursales existentes.
- Si una semana mezcla países: la sesión sigue a la sucursal de entrada y la semana queda en "revisión", sin extra semanal automática.

### 2.1 Datos y parámetros (con vigencia)

| Parámetro | Colombia | Panamá |
|---|---|---|
| Noche | 21:00-06:00; desde 2025-12-25, 19:00-06:00 | 18:00-06:00 |
| Máximo diario ordinario | 8 h (flexible: 4 a 9) | 8 / 7,5 / 7 h según tipo de jornada |
| Máximo semanal | 48, 47, 46, 44; desde 2026-07-15, 42 (disputa 15 o 16) | 48 / 45 / 42 según tipo |
| Tope de extras | 2 diarias, 12 semanales; excepciones de seguridad y salud | 3 diarias, 9 semanales |
| Recargo de extra (v2) | 25 diurna, 75 nocturna | 25 / 50 / 75 |
| Descanso o festivo (v2) | 75; 80 (2025-07-01); 90 (2026-07-01); 100 (2027-07-01) | Domingo o descanso 50; feriado 150; sustituto 50 |
| Recargo nocturno ordinario (v2) | 35 | No hay uno universal; equivalencia 8/7 y 8/7,5 condicionada |
| Descanso intermedio | No computa (art. 167); lactancia sí | 30 min a 2 h; computa si no hay libre disposición; lactancia sí |
| Descanso semanal por defecto | Domingo; otro con pacto escrito | Domingo de preferencia |
| Calendario | Nacional, 19 fechas en 2026 y en 2027 | Nacional más local (Changuinola) |
| Zona habitual | America/Bogota | America/Panama |

### 2.2 Diferencias de algoritmo (estrategia por país)

| Punto | Colombia | Panamá |
|---|---|---|
| Límite aplicable | Horario pactado y máximo según fecha | **Primero** se clasifica la jornada (diurna, mixta, nocturna; umbral de más de 3 h nocturnas) y eso fija el límite |
| Categoría de la extra | Solo el reloj: diurna o nocturna | Reloj **y** tipo de jornada que se prolonga (e inicio de la mixta) |
| Superar el tope | Alerta | Alerta y, además, **cambia la categoría de pago** (+75 %) |
| Combinar recargos (v2) | Suma (interpretación) | En cadena (art. 50) |
| Feriado en domingo | Sin lunes añadido; cada festivo trasladable ya tiene su lunes | El lunes pasa a ser **descanso semanal obligatorio**; no es "otro feriado" |
| Traslado de festivos | Regla determinista (fecha al lunes) | Desactivado (disputado) |
| Contador mensual | Ocasional (1-2) o habitual (3 o más) descansos trabajados | No existe |
| Semana de menos de 6 días | Jornada flexible pactada | El "día libre" tiene recargo propio (art. 49) |
| Equivalencia de horas pagadas | No existe | Columna separada (v2) |

Interfaz mínima de la estrategia: `resolveLimits(sesión)`, `markOvertime(semana)`, `dayTags(fecha)`, `alerts(semana)` y, en el futuro, `payFactors(tramo)`. No construir un lenguaje de reglas genérico para dos países.

---

## 3. Revisión crítica de los dos informes

### 3.1 Contradicciones y decisiones de arbitraje

| # | Conflicto | Arbitraje |
|---|---|---|
| K1 | Código único (CO) frente a etiquetas cruzadas (PA) | Etiquetas; el código es derivado |
| K2 | CO cierra con P7 que las horas de descanso o festivo no consumen el umbral semanal; PA lo deja abierto (A9) | Misma pregunta abierta en ambos; parámetro visible |
| K3 | CO fija el día del turno para el límite diario (P3); PA solo propone cortar el feriado a las 00:00 (A7) | Convención común de §1.2 |
| K4 | Ninguno define a qué semana pertenece un turno de domingo a lunes | Día de inicio |
| K5 | El tope es solo alerta en CO y también recargo en PA | Diferencia real; `overCap` en ambos |
| K6 | Descansos: CO pide marcados o pactados; PA no descontar sin política | Compatibles; §1.2 paso 2 |
| K7 | CO llama "extras pendientes de pago" a todo lo clasificado; PA exige "estado de pago desconocido" si no hay datos | Gana PA. Sin registro de pago nada es "deuda" |
| K8 | CO recomienda exportar edad y sexo | No recoger datos nuevos en v1; confirmar la obligación primero (minimización) |

### 3.2 Afirmaciones débiles de las que dependería el software

**Colombia**

- **P1 es la más peligrosa.** Dice que, en descanso, las horas "dentro de la jornada diaria pactada" no son extra aunque se supere la semana. Pero en un descanso normalmente **no hay jornada pactada**, y no se citó norma que excluya esas horas del máximo semanal. Ejemplo hipotético: 42 h de lunes a sábado y, además, domingo 2026-08-30, 14:00-23:00 con 1 h de descanso. Con P1: 4 DFD y 4 DFN = **16,60**. Si son extra semanal: 4 × 2,15 + 4 × 2,65 = **19,20** (supera además el tope diario de 2 h). P1 puede **subestimar**. No debe ser un valor silencioso.
- **P7** tiene el mismo sesgo y es NO VERIFICADA.
- **Semana con festivo (pregunta 6):** el art. 173.4 dice que los festivos se computan como servidos, pero expresamente "para los efectos de este artículo" (remuneración del descanso). **No resuelve** el umbral de extras. Falta en el informe.
- **Suma de recargos (6.3):** se apoya en una sentencia no leída, citada por un concepto no vinculante. El art. 168.4 (verificado) declara no acumulables entre sí 35, 25 y 75; no dice cómo se combinan con el art. 179.
- **Criterio diario de extra:** depende de MT-8652 (2023), **anterior** al art. 161 vigente, que permite distribuir las horas de forma variable. Ver pregunta 8 del informe.
- **9 de julio:** verifiqué que la Ley 2578 lo declara festivo y remite a la Ley 51 para fijar el día. Que se **traslade al lunes** es una lectura de esa remisión; la tabla 8.1 lo presenta bajo VERIFICADO. Además hay demandas reportadas (no verificadas). La fecha debe ser editable.
- **Semana del cambio de máximo:** el 2026-07-15 es **miércoles**. No hay regla ni caso para esa semana ni algoritmo para elegir el límite.
- **Exceso sobre el tope:** el informe no verifica la obligación de pago. Para clasificar no importa: se registra todo.

**Panamá**

- **Tipo de jornada (A4):** es la dependencia más fuerte; de él salen el límite y la categoría. Un solo minuto programado (21:00 frente a 21:01) cambia el máximo de 7,5 a 7 h y puede cambiar el recargo.
- **Prioridad entre recargos 25 / 50 / 75** y extras **antes** del turno: son propuestas sin norma.
- **Orden diario y luego semanal** y **límite semanal con jornadas mezcladas (A5):** sin norma. No fijar 48 para todos.
- **Cadena sobre el 75 % por exceso (A3):** el texto del art. 36.4 (citado en el informe) dice "adicional"; el art. 50 (verificado) ordena aplicar sucesivamente "varios recargos". Es razonable, no está cerrado.
- **Traslados (A2):** verifiqué que la Ley 28 reescribe el art. 46 sin reglas de traslado ni puente y que no menciona las Leyes 70 ni 118 en el texto extraído. La derogación sigue siendo interpretación.
- **Factor 2,50 y cadena:** el art. 49 dice que el 150 % "incluye la remuneración del día de descanso". Con la cadena del art. 50, ese componente también multiplicaría las extras (2,50 × 1,25). Debe añadirse a A1 y A3 antes de calcular dinero.
- **Día libre más contrato inferior a 48 h:** quien trabaja 40 h de lunes a viernes y va el sábado puede activar a la vez el art. 49 (50 o 75 %) y la extra por límite contractual (art. 33). El informe lo deja ambiguo; la clasificación debe mostrar ambas etiquetas.
- **MITRADEL:** no se leyó ninguna página oficial; no usar prensa como valor por defecto.

### 3.3 Casos de prueba recalculados

| Caso | Aritmética | Observación |
|---|---|---|
| PA T1 | 10,50 correcto | - |
| PA T2 | 17,25 correcto; aditivo 16,50 correcto | Si se clasifica por horas reales: 3 h nocturnas, mixta, máximo 7,5 h. Con la prioridad propuesta: 7,5 + 3 × 1,50 + 2,5 × 2,625 = **18,5625** |
| PA T3 | 10,50 correcto | Por horas reales sería nocturna (5 h), con extra desde las 20:30: 7 + 2,5 × 1,75 = **11,375** |
| PA T4 | 9,625 correcto | 06:00-07:00 al 1,75 depende de la prioridad propuesta |
| PA T5 | 16,125 correcto | - |
| PA T6 | 36,5625 correcto | Con tesis aditiva solo en el exceso: **35,625** |
| PA T7 | 20 + 12 correcto | No cubre feriado en descanso distinto del domingo ni feriado no trabajado |
| PA T8 | 51,00 y 44 h correcto | Depende de A3 y del orden cronológico |
| PA T9 | 51,75 correcto | **No prueba la regla semanal:** nunca se activa sola. Falta un caso, por ejemplo 7 días de hasta 8 h, o turnos con contrato inferior, y decidir antes A9 |
| CO 1 | 8,35; 9,05; 15,45 correctos | - |
| CO 2 | 11,00 correcto | - |
| CO 3 | 15,80 y 16,60 correctos | Dependen de P1 y de la suma |
| CO 4 | 15,85 correcto | Depende de P2, P3 y la suma; el caso aísla "sin exceso semanal" |
| CO 5 | 20; 21; 11 correctos | 9 de julio: ver traslado arriba |
| CO 6 | 44,00 y 44,50 correctos | **Premisa confusa:** dice que el horario es 9+9+9+9+8 y a la vez que el acuerdo se ajustó a 42. Si se ajustó, el viernes pactado sería de 6 h y la extra sería diaria sobre lo pactado, no semanal. Separar en dos casos |
| CO borde "domingo que coincide con festivo" | **Ejemplo erróneo** | 2027-08-15 es domingo y el festivo está el 16: **no coinciden**. El resultado descrito es válido, pero no prueba la coincidencia. Una coincidencia real: **2030-12-08** (domingo); un solo recargo |
| CO borde julio 2026 | Correcto (5, 12, 19 son domingos) | Añadir trabajo en los festivos 13 y 20 para probar el contador separado |

**Fechas:** recalculé la Pascua, las 19 fechas colombianas de 2026 y 2027 (aplicando el traslado también al 9 de julio) y Carnaval y Viernes Santo de Panamá. Coinciden.

**Pruebas que faltan en ambos:** turno sin salida; varias sesiones y pausa marcada en un día; turno de domingo a lunes; cambio de regla en mitad de semana (2026-07-15) y de turno (medianoche del 2025-12-24 al 25); traslado entre sucursales o países; marca manual o editada; marca con validación fallida; descanso distinto del domingo; novedad que cambia el horario.

---

## 4. Preguntas abiertas: valor por defecto y riesgo

**Regla general:** ante la duda, **no ocultar tiempo**; mostrar la etiqueta y marcar "revisar". Ningún valor por defecto es "legalmente confirmado". Toda política lleva vigencia, autor y aparece al pie del informe. Una empresa no puede configurar por debajo de un mínimo legal verificado.

**Riesgo:** clasificar horas (hechos de reloj y calendario) es más seguro, pero **no está libre de interpretación**: decidir qué es "extra" también es jurídico. Calcular dinero es de riesgo alto.

| Pregunta | País | Valor por defecto recomendado | Riesgo si es erróneo |
|---|---|---|---|
| Descanso o festivo y umbral semanal (A9, P1, P7) | Ambos | Contar todas las horas trabajadas para detectar el exceso semanal y marcar las afectadas "extra a confirmar"; subtotal separado. Opción para excluirlas | Alto. Incluir puede inflar extras; excluir puede ocultarlas. En descanso sin horario, no asumir 8 h ordinarias en silencio |
| Festivo no trabajado reduce el umbral | Ambos | No reducir automáticamente; alertar la semana | Alto: posible subconteo |
| Cruce de medianoche | Ambos | Etiquetas por hora civil; límites por día de inicio | Medio |
| Inicio de semana | Ambos | Lunes, configurable | Medio: cambia la extra semanal |
| Extra antes del turno | Ambos | Contar, categoría por reloj, "por aprobar" | Medio: llegar temprano puede inflar |
| Extra no autorizada | Ambos | "Detectada" y "aprobada" separadas; nunca borrar | Alto si se oculta |
| Redondeo | Ambos | Ninguno; minutos | Bajo para horas; genera minutos sueltos de extra |
| Tolerancia para extra | Ambos | 0. Un umbral solo ordena la vista, no borra minutos | Medio |
| Sin descanso marcado | Ambos | Descontar la pausa pactada si la empresa lo activa y la sesión la cubre; marcar "supuesta". Sin pausa configurada, no descontar | Alto en ambos sentidos |
| Compensar déficit con extra | Ambos | **Nunca** automático | Alto |
| Exceso sobre el tope | Ambos | Registrar todo y alertar | Alto si se recorta |
| Fecha de cambio del máximo (15 o 16) | CO | 15 | Bajo y solo histórico |
| Semana en que cambia el máximo | CO | Límite vigente **al terminar** la semana (el menor) y alerta. Es decisión de producto | Medio |
| Extra diaria frente a distribución variable | CO | Referencia: horario pactado del día; sin horario, 8 h y revisión | Alto: depende del tipo de acuerdo |
| Jornada flexible, menos de 4 h, promedio | CO | Semana individual; alertar días fuera de 4-9 | Medio |
| Arts. 164, 165, 166 y 6x36 | CO | No soportados: "revisión manual" | Alto si se tratan como estándar |
| Traslado del 9 de julio | CO | Cargar en lunes, editable, con nota | Medio |
| Tipo de jornada (A4) | PA | Turno programado; sin turno, primer tramo y revisión; alerta si lo trabajado cambiaría el tipo | Alto: cambia límites y categorías |
| Descanso y umbral de 3 h | PA | Excluir descanso no remunerado | Medio |
| Semana mixta (A5) | PA | Marcar exceso diario; en semana con un solo tipo, aplicar su máximo; si hay mezcla, no decidir: alertar sobre 42 y dejar en revisión | Alto |
| Semana comprimida | PA | Aplicar máximo diario literal | Medio: puede sobreestimar si existe una figura válida |
| Prioridad 25 / 50 / 75 | PA | La propuesta del informe; guardar los hechos para recalcular | Alto en dinero, bajo en horas |
| Traslados y puentes (A2) | PA | Desactivados; carga manual con referencia | Alto en las fechas afectadas |
| Feriado en domingo o en descanso | PA | Crear sustituto del lunes (domingo); para otro descanso, alerta de compensatorio sin asignar fecha | Medio |
| Cuántos compensatorios (A8, A10) | PA | Listar causas y fechas; no calcular saldo en días | Medio |
| Trabajador excluido o especial | Ambos | Mostrar horas, sin extras automáticas, "revisión". La exclusión exige sustento y vigencia; nunca por nombre de cargo. En Colombia, conservar etiquetas de noche y descanso | Alto |
| Menores y embarazo | Ambos | Fuera de v1; avisar que el informe no valida sus límites | Alto |
| Acumulación, base salarial, `D` o `1 + D`, divisor, equivalencia | Ambos | **No calcular** | Muy alto |

### 4.1 Alcance de la versión 1

**Calcula:**

- Sesiones, incluidas las nocturnas; descansos; horas trabajadas.
- Ordinarias y extras **detectadas**, con motivo (diario, semanal, antes del turno) y estado de confirmación.
- Etiquetas de noche, descanso semanal, festivo o feriado y sustituto, y sus cruces.
- Alertas de topes, sesiones incompletas, descansos supuestos y semanas en revisión.
- Déficit frente al horario, informativo y **sin restarlo** de las extras. Excluye ausencias justificadas.
- En Colombia, contador mensual de descansos trabajados (informativo, provisional hasta cerrar el mes, consultando el mes completo aunque la vista sea semanal).
- Lista de descansos compensatorios por revisar.
- Exportación a Excel y PDF con versión de reglas y aviso legal.

**No calcula:** dinero, factores, "unidades", valor de hora, equivalencia panameña, liquidación, saldo automático de compensatorios, banco de horas ni "deuda" neta.

Las columnas de unidades de los casos de prueba quedan como pruebas de v2. En v1 se prueban **minutos y etiquetas**.

---

## 5. Cambios mínimos de datos

### 5.1 Requisito previo, sin tablas nuevas

Permitir cerrar una entrada abierta del día anterior en las dos rutas y en `decideAttendanceMarkType`, usando la duración máxima de sesión. Una entrada vencida queda sin cerrar y permite una nueva. Mantener la protección contra doble marca. Construir el emparejador de sesiones y revisar después el impacto en los informes HR actuales.

Definir qué marcas computan según `validationStatus` (propuesta: solo `SUCCESS` o corregidas manualmente; el resto se lista para revisión).

### 5.2 Esquema

| Cambio | Campos sugeridos | Motivo |
|---|---|---|
| `Holiday` (nuevo) | `companyId?`, `branchId?`, `countryCode`, `date` (`@db.Date`), `name`, `kind` (`HOLIDAY`, `NATIONAL_MOURNING`, `LOCAL_MOURNING`, `SUBSTITUTE_REST`, `COMPANY`), `action` (`ADD`, `REMOVE`), `sourceRef?`, auditoría | Calendario marcable |
| `Branch` | `countryCode` confirmado para el informe (sigue opcional hasta hacer la migración) | País por sucursal |
| `Shift` | `breakStart?`, `breakEnd?`, `breakPaid` (una pausa; varias pausas se resuelven con marcas) | Descansos |
| `EmployeeShift` | `restWeekday` (domingo por defecto), `restDayAgreementRef?` | Descanso semanal con vigencia |
| `EmployeeLaborProfile` (nuevo) | `employeeId`, `validFrom`, `validTo?`, `regime` (`STANDARD`, `FLEXIBLE`, `EXCLUDED`, `MANUAL_REVIEW`), `weeklyMinutesAgreed?`, `supportRef?` | Excepciones y jornada pactada |
| `CompanyLaborPolicy` (nuevo) | `companyId`, `countryCode`, `validFrom`, `settings` (JSON validado con Zod), autor | Valores de la sección 4 |

**Calendario, reglas de gestión:**

- La plataforma carga el calendario nacional por país y año (2026-2027) como filas con `companyId` nulo; solo `SAAS_SUPER_ADMIN` las edita.
- La empresa **agrega** días propios (por empresa o sucursal), que se muestran como "de empresa" y no como legales. Quitar un festivo legal no debe ser una acción libre de la empresa; reservar `REMOVE` a la plataforma.
- Changuinola: en v1, una fila de plataforma no puede apuntar a "un distrito". Cargar el 8 de julio por sucursal, con confirmación. No crear un catálogo geográfico.
- Fechas almacenadas como día calendario, sin hora.
- Avisar cuando falte el calendario de un año; no asumir que no hay festivos.
- Toda consulta de festivos, perfiles y políticas filtra por empresa (más las filas de plataforma). El supervisor solo gestiona su sucursal.
- En Panamá, el lunes sustituto se genera como fila `SUBSTITUTE_REST` revisable.

**Ventanas nocturnas, límites y topes:** guardarlos **en código**, como paquetes tipados por país con `validFrom` y fuente, probados y versionados. No crear en v1 un editor ni tablas de ventanas, límites o factores. La empresa solo registra lo pactado (horario, límite inferior, políticas). Esto simplifica la sección 15 de ambos informes: la aprobación y el historial de las reglas legales quedan en el control de versiones.

**Reproducibilidad:** `Shift` no tiene versiones. Editar un turno hoy **cambia informes pasados**, y borrar una marca es físico (queda en auditoría). En v1, rotular el informe "preliminar, recalculado el [fecha]". Antes de usarlo como soporte de pago, añadir `WorkWeekClose` (entradas y resultado congelados, versión de reglas, quién cerró y reapertura auditada).

**Orden de entrega:** (1) sesiones nocturnas; (2) país, descansos y descanso semanal; (3) calendario; (4) motor en minutos y etiquetas; (5) informe y exportación; después, aprobación y cierre; el dinero, solo con validación legal y contable.

---

## 6. Decisiones del dueño del producto

El dueño decide el comportamiento del producto; **no** puede decidir qué dice la ley.

1. **"Saber si le deben horas":** ¿quién debe a quién? ¿Horas que el empleado trabajó de más, horas que dejó de trabajar o ambas? *Recomendación:* ambas por separado, sin restarlas.
2. **¿La primera versión muestra solo horas, sin dinero ni porcentajes?** *Recomendación:* sí.
3. **¿Las extras cuentan solas o alguien debe aprobarlas?** *Recomendación:* v1 las muestra como "detectadas"; la aprobación llega después y nunca borra tiempo.
4. **Si nadie marca el almuerzo, ¿se descuenta la pausa pactada?** *Recomendación:* solo si la empresa lo activa, y se indica en el informe.
5. **¿Habrá turnos que cruzan medianoche y cuál es la duración máxima antes de pedir revisión?** *Recomendación:* soportarlos desde el inicio; 16 h.
6. **¿Qué clientes y turnos primero?** (Colombia, Panamá o ambos; turnos fijos, rotativos, flexibles, vigilancia, salud). *Recomendación:* adultos con régimen estándar; el resto, revisión manual.
7. **¿Quién mantiene los festivos cada año y puede la empresa añadir días propios?** *Recomendación:* la plataforma mantiene los legales; la empresa solo añade.
8. **¿El empleador usará el informe como soporte de pago o de inspección?** Si es así, hacen falta cierre de semana, historial y revisión legal antes de lanzar.
9. **¿Quién valida con un abogado y un contador de cada país, y antes de qué fase?** *Recomendación:* antes de publicar la clasificación de extras como definitiva; obligatorio antes del dinero.

---

## 7. Lo que falta contemplar

- **Marcas de pausa:** `AttendanceType` solo tiene entrada y salida. Se pueden usar varios pares, pero el kiosco, la ventana anti-duplicados y el motor actual no distinguen pausa de fin de jornada.
- **Olvidos de marcación:** pantalla de corrección con motivo. Hoy se puede editar la hora y borrar; hay que revisar cómo se agrega una salida olvidada.
- **Turnos rotativos y descansos variables:** un patrón semanal con un descanso fijo no cubre rotaciones. Quizá se necesite programación por fecha en otra fase.
- **Día de turno vacío:** no distinguir hoy entre "descanso semanal", "día libre de semana corta" y "sin turno". En Panamá tienen reglas distintas.
- **Novedades:** vacaciones, incapacidad y compensatorio disfrutado deben verse en la semana. `countsAsAbsence` no distingue un compensatorio de otros permisos.
- **Trabajo en dos sucursales el mismo día:** consolidar por empleado, no por sede.
- **Fines de periodo:** el contador mensual y la semana pueden cruzar mes o año; cargar datos más allá del rango visible.
- **Consistencia:** dashboard, HR, API v1 y MCP deben usar el mismo emparejador, o mostrarán horas distintas.
- **Vista del empleado:** posibilidad de entregarle su relación de horas (en Colombia, el art. 162.2 verificado obliga a entregarla si la pide, con precisión diurna o nocturna, actividad y soporte de pago). El informe debe permitir registrar la actividad y, más adelante, la referencia de pago. El soporte de pago no está en v1: no presentar el informe como cumplimiento completo.
- **Registro de Panamá:** el informe de horas no sustituye el registro completo del art. 128.11 ni la planilla.
- **Retención y privacidad:** definir conservación antes de permitir borrados definitivos; no ampliar datos personales sin necesidad.
- **Aviso visible:** "Clasificación informativa; no es liquidación ni concepto legal".
- **Vigilancia normativa:** responsable y revisión periódica; Colombia cambia el recargo el 2027-07-01.
