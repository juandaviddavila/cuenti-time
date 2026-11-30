# Informe semanal de horas: criterios de RR.HH. y aceptación

**Fecha:** 2026-11-30. **Base:** `informe-semanal.md` y `arbitraje.md`, con consultas puntuales a `panama.md` y `colombia.md`.
**Rol:** quien usará el informe cada semana y aceptará o rechazará la entrega.
**No es un dictamen legal.** No se ejecutó la aplicación. Los hallazgos de código (P1-P12) vienen del diseño y no los volví a comprobar.
Si este documento contradice a `informe-semanal.md` en **presentación, textos o alcance de entrega**, propongo que rija este. Las reglas de cálculo (S1-S17) se mantienen, salvo que el dueño decida otra cosa (sección 6).

---

## 1. Veredicto sobre el diseño

**Apruebo la base:** solo horas, extras y faltantes sin compensarse, explicación por tramos, país por sucursal, no inventar salidas ni festivos y corregir primero la captura.

### 1.1 Cambios obligatorios

| # | Cambio | Por qué |
|---|---|---|
| C1 | **Por defecto se ve cuántas extras fueron diurnas y cuántas nocturnas.** Además, cada columna de nocturnas, festivo/feriado y descanso muestra cuántas de esas horas fueron extra. | Es la pregunta del usuario. Con "Nocturnas" sobre el total y el cruce escondido, no se sabe cuántas **extras** fueron nocturnas o en festivo. |
| C2 | **La matriz de 16 celdas no se muestra en pantalla.** "Ver desglose" muestra una lista solo con las combinaciones distintas de cero. Las 16 van en el Excel. | En el ejemplo del diseño, la mayoría son cero. La matriz sirve para conciliar, no para el trabajo diario. |
| C3 | "Faltantes" pasa a **"Horario sin cubrir"**. Si ese día hubo tiempo fuera de la franja, el detalle lo explica. | Con S10 puede verse: programadas 8:00, trabajadas 8:00, faltante 1:00. Sin explicación parece un error. |
| C4 | Las extras **antes del turno** se muestran aparte en el desglose y con distintivo. | Sin tolerancia (S6, S8), llegar 7 minutos antes cinco días suma 0:35 de extra. No se borra, pero debe verse de dónde sale. |
| C5 | Aviso visible cuando se acumulan extras por **almuerzo no marcado**: "N jornadas sin pausa marcada ni descontada; las extras pueden estar infladas". | Con la política apagada (AT14), cada día así genera 1:00 extra. |
| C6 | "Sobre tope" no es columna principal: va como distintivo bajo Extras y como filtro. | Es un control sobre parte de las extras, no otro tipo de hora. |
| C7 | Los códigos técnicos (`SIN_SALIDA`, etc.) nunca se muestran. Cada alerta dice qué pasa y qué hacer. | RR.HH. necesita una tarea, no un código. |
| C8 | Una jornada con marcas pendientes **no calcula Horario sin cubrir**: muestra "Pendiente". La fila semanal suma solo los días resueltos y lo indica. | S11 no excluye este caso. Con S10, olvidar la salida mostraría el día entero sin cubrir, como si la persona no hubiera trabajado. Cambia S11. |

### 1.2 Una asimetría que el dueño debe conocer

Turno 08-17 con pausa 12-13 y jornada de 8:00. En los dos casos se trabajan 8:00.

| Caso | Marcas | Extra | Horario sin cubrir |
|---|---|---:|---:|
| Llega tarde y sale tarde (S10) | 09-12, 13-18 | 0:00 | 1:00 |
| Llega temprano y sale temprano (S8) | 07-12, 13-16 | **1:00** | 1:00 |

El segundo caso se deduce de S8 y S10; no está en las pruebas del diseño. S8 es una propuesta sin norma (`arbitraje.md` §3.2 y §4). No la cambio, pero no la acepto sin decisión expresa (decisión D2).

