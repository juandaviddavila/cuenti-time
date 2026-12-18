"use client";

import type { UseFormReturn } from "react-hook-form";
import {
  FormControl, FormField, FormItem, FormLabel, FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import type { ShiftFormValues } from "./shifts-client";

const TIME_ROWS = [
  { label: "Almuerzo", out: "lunchStart", back: "lunchEnd" },
  { label: "Otra opción (opcional)", out: "lunchAltStart", back: "lunchAltEnd" },
] as const;

/** Lunch section of the shift form. */
export function LunchFieldset({ form }: { form: UseFormReturn<ShiftFormValues> }) {
  const mode = form.watch("lunchMode");
  const tolerances = [
    { name: "lunchReturnTolerance", label: "Tolerancia al regresar (min)" },
    ...(mode === "STRICT"
      ? [{ name: "lunchEarlyTolerance", label: "Tolerancia al salir antes (min)" } as const]
      : []),
  ] as const;

  return (
    <fieldset className="space-y-3 border-t pt-4">
      <legend className="sr-only">Hora de almuerzo</legend>
      <FormField
        control={form.control}
        name="lunchMode"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Hora de almuerzo</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="OFF">No controlar el almuerzo</SelectItem>
                <SelectItem value="FLEXIBLE">Flexible: a cualquier hora, sin pasarse del tiempo</SelectItem>
                <SelectItem value="STRICT">Estricto: regresar a la hora fijada</SelectItem>
              </SelectContent>
            </Select>
          </FormItem>
        )}
      />
      {mode !== "OFF" && (
        <>
          {TIME_ROWS.map((row) => (
            <div key={row.out} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
              <span className="flex items-center h-10 text-sm text-muted-foreground font-medium">{row.label}</span>
              {([[row.out, "salida"], [row.back, "regreso"]] as const).map(([name, side]) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="sr-only">{`${row.label}: ${side}`}</FormLabel>
                      <FormControl>
                        <Input type="time" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
          ))}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tolerances.map(({ name, label }) => (
              <FormField
                key={name}
                control={form.control}
                name={name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{label}</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </div>
          <FormField
            control={form.control}
            name="lunchRequired"
            render={({ field }) => (
              <FormItem>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 accent-primary"
                    checked={field.value}
                    onChange={(event) => field.onChange(event.target.checked)}
                  />
                  <span>
                    Es obligatorio marcar el almuerzo
                    <span className="block text-xs text-muted-foreground">
                      Quien no lo marque aparecerá con &quot;Almuerzo sin marcar&quot;. Déjelo apagado si almuerzan adentro.
                    </span>
                  </span>
                </label>
              </FormItem>
            )}
          />
          <p className="text-xs text-muted-foreground">
            Solo aplica los días cuyo horario incluye el almuerzo completo.
          </p>
        </>
      )}
    </fieldset>
  );
}
