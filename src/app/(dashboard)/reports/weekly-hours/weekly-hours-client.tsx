"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  WEEKLY_STATUSES,
  WEEKLY_STATUS_LABELS,
  formatDuration,
  preliminaryNotice,
  type WeeklyRow,
} from "@/lib/attendance/weekly-report";
import { buildWeeklySheets, toWorkbook } from "@/lib/attendance/weekly-report-export";
import type { WeeklyReportData } from "@/lib/attendance/load-weekly-report";
import { addDaysToDateKey, formatDateKey } from "@/lib/timezone";
import { EmployeeWeekDetail, dayElementId, dayLabel } from "./employee-week-detail";
import { MarkCorrectionDialog, type CorrectionTarget } from "./mark-correction-dialog";

const ALL = "all";
const FILTER_KEYS = ["week", "branchId", "employeeId", "status"] as const;

function weekTitle(from: string, to: string) {
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  return `${formatDateKey(from, options)} - ${formatDateKey(to, options)}`;
}

function RowSubtitle({ row }: { row: WeeklyRow }) {
  return (
    <p className="text-xs text-muted-foreground">
      {row.documentNumber} · {row.branchName}
      {row.otherBranch && " · incluye otra sede"}
      {!row.active && " · inactivo"}
    </p>
  );
}

function StatusLabel({ row }: { row: WeeklyRow }) {
  const status = WEEKLY_STATUS_LABELS[row.status];
  return <Badge variant="outline" title={status.help}>{status.label}</Badge>;
}

