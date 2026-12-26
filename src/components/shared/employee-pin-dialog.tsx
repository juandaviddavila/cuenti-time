"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { PIN_LENGTH } from "@/lib/pin-rules";

interface PinState {
  hasPin: boolean;
  pinOnly: boolean;
}

interface Props {
  employee: { id: string; fullName: string; hasPin?: boolean; pinOnly?: boolean } | null;
  /** Only administrators may let an employee mark with the PIN alone. */
  canAllowPinOnly: boolean;
  onClose: () => void;
  onChange: (employeeId: string, state: Partial<PinState>) => void;
}

/** Assigns the PIN that confirms a doubtful face. It can be read only once. */
export function EmployeePinDialog({ employee, canAllowPinOnly, onClose, onChange }: Props) {
  const [value, setValue] = useState("");
  const [assigned, setAssigned] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pinOnly, setPinOnly] = useState(false);
  const employeeId = employee?.id;
  const initialPinOnly = employee?.pinOnly ?? false;

  useEffect(() => {
    setValue("");
    setAssigned(null);
    setError("");
    setPinOnly(initialPinOnly);
  }, [employeeId, initialPinOnly]);

  async function changePinOnly(next: boolean) {
    if (!employeeId || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/employees/${employeeId}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinOnly: next }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "No se pudo guardar el cambio");
        return;
      }
      setPinOnly(next);
      onChange(employeeId, { pinOnly: next });
      toast.success(next ? "Puede marcar solo con PIN" : "Vuelve a necesitar el rostro");
    } catch {
      setError("Sin conexión con el servidor");
    } finally {
      setBusy(false);
    }
  }

  async function send(method: "PUT" | "DELETE", pin?: string) {
    if (!employeeId || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/employees/${employeeId}/pin`, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(method === "PUT" ? { body: JSON.stringify(pin ? { pin } : {}) } : {}),
      });
      const data = (await response.json().catch(() => ({}))) as { pin?: string; error?: string };
      if (!response.ok) {
        setError(data.error ?? "No se pudo guardar el PIN");
        return;
      }
      const keepsPinOnly = method === "PUT" && canAllowPinOnly && pinOnly;
      if (!keepsPinOnly) setPinOnly(false);
      onChange(employeeId, { hasPin: method === "PUT", pinOnly: keepsPinOnly });
      if (method === "PUT") {
        setAssigned(data.pin ?? null);
      } else {
        toast.success("PIN eliminado");
        onClose();
      }
    } catch {
      setError("Sin conexión con el servidor");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={employee !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>PIN de {employee?.fullName}</DialogTitle>
          <DialogDescription>
            {pinOnly
              ? "Puede marcar con el PIN aunque la cámara no lo reconozca. Se guarda su foto."
              : "Solo se pide cuando el rostro se parece pero no es seguro. No reemplaza al rostro."}
          </DialogDescription>
        </DialogHeader>
        {assigned ? (
          <div className="rounded-xl border bg-muted/40 p-4 text-center">
            <p className="text-sm text-muted-foreground">Entréguelo al empleado. No se podrá volver a ver.</p>
            <p className="mt-2 text-4xl font-bold tracking-[0.3em]">{assigned}</p>
          </div>
        ) : (
          <form
            id="employee-pin-form"
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (value.length === PIN_LENGTH) void send("PUT", value);
            }}
          >
            <Label htmlFor="employee-pin">{employee?.hasPin ? "Nuevo PIN" : "PIN"} de 4 números</Label>
            <div className="flex gap-2">
              <Input
                id="employee-pin"
                inputMode="numeric"
                autoComplete="off"
                maxLength={PIN_LENGTH}
                value={value}
                onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
                aria-invalid={error !== ""}
              />
              <Button type="button" variant="outline" disabled={busy} onClick={() => void send("PUT")}>
                Generar
              </Button>
            </div>
            {employee?.hasPin && canAllowPinOnly && (
              <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
                <div className="space-y-1">
                  <Label htmlFor="employee-pin-only">Puede marcar solo con PIN</Label>
                  <p className="text-xs text-muted-foreground">
                    Para quien la cámara no reconoce. Cualquiera que sepa su PIN podría marcar por esa persona:
                    revise las marcas &quot;Con PIN&quot; en Asistencia.
                  </p>
                </div>
                <Switch
                  id="employee-pin-only"
                  checked={pinOnly}
                  disabled={busy}
                  onCheckedChange={(next) => void changePinOnly(next)}
                />
              </div>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </form>
        )}
        <DialogFooter className="gap-2">
          {assigned ? (
            <Button type="button" onClick={onClose}>Listo</Button>
          ) : (
            <>
              {employee?.hasPin && (
                <Button type="button" variant="ghost" className="text-destructive" disabled={busy} onClick={() => void send("DELETE")}>
                  Quitar PIN
                </Button>
              )}
              <Button type="submit" form="employee-pin-form" disabled={busy || value.length !== PIN_LENGTH}>
                Guardar
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
