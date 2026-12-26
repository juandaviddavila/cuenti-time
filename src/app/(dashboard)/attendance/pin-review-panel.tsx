"use client";

import { AlertTriangle } from "lucide-react";
import { PinEvidenceBadge } from "@/components/shared/pin-evidence-badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";

export interface PinReviewRow {
  id: string;
  employeeName: string;
  employeePhoto?: string;
  branchName: string;
  recordedAt: string;
  timeZone: string;
}

interface Props {
  rows: PinReviewRow[];
  /** Pending marks, which may be more than the listed ones. */
  total: number;
  onReviewed: (attendanceId: string, samePerson: boolean) => void;
}

/** Tells the administrator which PIN marks show a face that does not match. */
export function PinReviewPanel({ rows, total, onReviewed }: Props) {
  if (rows.length === 0) return null;
  return (
    <Card role="region" aria-label="Marcas con PIN por revisar" className="border-red-300 bg-red-500/5">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold">
              {total === 1 ? "1 marca con PIN por revisar" : `${total} marcas con PIN por revisar`}
            </p>
            <p className="text-sm text-muted-foreground">
              El rostro no se parece al registrado. Abra la foto y confirme si es la persona.
            </p>
          </div>
        </div>
        <ul className="max-h-64 divide-y overflow-y-auto">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">
                  {row.branchName} · {formatDateTime(row.recordedAt, row.timeZone)}
                </p>
              </div>
              <PinEvidenceBadge
                attendanceId={row.id}
                employeeName={row.employeeName}
                employeePhoto={row.employeePhoto}
                similar={false}
                samePerson={null}
                onReviewed={onReviewed}
              />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
