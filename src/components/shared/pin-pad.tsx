"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PIN_LENGTH } from "@/lib/pin-rules";

const IDLE_CLOSE_MS = 20_000;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

interface Props {
  /** Resolves to an error to show, or null when the PIN was accepted. */
  onSubmit: (pin: string) => Promise<string | null>;
  onCancel: () => void;
  className?: string;
}

/** Number pad of the shared tablet. Submits by itself on the last digit. */
export function PinPad({ onSubmit, onCancel, className }: Props) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;

  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: "end" });
  }, []);

  // The next person in line must not find a pad left open.
  useEffect(() => {
    if (busy) return;
    const timer = window.setTimeout(() => cancelRef.current(), IDLE_CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [pin, error, busy]);

  const press = useCallback(
    async (digit: string) => {
      if (busy || pin.length >= PIN_LENGTH) return;
      const next = pin + digit;
      setPin(next);
      setError("");
      if (next.length < PIN_LENGTH) return;
      setBusy(true);
      const problem = await onSubmit(next);
      setBusy(false);
      setPin("");
      if (problem) setError(problem);
    },
    [busy, onSubmit, pin]
  );
  const erase = useCallback(() => {
    if (!busy) setPin((current) => current.slice(0, -1));
  }, [busy]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(event.key)) void press(event.key);
      else if (event.key === "Backspace") erase();
      else if (event.key === "Escape") cancelRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [erase, press]);

  return (
    <section
      ref={rootRef}
      aria-label="Marcar con PIN"
      className={cn("w-full max-w-sm mx-auto rounded-2xl border bg-card p-4 text-card-foreground", className)}
    >
      <p className="text-center font-semibold">Escriba su PIN</p>
      <p
        role={error ? "alert" : "status"}
        className={cn("text-center text-sm mt-1", error ? "text-destructive font-medium" : "text-muted-foreground")}
      >
        {busy ? "Comprobando..." : error || "Mire a la cámara mientras lo escribe"}
      </p>
      <div className="flex justify-center gap-3 my-3" aria-label={`${pin.length} de ${PIN_LENGTH} números`}>
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <span
            key={index}
            className={cn("w-3.5 h-3.5 rounded-full border-2 border-primary", index < pin.length && "bg-primary")}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((key) => (
          <Button key={key} type="button" variant="outline" className="h-12 text-xl" disabled={busy} onClick={() => void press(key)}>
            {key}
          </Button>
        ))}
        <Button type="button" variant="ghost" className="h-12" disabled={busy} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="button" variant="outline" className="h-12 text-xl" disabled={busy} onClick={() => void press("0")}>
          0
        </Button>
        <Button type="button" variant="ghost" className="h-12" disabled={busy || !pin} onClick={erase} aria-label="Borrar">
          <Delete className="w-5 h-5" />
        </Button>
      </div>
    </section>
  );
}