Otra consecuencia: si alguien cambia de día (trabaja un día no programado en lugar de uno programado), el programado aparece sin cubrir. Hasta que exista "cambio de turno", se debe corregir la programación o dejar una novedad. No se compensa en silencio.

### 1.3 Qué se ve siempre y qué se pide

| Siempre | Al pedirlo | Solo en Excel |
|---|---|---|
| Estado, Trabajadas, Ordinarias, Extras (diurnas y nocturnas), Nocturnas, Festivo/feriado, Descanso, Horario sin cubrir, Revisar | Motivo de extra, lista de cruces, tramos, Programadas, detalle de tope, descanso supuesto, contador mensual (CO), compensatorios por revisar, versión de reglas | 16 celdas, minutos numéricos, tramos de todos los empleados |

### 1.4 Textos

| Concepto | Panamá | Colombia | Vista mixta |
|---|---|---|---|
| Día del calendario | **Feriado** | **Festivo** | Festivo / feriado |
| Columna | En feriado | En festivo | En festivo / feriado |
| Duelo | "Duelo nacional" o "Duelo local", con su nombre; suma en En feriado | No aplica | Igual que Panamá |
| Lunes habilitado | "Descanso sustituto" (nunca "feriado") | No aplica | Descanso sustituto |

| En el diseño | En pantalla | Ayuda |
|---|---|---|
| Extras detectadas | **Extras por confirmar** | "Calculadas con las marcas y el horario. Nadie las ha aprobado." |
| Faltantes | **Horario sin cubrir** | "Tiempo del horario sin trabajo marcado. No se resta de las extras." |
| En descanso | **En día de descanso** | "Descanso semanal asignado; no siempre es domingo." |
| Sobre tope | **Supera el límite de extras** | "Las horas se cuentan completas." |
| Parcial | **Incompleto** | "Faltan marcas. Los totales pueden cambiar." |
| En revisión | **Revisar regla** | "Un caso necesita decisión de una persona." |
| Sin reglas | **Sin país confirmado** o **País sin reglas** | "Solo se muestran horas trabajadas." |
| Tramos | **Cómo se calculó** | - |

Prohibido: "te deben", "debe horas", "saldo", "a pagar" y "deuda". También está prohibido restar una columna de otra.

---

## 2. Pantallas definitivas

Los datos son ficticios. Duraciones en `h:mm`. Esta es la versión completa (Fase 5); las fases anteriores muestran solo las columnas que ya calculan. **Una columna no disponible no se muestra**; una no calculable para una fila muestra "—", nunca 0:00.

### 2.1 Resumen semanal

Columnas, en orden:

| # | Grupo | Columna | Contenido |
|---:|---|---|---|
| 1 | - | Empleado | Nombre; debajo, documento y sucursal; "incluye otra sede" si aplica. Fija al desplazar |
| 2 | - | Estado | Completo, Incompleto, Revisar regla, En curso, Sin país |
| 3 | Total | **Trabajadas** | T |
| 4 | Reparto (suma el total) | Ordinarias | O |
| 5 | Reparto | **Extras por confirmar** | E; distintivo "x:xx supera límite" |
| 6 | Las extras fueron | Diurnas | 6 + 7 = 5 |
| 7 | Las extras fueron | Nocturnas | |
| 8 | De lo trabajado (no sumar) | Nocturnas | Total; segunda línea "extra x:xx" |
| 9 | De lo trabajado | En festivo | Igual |
| 10 | De lo trabajado | En descanso | Igual |
| 11 | Aparte | **Horario sin cubrir** | Fuera de las trabajadas |
| 12 | - | Revisar | Número de asuntos; abre la lista |

Si un empleado tiene más de un estado, se muestra el primero de: Sin país, Incompleto, Revisar regla, En curso, Completo. Los demás aparecen en Revisar. Orden por defecto: Incompletos primero y luego por nombre.

