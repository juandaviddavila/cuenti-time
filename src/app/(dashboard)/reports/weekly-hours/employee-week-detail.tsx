"use client";

import { Pencil, Plus, Ban, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  CORRECTION_ACTION_LABELS,
  MARK_TYPE_LABELS,
  VALIDATION_STATUS_LABELS,
  formatDuration,
  type ReportDay,
  type ReportMark,
  type WeeklyRow,
} from "@/lib/attendance/weekly-report";
import { formatDateKey } from "@/lib/timezone";
import type { CorrectionTarget } from "./mark-correction-dialog";

export const dayElementId = (date: string) => `weekly-day-${date}`;

export const dayLabel = (date: string) =>
  formatDateKey(date, { weekday: "short", day: "numeric", month: "short" });

const STATE_LABELS: Partial<Record<ReportMark["state"], string>> = {
  PENDING: "No suma todavía",
  REJECTED: "No válida",
  ANNULLED: "Anulada",
};

interface Props {
  row: WeeklyRow;
  /** Day to highlight, reached from an alert. */
  selectedDay: string | null;
  canAdd: boolean;
  onCorrect: (target: CorrectionTarget) => void;
  onClose: () => void;
}

function MarkItem({ row, mark, onCorrect }: { row: WeeklyRow; mark: ReportMark; onCorrect: Props["onCorrect"] }) {
  return (
    <li className="rounded-md border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={mark.state === "ANNULLED" ? "line-through text-muted-foreground" : "font-medium"}>
          {MARK_TYPE_LABELS[mark.type]} {mark.localTime}
        </span>
        <span className="text-xs text-muted-foreground">{dayLabel(mark.localDate)} · {mark.branchName}</span>
        {STATE_LABELS[mark.state] && <Badge variant="outline">{STATE_LABELS[mark.state]}</Badge>}
        {mark.isManual && <Badge variant="secondary">Manual</Badge>}
        {mark.canCorrect && (
          <span className="ml-auto flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => onCorrect({ action: "edit", row, mark })}>
              <Pencil className="mr-1 h-3.5 w-3.5" />Corregir
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onCorrect({ action: "annul", row, mark })}>
              <Ban className="mr-1 h-3.5 w-3.5" />Anular
            </Button>
          </span>
        )}
      </div>
      {mark.isManual && mark.history.length === 0 && (
        <p className="text-xs text-muted-foreground">Manual sin historial de corrección.</p>
      )}
      {mark.history.map((change, index) => (
        <p key={index} className="text-xs text-muted-foreground">
          {CORRECTION_ACTION_LABELS[change.action]} por {change.authorName} el {change.atLocal}. Motivo: {change.reason}.{" "}
          {change.previousLocal
            ? `Valor anterior: ${MARK_TYPE_LABELS[change.previousType ?? mark.type]} ${change.previousLocal} (${(VALIDATION_STATUS_LABELS[change.previousValidationStatus ?? ""] ?? "sin validación").toLowerCase()}).`
            : "Sin valor anterior."}
        </p>
      ))}
    </li>
  );
}

function DayBlock({ day, ...props }: { day: ReportDay } & Props) {
  const { row, selectedDay, canAdd, onCorrect } = props;
  const pending = day.alerts.some((a) => a.pending);
  return (
    <section
      id={dayElementId(day.date)}
      className={`space-y-2 rounded-lg border p-3 ${selectedDay === day.date ? "ring-2 ring-ring" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold capitalize">{dayLabel(day.date)}</h3>
        <span className="text-sm">Trabajadas: <strong>{formatDuration(day.workedMinutes)}</strong></span>
        {pending && <Badge variant="outline">Pendiente</Badge>}
        {canAdd && (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => onCorrect({ action: "add", row, date: day.date })}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />Agregar marca
          </Button>
        )}
      </div>
      {day.sessions.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {day.sessions
            .map((s) => `${s.startLocal}-${s.endLocal}${s.endsLaterDay ? " (+1 día)" : ""} = ${formatDuration(s.minutes)}`)
            .join(" · ")}
        </p>
      )}
      {day.alerts.map((alert) => (
        <p key={`${alert.kind}-${alert.markId}`} className="text-sm">
          <span aria-hidden="true">⚠ </span>{alert.message}
        </p>
      ))}
      {day.marks.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin marcas</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {day.marks.map((mark) => (
            <MarkItem key={mark.id} row={row} mark={mark} onCorrect={onCorrect} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function EmployeeWeekDetail(props: Props) {
  const { row, onClose } = props;
  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-semibold">{row.name} · detalle por día</h2>
            <p className="text-sm text-muted-foreground">
              Semana: {formatDuration(row.workedMinutes)} trabajadas
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar detalle">
            <X className="h-4 w-4" />
          </Button>
        </div>
        {row.days.map((day) => (
          <DayBlock key={day.date} day={day} {...props} />
        ))}
      </CardContent>
    </Card>
  );
}
