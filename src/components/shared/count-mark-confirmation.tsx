"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { acceptanceWarning } from "@/lib/attendance/weekly-report";

interface Props {
  validationStatus: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Unchecked by default: saving a correction never makes a rejected mark count. */
export function CountMarkConfirmation({ validationStatus, checked, onChange }: Props) {
  return (
    <div className="space-y-2 rounded-md border border-yellow-500/50 bg-yellow-500/10 p-3">
      <p className="text-sm">
        <span aria-hidden="true">⚠ </span>
        {acceptanceWarning(validationStatus)}
      </p>
      <div className="flex items-center gap-2">
        <Checkbox
          id="count-toward-hours"
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
        />
        <Label htmlFor="count-toward-hours">Contar esta marca en las horas</Label>
      </div>
      {!checked && (
        <p className="text-xs text-muted-foreground">
          Si no la marca, se guardan los cambios y sigue sin sumar.
        </p>
      )}
    </div>
  );
}