```text
Horas de la semana                                  [< 16-22 nov 2026 >]  [Excel] [PDF]
[Sucursal v] [Empleado v] [País v] [Estado v] [Más filtros]
! 1 empleado con marcas incompletas: sus totales pueden cambiar.            [Revisar]

 Trabajadas 93:00 | Ordinarias 82:00 | Extras por confirmar 11:00 | Sin cubrir 1:00 + pendiente | Incompletos 1
 (total incompleto: 1 sesión pendiente)

                          |       | REPARTO     | LAS EXTRAS FUERON | DE LO TRABAJADO (no sumar)  |
Empleado     Estado  Trab.| Ord.   Extras*      | Diurnas  Noct.    | Noct.    Festivo   Descanso | Sin cubrir  Revisar
Empleado B   Incompl 40:00| 40:00   0:00        |  0:00    0:00     |  0:00     8:00       0:00   |  0:00 +pend.  1
                          |                     |                   |          ext 0:00           |
Empleado A   Complet 53:00| 42:00  11:00        |  4:00    7:00     |  8:00     8:00       5:00   |    1:00       3
                          |        5:00 >límite |                   | ext 7:00  ext 0:00  ext 4:00|
----------------------------------------------------------------------------------------------------
TOTAL (2)                93:00| 82:00  11:00    |  4:00    7:00     |  8:00    16:00       5:00   | 1:00 +pend.

* Por confirmar: nadie las ha aprobado.
Una misma hora puede ser extra, nocturna y en festivo a la vez. Las columnas "De lo trabajado" no se suman.
Informe preliminar, recalculado el [fecha y hora]. Clasificación informativa; no es liquidación ni concepto legal.
```

Al abrir la fila del Empleado A:

```text
En qué se reparten las 11:00 extra                Por qué son extra
  Diurna, día hábil ................ 2:00          Exceso diario ....... 9:00
  Nocturna, día hábil .............. 5:00          Exceso semanal ...... 2:00  (criterio por confirmar)
  Diurna, día de descanso .......... 2:00          Antes del turno ..... 0:00
  Nocturna, día de descanso ........ 2:00
Programadas 42:00 · Descansos trabajados en el mes: 1 (provisional) · Compensatorio por revisar: dom 22
[Ver detalle por día]
```

### 2.2 Detalle diario

Columnas, en orden: Día (distintivos de festivo/feriado, descanso o sustituto) · Horario · Marcas y sede · Trabajadas · Ordinarias · Extras (diurnas / nocturnas) · Nocturnas · En festivo · En descanso · Horario sin cubrir · Observaciones y acción.

Salen los siete días, también los que no tienen marcas. Un día vacío dice "Sin marcas", "Descanso", el nombre de la novedad o "Sin horario".

```text
Empleado A · Colombia · 16-22 nov 2026 · Completo                          [PDF individual]
Día          Horario      Marcas (sede)        Trab.  Ord.  Extras (D/N)   Noct. Fest. Desc. Sin cubrir
Lun 16 [FES] 08-17 p12-13 08:00-12:00 (S1)     8:00   8:00  0:00           0:00  8:00  0:00  0:00
                          13:00-17:00 (S1)
Mar 17       08-17 p12-13 08-12, 13-20 (S1)   11:00   8:00  3:00 (2/1)     1:00  0:00  0:00  0:00
Mié 18       08-17 p12-13 08-12, 13-16 (S1)    7:00   7:00  0:00           0:00  0:00  0:00  1:00
Jue 19       08-17 p12-13 08-12, 13-17 (S1)    8:00   8:00  0:00           0:00  0:00  0:00  0:00
Vie 20       08-17 p12-13 08-12, 13-17 (S1)    8:00   8:00  0:00           0:00  0:00  0:00  0:00
Sáb 21       18-20        18:00-02:00 +1 (S1)  8:00   2:00  6:00 (0/6)     7:00  0:00  2:00  0:00
             Incluye 2:00 del domingo 22 (descanso)
Dom 22 [DES] Sin horario  10:00-13:00 (S1)     3:00   1:00  2:00 (2/0)     0:00  0:00  3:00  0:00
             Trabajo en descanso sin horario: revisar
SEMANA                                        53:00  42:00 11:00 (4/7)     8:00  8:00  5:00  1:00
```

