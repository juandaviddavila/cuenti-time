"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  attendanceId: string;
  employeeName: string;
  employeePhoto?: string;
}

/** Flags a mark confirmed with a PIN and shows who was in front of the camera. */
export function PinEvidenceBadge({ attendanceId, employeeName, employeePhoto }: Props) {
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

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" onClick={() => void show()}>
        <KeyRound className="w-3 h-3 mr-1" />
        Con PIN
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Marcación con PIN</DialogTitle>
            <DialogDescription>
              El rostro se parecía a {employeeName}, pero no era seguro. Compruebe que sea la misma persona.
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
        </DialogContent>
      </Dialog>
    </>
  );
}
