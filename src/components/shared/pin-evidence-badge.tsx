"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface Props {
  attendanceId: string;
  employeeName: string;
  employeePhoto?: string;
  /** False when the face on camera did not look like the registered one. */
  similar: boolean;
  /** Answer of the reviewer; null while nobody has reviewed the photo. */
  samePerson: boolean | null;
  onReviewed: (attendanceId: string, samePerson: boolean) => void;
}

function badgeLabel(similar: boolean, samePerson: boolean | null): string {
  if (samePerson === true) return "Con PIN, revisada";
  if (samePerson === false) return "PIN: otra persona";
  return similar ? "Con PIN" : "PIN: no se parece";
}

/** Flags a mark confirmed with a PIN and shows who was in front of the camera. */
export function PinEvidenceBadge({
  attendanceId, employeeName, employeePhoto, similar, samePerson, onReviewed,
}: Props) {
  const alert = samePerson === false || (samePerson === null && !similar);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function show() {
    setOpen(true);
    if (photo) return;
    setError("");
    try {
      const response = await fetch(`/api/attendance/${attendanceId}/pin-evidence`);
      const data = (await response.json()) as { photo?: string; error?: string };
      if (response.ok && data.photo) setPhoto(data.photo);
      else setError(data.error ?? "No se pudo cargar la foto");
    } catch {
      setError("Sin conexión con el servidor");
    }
  }

  async function review(answer: boolean) {
    setSaving(true);
    try {
      const response = await fetch(`/api/attendance/${attendanceId}/pin-evidence`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ samePerson: answer }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        toast.error(data.error ?? "No se pudo guardar la revisión");
        return;
      }
      toast.success(
        answer ? "Marca revisada" : "Quedó señalada. Si no corresponde, anule la marca en la lista"
      );
      setOpen(false);
      onReviewed(attendanceId, answer);
    } catch {
      toast.error("Sin conexión con el servidor");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={cn("h-6 px-2 text-xs", alert && "border-red-300 bg-red-500/10 text-red-600")}
        onClick={() => void show()}
      >
        <KeyRound className="w-3 h-3 mr-1" />
        {badgeLabel(similar, samePerson)}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Marcación con PIN</DialogTitle>
            <DialogDescription>
              {similar
                ? `El rostro se parecía a ${employeeName}, pero no era seguro.`
                : `El rostro no se parece al registrado de ${employeeName}.`}{" "}
              Compruebe que sea la misma persona.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <figure className="space-y-1">
              {employeePhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={employeePhoto} alt={`Foto registrada de ${employeeName}`} className="aspect-square w-full rounded-lg object-cover" />
              ) : (
                <div className="aspect-square rounded-lg bg-muted flex items-center justify-center text-sm text-muted-foreground">Sin foto</div>
              )}
              <figcaption className="text-xs text-muted-foreground text-center">Registrada</figcaption>
            </figure>
            <figure className="space-y-1">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="Foto tomada al marcar" className="aspect-square w-full rounded-lg object-cover" />
              ) : (
                <div role="status" className="aspect-square rounded-lg bg-muted flex items-center justify-center p-2 text-center text-sm text-muted-foreground">
                  {error || "Cargando..."}
                </div>
              )}
              <figcaption className="text-xs text-muted-foreground text-center">Al marcar</figcaption>
            </figure>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={saving || !photo} onClick={() => void review(false)}>
              No es la persona
            </Button>
            <Button type="button" disabled={saving || !photo} onClick={() => void review(true)}>
              Sí es la persona
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