Al tocar el martes ("Cómo se calculó"):

```text
Desde  Hasta  Dur.  Clase      Horario   Día    Motivo
08:00  12:00  4:00  Ordinaria  Diurna    Hábil  -
13:00  17:00  4:00  Ordinaria  Diurna    Hábil  -
17:00  19:00  2:00  Extra      Diurna    Hábil  Exceso diario
19:00  20:00  1:00  Extra      Nocturna  Hábil  Exceso diario · supera el límite
Marcas originales: 4 · Correcciones: ninguna                              [Corregir marcas]
```

Ejemplo de explicación de S10: "Sin cubrir 1:00 (08:00-09:00). Trabajó 1:00 después del turno; cuenta como ordinaria porque no superó la jornada diaria."

**Móvil:** una tarjeta por empleado: estado, Trabajadas, Ordinarias, Extras ("diurnas x · nocturnas y"), Horario sin cubrir y "De lo trabajado". Sin tabla ancha y sin depender del color.

**Quién ve qué (propuesta de producto):** el administrador ve y corrige toda su empresa. El supervisor ve a las personas de su sucursal, con la semana completa para poder explicar el total, y las marcas de otra sede en solo lectura. El visor de informes solo consulta y exporta. El registrador facial no ve el informe.

**PDF individual:** encabezado (empresa, persona, documento, semana, estado), detalle diario, desglose de extras, pendientes, correcciones, fecha de cálculo y aviso. Puede llevar líneas de "Revisado por" y "Recibido por". La firma no convierte el informe en soporte de pago ni prueba que cumpla un requisito legal.

---

## 3. Lo que falta

### 3.1 Imprescindible

| # | Qué | Cuándo |
|---|---|---|
| M1 | Agregar una marca olvidada, con motivo obligatorio, autor y fecha (P9) | Con la primera entrega |
| M2 | Al editar o anular, conservar el valor original y verlo desde el informe. La anulación no debe borrar la evidencia; P12 indica borrado físico | Con la primera entrega |
| M3 | Bandeja "Por revisar" de la semana, con enlace al día y, al volver, los mismos filtros | Fase 1 |
| M4 | Explicación de cada número (tramos) y de cada "Horario sin cubrir" | Fase 4 |
| M5 | Novedades visibles en el día (vacaciones, incapacidad, permiso, compensatorio), también si no justifican la ausencia | Fase 4 |
| M6 | Saber a quién le falta configuración: país, turno, descanso o pausa. Un listado, antes de confiar en las extras | Fases 2 a 4 |
| M7 | Aviso de calendario del año siguiente sin cargar, desde octubre (fecha de producto, no legal) | Fase 3 |
| M8 | Excel igual a la pantalla, con minutos numéricos | Desde Fase 1 |
| M9 | PDF individual por persona, para revisar la semana con ella. En Colombia existe una obligación de entregar la relación de horas extras si el trabajador la pide, **junto con el soporte de pago** (`colombia.md` §11); este PDF solo no la cubre | Fase 5 |

### 3.2 Para después (en este orden)

1. Aprobación de extras.
2. Cierre de semana con copia congelada y reapertura auditada.
3. Vista por quincena o rango, sin cambiar la clasificación semanal (confirmar antes los periodos de pago de los clientes).
4. Registro de "pagada" o "compensada", con fecha y referencia. Requiere el cierre.
5. Cambio de turno y programación por fecha (rotativos).
6. Solicitud de corrección desde el empleado y consulta de sus horas.
7. Envío semanal de pendientes al supervisor.
8. Impedir que alguien corrija o apruebe sus propias marcas sin segunda revisión.

