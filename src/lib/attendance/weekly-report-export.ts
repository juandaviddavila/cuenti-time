/** Excel version of the weekly report, built from the same rows as the screen. */
import type * as XlsxModule from "xlsx";
import {
  CORRECTION_ACTION_LABELS,
  MARK_TYPE_LABELS,
  VALIDATION_STATUS_LABELS,
  WEEKLY_STATUS_LABELS,
  formatDuration,
  preliminaryNotice,
  weeklyTotals,
  type ReportDay,
  type ReportMark,
  type WeeklyReport,
} from "@/lib/attendance/weekly-report";
import { formatDateKey } from "@/lib/timezone";

export type SheetCell = string | number;

export interface ReportSheet {
  name: string;
  rows: SheetCell[][];
  /** Index of the header row that gets Excel's column filters. */
  filterRow?: number;
}

/** Text that a spreadsheet could run as a formula is prefixed with a quote. */
export function neutralizeCell(value: SheetCell): SheetCell {
  return typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function describeMark(mark: ReportMark): string {
  const flags = [
    mark.state === "ANNULLED" ? "anulada" : null,
    mark.state === "REJECTED" ? "no válida" : null,
    mark.state === "PENDING" ? "no suma" : null,
    mark.isManual ? "manual" : null,
  ].filter(Boolean);
  const suffix = flags.length ? ` [${flags.join(", ")}]` : "";
  return `${MARK_TYPE_LABELS[mark.type]} ${mark.localDate} ${mark.localTime} (${mark.branchName})${suffix}`;
}

const dayBranches = (day: ReportDay) =>
  Array.from(new Set(day.marks.map((m) => m.branchName))).join(", ");

export function buildWeeklySheets(
  report: WeeklyReport,
  meta: { calculatedAt: string; generatedBy: string; filters: Record<string, string> }
): ReportSheet[] {
  const summary: SheetCell[][] = [[
    "Semana desde", "Semana hasta", "Empleado", "Documento", "Sucursal", "Sedes con marcas",
    "Estado", "Trabajadas (min)", "Trabajadas (h:mm)", "Pendientes", "Calculado el",
  ]];
  const daily: SheetCell[][] = [[
    "Fecha", "Día", "Empleado", "Documento", "Marcas", "Sucursales",
    "Trabajadas (min)", "Trabajadas (h:mm)", "Observaciones",
  ]];
  const totals = weeklyTotals(report.rows);
  const notes: SheetCell[][] = [
    [preliminaryNotice(meta.calculatedAt)],
    ["Calculado el", meta.calculatedAt],
    ["Generado por", meta.generatedBy],
    ["Total trabajadas (min)", totals.workedMinutes],
    ["Empleados con marcas incompletas", totals.incompleteEmployees],
    ["Sesiones pendientes", totals.pendingCount],
    ...Object.entries(meta.filters).map(([name, value]) => [`Filtro: ${name}`, value]),
    [],
  ];
  const header: SheetCell[] = [
    "Tipo", "Empleado", "Documento", "Fecha", "Detalle", "Autor", "Momento", "Motivo", "Valor anterior",
  ];
  const detail: SheetCell[][] = [];

  for (const row of report.rows) {
    summary.push([
      report.weekStart, report.weekEnd, row.name, row.documentNumber, row.branchName,
      row.markBranchNames.join(", "), WEEKLY_STATUS_LABELS[row.status].label,
      row.workedMinutes, formatDuration(row.workedMinutes), row.pendingCount, meta.calculatedAt,
    ]);
    for (const day of row.days) {
      daily.push([
        day.date, formatDateKey(day.date, { weekday: "long" }), row.name, row.documentNumber,
        day.marks.length ? day.marks.map(describeMark).join("; ") : "Sin marcas",
        dayBranches(day), day.workedMinutes, formatDuration(day.workedMinutes),
        day.alerts.map((a) => a.message).join(" "),
      ]);
      for (const alert of day.alerts) {
        detail.push(["Alerta", row.name, row.documentNumber, day.date, alert.message, "", "", "", ""]);
      }
      for (const mark of day.marks) {
        for (const change of mark.history) {
          const previous = change.previousLocal
            ? [
                MARK_TYPE_LABELS[change.previousType ?? mark.type],
                change.previousLocal,
                VALIDATION_STATUS_LABELS[change.previousValidationStatus ?? ""] ?? "",
              ].filter(Boolean).join(" · ")
            : "Sin valor anterior";
          detail.push([
            `Corrección: ${CORRECTION_ACTION_LABELS[change.action]}`, row.name, row.documentNumber,
            day.date, describeMark(mark), change.authorName, change.atLocal, change.reason, previous,
          ]);
        }
      }
    }
  }

  return [
    { name: "Resumen", rows: summary, filterRow: 0 },
    { name: "Detalle diario", rows: daily, filterRow: 0 },
    { name: "Alertas y correcciones", rows: [...notes, header, ...detail], filterRow: notes.length },
  ];
}

/** `xlsx` is injected so the browser can keep loading it on demand. */
export function toWorkbook(xlsx: typeof XlsxModule, sheets: ReportSheet[]): XlsxModule.WorkBook {
  const book = xlsx.utils.book_new();
  for (const { name, rows, filterRow } of sheets) {
    const sheet = xlsx.utils.aoa_to_sheet(rows.map((row) => row.map(neutralizeCell)));
    if (filterRow !== undefined) {
      sheet["!autofilter"] = {
        ref: xlsx.utils.encode_range({
          s: { r: filterRow, c: 0 },
          e: { r: Math.max(filterRow, rows.length - 1), c: rows[filterRow].length - 1 },
        }),
      };
    }
    xlsx.utils.book_append_sheet(book, sheet, name);
  }
  return book;
}
