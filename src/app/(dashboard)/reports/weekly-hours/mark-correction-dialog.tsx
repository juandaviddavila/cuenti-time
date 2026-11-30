"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CountMarkConfirmation } from "@/components/shared/count-mark-confirmation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MARK_TYPE_LABELS, type ReportMark, type WeeklyRow } from "@/lib/attendance/weekly-report";
import type { WeeklyReportData } from "@/lib/attendance/load-weekly-report";
import { dateTimeLocalToUtc, toDateTimeLocalInZone } from "@/lib/timezone";

export type CorrectionTarget =
  | { action: "add"; row: WeeklyRow; date: string }
  | { action: "edit" | "annul"; row: WeeklyRow; mark: ReportMark };

const TITLES = { add: "Agregar marca", edit: "Corregir marca", annul: "Anular marca" };

interface Props {
  target: CorrectionTarget;
  branches: WeeklyReportData["editableBranches"];
  onClose: () => void;
  onSaved: () => void;
}

export function MarkCorrectionDialog({ target, branches, onClose, onSaved }: Props) {
  const ownBranches = branches.filter((b) => b.companyId === target.row.companyId);
  const initial =
    target.action === "add"
      ? { date: target.date, time: "" }
      : (() => {
          const [date, time] = toDateTimeLocalInZone(
            new Date(target.mark.recordedAt),
            target.mark.timeZone
          ).split("T");
          return { date, time };
        })();
  const [type, setType] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_OUT");
  const [branchId, setBranchId] = useState(
    ownBranches.find((b) => b.id === target.row.branchId)?.id ?? ownBranches[0]?.id ?? ""
  );
  // The time of a forgotten mark is never prefilled: a schedule is not proof.
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [reason, setReason] = useState("");
  const [countTowardHours, setCountTowardHours] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save() {
    setError("");
    if (reason.trim().length < 3) {
      setError("Escriba el motivo de la corrección.");
      return;
    }
    const zone =
      target.action === "add"
        ? ownBranches.find((b) => b.id === branchId)?.timeZone
        : target.mark.timeZone;
    if (target.action !== "annul" && (!date || !time || !zone)) {
      setError("Indique sucursal, fecha y hora.");
      return;
    }
    const recordedAt =
      target.action === "annul"
        ? ""
        : dateTimeLocalToUtc(`${date}T${time}`, zone as string).toISOString();

    const request =
      target.action === "add"
        ? {
            url: "/api/attendance/manual",
            method: "POST",
            body: { employeeId: target.row.employeeId, branchId, type, recordedAt, reason },
          }
        : target.action === "edit"
          ? { url: `/api/attendance/${target.mark.id}`, method: "PUT", body: { recordedAt, reason, countTowardHours } }
          : { url: `/api/attendance/${target.mark.id}`, method: "DELETE", body: { reason } };

    setSaving(true);
    try {
      const res = await fetch(request.url, {
        method: request.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.body),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "No se pudo guardar la corrección.");
        return;
      }
      toast.success("Corrección guardada. El informe se recalculó.");
      onSaved();
    } catch {
      setError("No se pudo guardar la corrección. Revise la conexión.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{TITLES[target.action]}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {target.row.name}
            {target.action !== "add" &&
              ` · ${MARK_TYPE_LABELS[target.mark.type]} ${target.mark.localDate} ${target.mark.localTime} (${target.mark.branchName})`}
          </p>
          {target.action === "add" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CHECK_IN">Entrada</SelectItem>
                    <SelectItem value="CHECK_OUT">Salida</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Sucursal</Label>
                <Select value={branchId} onValueChange={setBranchId}>
                  <SelectTrigger><SelectValue placeholder="Sucursal" /></SelectTrigger>
                  <SelectContent>
                    {ownBranches.map((b) => (
                      <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          {target.action !== "annul" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="correction-date">Fecha</Label>
                <Input id="correction-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="correction-time">Hora real</Label>
                <Input id="correction-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
          ) : (
            <p className="text-sm">
              La marca deja de sumar, pero se conserva con su valor y su historial.
            </p>
          )}
          {target.action === "edit" && target.mark.state === "REJECTED" && (
            <CountMarkConfirmation
              validationStatus={target.mark.validationStatus}
              checked={countTowardHours}
              onChange={setCountTowardHours}
            />
          )}
          <div className="space-y-2">
            <Label htmlFor="correction-reason">Motivo (obligatorio)</Label>
            <Textarea
              id="correction-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Salida confirmada por el supervisor"
            />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button type="button" onClick={save} disabled={saving || reason.trim().length < 3}>
            {saving ? "Guardando..." : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