**No construir ahora:** dinero, banco de horas, editor de reglas legales, turnos de 24 horas ni flujos de firma electrónica.

### 3.3 Por qué no mostrar dinero

Los informes dejan abiertas la combinación de recargos, la base de pago (factor total o adicional), la prioridad de recargos en Panamá y varias reglas de descanso en Colombia. No hay datos de pagos ni cierre, y editar un turno cambia semanas pasadas. Una cifra de dinero se usaría como liquidación aunque llevara un aviso. El riesgo es pagar de menos o de más y generar reclamos. **No propongo ninguna excepción.**

Las horas tampoco están libres de interpretación: decidir qué es "extra" también es una cuestión jurídica (`arbitraje.md` §4). Por eso se muestran "por confirmar".

---

## 4. Flujos de trabajo

### 4.1 Cerrar una semana

**Mientras no exista cierre en el sistema** (es una revisión, no un cierre):

1. Abrir la última semana completa. Esperar a que no haya turnos en curso, incluido el del domingo en la noche.
2. Resolver los Incompletos (4.2).
3. Revisar Revisar regla, sin país, sin turno y calendario faltante.
4. Revisar extras: antes del turno, sobre el límite, en descanso o festivo y almuerzos no marcados.
5. Revisar Horario sin cubrir contra las novedades.
6. Exportar Excel y PDF. Guardarlos fuera del sistema con la fecha de cálculo y quién revisó.
7. Si algo cambia después, exportar de nuevo y conservar ambas versiones con la causa.

La pantalla **no** dirá "cerrada" ni "aprobada".

**Con cierre (después):** no se cierra con Incompletos sin una excepción justificada; se congelan entradas, resultado y versión de reglas; reabrir exige permiso y motivo; las versiones anteriores se conservan.

### 4.2 Corregir una marca olvidada

1. Desde la alerta, abrir el día. Ver las marcas del día y las cercanas, incluido el siguiente.
2. Confirmar la hora real con un soporte (supervisor, empleado u otro registro). **El turno no es prueba de la hora de salida**: el sistema no la rellena como si fuera un hecho.
3. Agregar entrada o salida: fecha, hora, sucursal y motivo.
4. El sistema rechaza horas futuras, solapes y secuencias imposibles, y explica por qué.
5. La marca queda como "Manual", con autor, momento y motivo.
6. El informe se recalcula y muestra el resultado.

### 4.3 Aprobar extras

**Primera versión:** no hay aprobación en el sistema. El responsable revisa y, si la empresa lo requiere, anota su decisión fuera (en la exportación). Todo sigue "por confirmar" en pantalla. No se corrigen ni borran marcas para eliminar extras no deseadas.

**Después:** decisión por jornada y empleado, con estados Por confirmar, Reconocida y No reconocida; motivo obligatorio para No reconocida; permite reconocer una parte, indicando los tramos. Las horas trabajadas y detectadas **no cambian**. Si cambia una marca, la decisión vuelve a Por confirmar. "No reconocida" no significa que no deba pagarse: los informes no verificaron cómo tratar extras no autorizadas, y eso requiere validación legal.

### 4.4 Mantener festivos y feriados

1. La plataforma carga el año por país, cita la fuente, otra persona lo revisa (recomendación) y lo publica. Hace falta un responsable con nombre.
2. La precarga 2026-2027 es **calculada**, no tomada de un calendario oficial. Contrastarla antes de producción, con atención al 9 de julio (CO), duelos, sustitutos, traslados y el 8 de julio (Changuinola).
3. La empresa agrega días propios por empresa o sucursal y asigna el feriado local donde corresponda. No quita días legales.
4. Antes de guardar un cambio en una fecha pasada, la pantalla indica qué fechas se recalculan.
5. Si el gobierno cambia o agrega un día, la plataforma lo registra con referencia y avisa a las empresas afectadas.
6. Un año sin publicar muestra "Calendario sin cargar", nunca cero festivos.