export function WeeklyHoursClient({ userName }: { userName: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [data, setData] = useState<WeeklyReportData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [correction, setCorrection] = useState<CorrectionTarget | null>(null);

  // Filters and the open day live in the URL, so they survive going back.
  const query = FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? ""] as const)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  const openId = searchParams.get("open");
  const selectedDay = searchParams.get("day");

  const setParams = useCallback(
    (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value && value !== ALL) next.set(key, value);
        else next.delete(key);
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`/api/reports/weekly-hours?${query}`, { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as WeeklyReportData & { error?: string };
        if (!res.ok) throw new Error(body.error ?? "No se pudo cargar el informe");
        setData(body);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(err instanceof Error ? err.message : "No se pudo cargar el informe");
        setLoading(false);
      });
    return () => controller.abort();
  }, [query, version]);

  const openRow = data?.rows.find((row) => row.employeeId === openId) ?? null;
  const openRowId = openRow?.employeeId;

  useEffect(() => {
    if (!openRowId || !selectedDay) return;
    document.getElementById(dayElementId(selectedDay))?.scrollIntoView({ block: "center" });
  }, [openRowId, selectedDay]);

  const openDetail = (row: WeeklyRow, day?: string) =>
    setParams({ open: row.employeeId, day: day ?? row.alerts[0]?.date ?? row.days[0].date });

  async function exportExcel() {
    if (!data) return;
    try {
      const XLSX = await import("xlsx");
      const optionName = (list: { id: string; name: string }[], key: string) =>
        list.find((o) => o.id === searchParams.get(key))?.name ?? "Todos";
      const status = searchParams.get("status");
      const sheets = buildWeeklySheets(data, {
        calculatedAt: `${data.calculatedAtLocal} (${data.timeZone})`,
        generatedBy: userName,
        filters: {
          Sucursal: optionName(data.filterOptions.branches, "branchId"),
          Empleado: optionName(data.filterOptions.employees, "employeeId"),
          Estado: WEEKLY_STATUSES.includes(status as WeeklyRow["status"])
            ? WEEKLY_STATUS_LABELS[status as WeeklyRow["status"]].label
            : "Todos",
        },
      });
      XLSX.writeFile(toWorkbook(XLSX, sheets), `horas-semana-${data.weekStart}.xlsx`);
    } catch {
      toast.error("No se pudo generar el Excel");
    }
  }

  const selector = (
    key: (typeof FILTER_KEYS)[number],
    allLabel: string,
    options: { id: string; name: string }[]
  ) => (
    <Select
      value={searchParams.get(key) ?? ALL}
      onValueChange={(value) => setParams({ [key]: value, open: null, day: null })}
    >
      <SelectTrigger className="w-full sm:w-56" aria-label={allLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const goToWeek = (days: number) =>
    data && setParams({ week: addDaysToDateKey(data.weekStart, days), open: null, day: null });

  const totals = data?.totals;
  const pendingNote =
    totals && totals.pendingCount > 0
      ? `Total incompleto: ${totals.pendingCount} ${totals.pendingCount === 1 ? "sesión pendiente" : "sesiones pendientes"}`
      : null;
  const alertRows = data?.rows.filter((row) => row.alerts.length > 0) ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Horas trabajadas de la semana"
        description="Tiempo trabajado por día y marcas que falta corregir."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => goToWeek(-7)} disabled={!data} aria-label="Semana anterior">
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <span className="text-sm font-medium">
          {data ? weekTitle(data.weekStart, data.weekEnd) : "Semana"}
        </span>
        <Button
          variant="outline"
          size="icon"
          onClick={() => goToWeek(7)}
          disabled={!data || data.inProgress}
          aria-label="Semana siguiente"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        {data?.inProgress && <Badge variant="secondary">En curso</Badge>}
        <Button variant="outline" className="ml-auto" onClick={exportExcel} disabled={!data || loading}>
          <Download className="mr-2 h-4 w-4" />Excel
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        {selector("branchId", "Todas las sucursales", data?.filterOptions.branches ?? [])}
        {selector("employeeId", "Todos los empleados", data?.filterOptions.employees ?? [])}
        {selector(
          "status",
          "Todos los estados",
          WEEKLY_STATUSES.map((s) => ({ id: s, name: WEEKLY_STATUS_LABELS[s].label }))
        )}
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {loading && <p className="text-sm text-muted-foreground">Calculando...</p>}

      {/* Kept while recalculating so the open day does not jump away. */}
      {data && totals && (
        <>
          {totals.incompleteEmployees > 0 && (
            <div role="status" className="rounded-lg border border-yellow-500/50 bg-yellow-500/10 p-3 text-sm">
              <span aria-hidden="true">⚠ </span>
              {totals.incompleteEmployees === 1
                ? "1 empleado con marcas incompletas: sus totales pueden cambiar."
                : `${totals.incompleteEmployees} empleados con marcas incompletas: sus totales pueden cambiar.`}{" "}
              <a href="#por-revisar" className="underline">Revisar</a>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Trabajadas", value: formatDuration(totals.workedMinutes), note: pendingNote },
              { label: "Empleados", value: String(totals.employees), note: null },
              { label: "Incompletos", value: String(totals.incompleteEmployees), note: null },
            ].map((card) => (
              <Card key={card.label}>
                <CardContent className="p-4">
                  <p className="text-xs text-muted-foreground">{card.label}</p>
                  <p className="text-2xl font-bold">{card.value}</p>
                  {card.note && <p className="text-xs">{card.note}</p>}
                </CardContent>
              </Card>
            ))}
          </div>

          {data.rows.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No hay empleados con los filtros actuales.</p>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empleado</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="text-right">Trabajadas</TableHead>
                      <TableHead className="text-right">Revisar</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rows.map((row) => (
                      <TableRow key={row.employeeId} data-state={row.employeeId === openId ? "selected" : undefined}>
                        <TableCell>
                          <button type="button" className="text-left font-medium underline-offset-4 hover:underline" onClick={() => openDetail(row)}>
                            {row.name}
                          </button>
                          <RowSubtitle row={row} />
                        </TableCell>
                        <TableCell><StatusLabel row={row} /></TableCell>
                        <TableCell className="text-right font-semibold">{formatDuration(row.workedMinutes)}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => openDetail(row)}>
                            {row.alerts.length > 0 ? `${row.alerts.length} por revisar` : "Ver días"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="font-semibold">
                      <TableCell colSpan={2}>
                        Total ({totals.employees}){pendingNote && ` · ${pendingNote}`}
                      </TableCell>
                      <TableCell className="text-right">{formatDuration(totals.workedMinutes)}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-2 md:hidden">
                {data.rows.map((row) => (
                  <button
                    key={row.employeeId}
                    type="button"
                    onClick={() => openDetail(row)}
                    className="w-full rounded-lg border bg-card p-4 text-left"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 font-semibold">{row.name}</span>
                      <StatusLabel row={row} />
                    </div>
                    <RowSubtitle row={row} />
                    <p className="mt-2 text-sm">Trabajadas <strong className="text-lg">{formatDuration(row.workedMinutes)}</strong></p>
                    {row.alerts.length > 0 && <p className="text-sm">{row.alerts.length} por revisar</p>}
                  </button>
                ))}
              </div>
            </>
          )}

          {openRow && (
            <EmployeeWeekDetail
              row={openRow}
              selectedDay={selectedDay}
              canAdd={data.canCorrect && data.editableBranches.some((b) => b.companyId === openRow.companyId)}
              onCorrect={setCorrection}
              onClose={() => setParams({ open: null, day: null })}
            />
          )}

          {alertRows.length > 0 && (
            <Card id="por-revisar">
              <CardContent className="space-y-3 p-4">
                <h2 className="font-semibold">Por revisar</h2>
                <ul className="space-y-2">
                  {alertRows.flatMap((row) =>
                    row.alerts.map((alert) => (
                      <li
                        key={`${row.employeeId}-${alert.kind}-${alert.markId}`}
                        className="flex flex-col gap-1 border-t pt-2 text-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <span><strong>{row.name}</strong> · {dayLabel(alert.date)}: {alert.message}</span>
                        <Button variant="outline" size="sm" onClick={() => openDetail(row, alert.date)}>
                          Ver día
                        </Button>
                      </li>
                    ))
                  )}
                </ul>
              </CardContent>
            </Card>
          )}

          <p className="text-xs text-muted-foreground">
            {preliminaryNotice(`${data.calculatedAtLocal} (${data.timeZone})`)} Las horas de cada marca
            se muestran en la zona horaria de su sucursal.
          </p>
        </>
      )}

      {correction && data && (
        <MarkCorrectionDialog
          target={correction}
          branches={data.editableBranches}
          onClose={() => setCorrection(null)}
          onSaved={() => {
            setCorrection(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}