Un "día propio de empresa" necesita en la pantalla el rótulo "de empresa". **Supuesto a decidir:** si sus horas suman en la columna En festivo/feriado. Recomiendo mostrarlas aparte como "Día de empresa" y no mezclarlas con las legales (D6).

---

## 5. Lista de aceptación

Cada punto es **Pasa** o **Falla**. Una fase se acepta solo si pasan sus puntos y los anteriores. Un fallo de cálculo, de aislamiento entre empresas o de pérdida de marcas bloquea la entrega. Los AT son los de `informe-semanal.md` §5. Si el dueño cambia un supuesto, se actualizan los casos antes de probar. Para aceptar, quiero ver el resultado de las pruebas y una demostración en pantalla con datos ficticios.

### Fase 0: captura

1. Un turno de mar 22:00 a mié 06:00 acepta la salida en panel y API v1 (AT03).
2. Kiosco y registro facial proponen salida a las 06:00 con la entrada abierta del día anterior (AT03b).
3. A las 16:00 se cierra la sesión; a las 16:01 se propone entrada y la anterior queda incompleta (AT03c).
4. El anti-duplicados sigue funcionando, también al cruzar medianoche.
5. Una salida con hora retroactiva se valida contra la marca anterior y la posterior; no genera tiempos negativos.
6. No se inventa ni se cierra automáticamente ninguna marca.
7. Hay un ejecutor de pruebas y pasan las del emparejador.

### Fase 1: horas trabajadas y corrección (incluye 1b)

8. AT01, AT02, AT05 a AT08 y la parte de Fase 1 de AT09 dan las trabajadas esperadas. En AT01 el almuerzo marcado no suma.
9. Salen los siete días y cada total semanal es la suma de sus jornadas.
10. La pantalla dice "Horas trabajadas de la semana" y no promete extras, nocturnas ni festivos; esas columnas no aparecen.
11. Un empleado con pendientes aparece Incompleto y el total general también lo indica. No se estiman horas.
12. Cada alerta está en español claro y lleva al día que hay que corregir.
13. Agrego una salida olvidada y el total cambia; sin motivo no guarda.
14. La marca agregada, editada o anulada muestra autor, fecha, motivo y valor anterior.
15. Se rechazan horas futuras y marcas que generen solapes.
16. Solo computan marcas válidas o corregidas; las demás se listan.
17. Aparecen los inactivos que tienen marcas en la semana.
18. Filtrar por sucursal no cambia el total de un empleado.
19. Una empresa no ve ni modifica datos de otra, tampoco cambiando IDs. El supervisor respeta su alcance.
20. El Excel coincide al minuto con la pantalla, con columnas numéricas, filtros y fecha de cálculo; los textos que empiezan por `=`, `+`, `-` o `@` quedan neutralizados.
21. El resultado no cambia con la zona horaria del servidor o del navegador.
22. En móvil puedo consultar un total y abrir un día sin tabla ancha.

### Fase 2: país, noche y configuración

23. No se guarda un país por defecto al crear ni al editar una sucursal; las existentes piden confirmación.
24. Sin país: solo trabajadas, "—" en lo demás y aviso (AT19).
25. Puedo crear un turno nocturno; informes actuales de tardanza y salida anticipada no generan falsos resultados con él.
26. Los límites nocturnos cumplen la tabla de reglas por país y fecha. Se prueban minutos antes y después de cada límite, y el cambio colombiano del 2025-12-25.
27. Puedo configurar pausa y descanso semanal con vigencia. La pausa supuesta está apagada por defecto y se rotula cuando se aplica.
28. Las reglas se pueden consultar con vigencia, fuente y estado de verificación, sin editor ni recargos.

### Fase 3: calendario

29. Colombia dice "festivo"; Panamá, "feriado"; la vista mixta, "festivo / feriado".
30. Veo 2026 y 2027 con tipo, alcance, origen y fuente. Quien publicó confirma haber contrastado las fechas.
31. El administrador de empresa agrega, edita y quita sus días, pero no los legales, tampoco por la API.
32. AT04 (parte de noche y festivo), AT16, AT17 (sustituto sin contar como feriado), AT18, AT20 y AT21 pasan.
33. Cambiar un día pasado muestra el aviso, queda auditado y recalcula.
34. Las horas de una sesión que cruza medianoche toman el calendario de su fecha real.

### Fase 4: extras y horario sin cubrir (se acepta por país)

35. Colombia: AT04, AT10 a AT14 y AT22 a AT29. Panamá: AT15 a AT17, AT30 a AT32. Común: AT33. Todos al minuto.
36. El caso de la sección 1.2 de este documento da el resultado decidido en D2.
37. Las invariantes I1 a I10 pasan con tolerancia cero.
38. Todas las extras dicen "por confirmar"; no existe saldo, neto ni texto de deuda.
39. Cada extra tiene motivo y tramo; cada horario sin cubrir indica la franja.
40. Un día con marcas pendientes (por ejemplo, entrada sin salida) muestra "Pendiente" y no suma horario sin cubrir. Un día futuro, en curso, festivo/feriado o con ausencia justificada no genera horario sin cubrir.
41. Superar un límite no recorta minutos.
42. Los regímenes no soportados y las semanas mixtas muestran revisión, sin extras inventadas.
43. Los criterios abiertos están rotulados y el aviso de almuerzo no marcado aparece cuando aplica.
44. Antes de presentar la clasificación como definitiva, consta la validación legal del país. Sin ella, se mantiene "preliminar" y "por confirmar".
45. Antes de aceptar existen pruebas escritas para los pendientes del diseño que apliquen al país: cambio de máximo, semana mixta panameña, tope semanal, traslado de sucursal, contador mensual, novedad que cambia horario y régimen excluido o flexible. Lo no decidido queda en revisión.

### Fase 5: informe completo

46. Las columnas respetan el orden y los textos de las secciones 1.4 y 2.
47. El ejemplo de Empleado A da: 53:00 trabajadas, 42:00 ordinarias, 11:00 extra (4:00 diurnas y 7:00 nocturnas), nocturnas 8:00 (7:00 extra), festivo 8:00 (0:00 extra), descanso 5:00 (4:00 extra), sin cubrir 1:00 y 5:00 sobre el límite.
48. Respondo en la fila, sin abrir nada: cuántas extras hubo y cuántas fueron nocturnas; cuántas extras fueron en festivo y en descanso.
49. La matriz no aparece en pantalla; el desglose muestra solo valores distintos de cero y suma las extras.
50. El total general suma las filas incluidas (I11) y los filtros no recortan horas.
51. Pantalla, Excel y PDF coinciden (I12); el Excel incluye las 16 celdas, tramos, alertas, reglas y correcciones.
52. Todas las páginas del PDF llevan encabezado y aviso; el PDF individual tiene datos de una sola persona.
53. No se exportan edad, sexo, fotos, ubicación ni biometría.
54. El uso móvil y las alertas funcionan sin depender del color.
55. Prueba de uso: una persona de RR.HH. sin ayuda contesta en menos de 2 minutos "cuántas extras nocturnas tuvo A" y "por qué", y encuentra una marca pendiente.

### Fases posteriores

56. Consistencia (6): panel, informes HR, API v1, MCP y "presentes hoy" usan las mismas sesiones; un turno nocturno abierto aparece presente. Hasta entonces, las diferencias se rotulan.
57. Aprobación y cierre (7): cumple 4.1 y 4.3; una semana cerrada no cambia al editar turnos, calendario o marcas, y reabrir queda auditado.

---

## 6. Recomendación y decisiones del dueño

### 6.1 Qué construir primero

**Fases 0 + 1 + 1b como una sola entrega de uso** (se pueden programar en cortes separados). Rango del diseño: 950-1.450 líneas, estimación gruesa.

El diseño deja 1b para después según el piloto. No estoy de acuerdo: sin agregar una salida olvidada, una semana queda incompleta y la tentación es forzar los datos.

**Advertencia:** esta entrega responde "cuántas horas trabajó y qué marcas faltan". **No** responde todavía extras, nocturnas ni festivos. El objetivo del usuario se cumple al aceptar la Fase 5. El calendario no es la primera entrega porque, sin buena captura, etiquetaría horas incorrectas.

### 6.2 Decisiones (por importancia)

El dueño decide cómo se comporta el producto, no qué dice la ley.

| # | Pregunta en lenguaje simple | Recomendación | Riesgo o alternativa |
|---|---|---|---|
| D1 | ¿Qué significa "saber si le deben horas"? | Mostrar por separado lo trabajado de más (extras por confirmar) y lo no cubierto del horario. No restarlas ni afirmar quién debe. | Sin registro de pagos o compensatorios no se sabe qué está pendiente. Un saldo neto puede ocultar extras. |
| D2 | S10 y S8: si alguien **mueve** su horario una hora, ¿qué se muestra? | Mantener S10 (tarde: 0 extra, 1:00 sin cubrir), con explicación. Mantener provisionalmente S8 (temprano: 1:00 extra y 1:00 sin cubrir), **visible como "antes del turno, criterio por confirmar"**, y validarlo con abogado de cada país antes de Fase 4. | Contar S8 puede inflar extras. La alternativa, medir solo el exceso del total diario, es más pareja pero puede ocultar extras si la norma o el acuerdo miran el horario. No la adopto sin validación. |
| D3 | ¿La primera versión es solo de horas, sin dinero? | Sí. | Ver 3.3. |
| D4 | ¿El informe se usará para pagar o ante una inspección? | Todavía no: usarlo como apoyo de revisión. Para eso hacen falta cierre, historial de turnos, conservación y validación legal y contable. | Si debe usarse para pagar, la Fase 7 pasa a ser requisito del lanzamiento. |
| D5 | Si nadie marca el almuerzo, ¿se descuenta? | Apagado por defecto; cada empresa decide activarlo y se rotula "descanso supuesto". Pedir la configuración al activar las extras. | Apagado puede inflar; encendido puede ocultar tiempo trabajado. |
| D6 | ¿Quién mantiene el calendario y cómo cuentan los días de empresa? | Plataforma: legales, con responsable nombrado. Empresa: solo agrega los suyos, que se muestran **aparte** de En festivo/feriado y no reducen ni cambian la clasificación legal. | Mezclarlos puede hacer creer que son legales. Esto cambia lo propuesto en el diseño; definir antes de Fase 3 si un día propio exime del horario (mi propuesta: sí, solo si la empresa lo marca como no laborable). |
| D7 | ¿Las extras requieren aprobación? | No en la primera versión; después, sin borrar tiempo. | Si la empresa ya exige aprobar antes de pagar, deberá llevarla fuera. |
| D8 | ¿Habrá turnos nocturnos y qué máximo antes de revisar? | Sí; 16:00 como límite de producto. Turnos de 24 horas fuera. | Si un cliente piloto usa 24 horas, no usarlo para ese grupo. |
| D9 | ¿Con qué país y clientes empezar la Fase 4? | El país del primer cliente piloto, adultos con turno fijo y régimen estándar. No conozco cuál es. | Hacer ambos a la vez duplica la validación. |
| D10 | ¿Quién valida con abogado y contador? | Un responsable con nombre por país; abogado antes de aceptar extras como definitivas; abogado y contador antes de cualquier dinero. | Sin validación, todo sigue preliminar. |
| D11 | ¿El supervisor ve horas hechas en otra sede? | Sí, solo de su personal y en solo lectura. | Alternativa más restrictiva: solo el total con "incluye otra sede", pero no podrá explicarlo. |
