"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MarkingCompanyGate } from "@/components/shared/marking-company-gate";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { detectFaceConsensus, loadModels } from "@/lib/ai/face-api-service";
import { startFacePresenceLoop } from "@/lib/ai/face-detection-loop";
import {
  FACE_TEST_MIN_ATTEMPTS,
  summarizeFaceTest,
  type FaceTestAttempt,
  type FaceTestOutcome,
} from "@/lib/face-test-summary";

const STORAGE_KEY = "cuenti-face-test";
/** A person waiting longer than this has not been recognized. */
const GIVE_UP_MS = 6000;

interface Answer {
  shown: string | null;
  photo: string | null;
  distance: number | null;
  milliseconds: number;
}

interface SearchResponse {
  match?: { fullName: string; photo?: string | null; distance: number } | null;
  distance?: number;
  inactive?: boolean;
}

const VERDICTS = {
  insufficient: `Faltan intentos: haga al menos ${FACE_TEST_MIN_ATTEMPTS}`,
  fail: "No pasa: mostró a otra persona",
  improve: "Sin confusiones, pero falta reconocer mejor o más rápido",
  pass: "Pasa: sin confusiones, reconoce y es rápido",
} as const;

const OUTCOMES: Record<FaceTestOutcome, string> = {
  right: "Acertó",
  wrong_person: "Mostró a otra persona",
  missed: "No reconoció a alguien registrado",
  stranger_ignored: "Ignoró a alguien no registrado",
};

function readSaved(): FaceTestAttempt[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as FaceTestAttempt[]) : [];
  } catch {
    return [];
  }
}

export function FaceTestClient() {
  return (
    <MarkingCompanyGate>
      {(companyId) => <FaceTestScreen companyId={companyId} />}
    </MarkingCompanyGate>
  );
}

function FaceTestScreen({ companyId }: { companyId?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const arrivedRef = useRef<number | null>(null);
  const answerRef = useRef<Answer | null>(null);
  const waitForExitRef = useRef(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [message, setMessage] = useState("Preparando la cámara...");
  const [attempts, setAttempts] = useState<FaceTestAttempt[]>([]);

  const showAnswer = useCallback((next: Answer | null) => {
    answerRef.current = next;
    setAnswer(next);
  }, []);

  useEffect(() => {
    setAttempts(readSaved());
    let disposed = false;
    let stream: MediaStream | null = null;
    let stopLoop: (() => void) | null = null;

    const giveUpIfLate = (distance: number | null) => {
      const arrived = arrivedRef.current;
      if (arrived === null || performance.now() - arrived < GIVE_UP_MS) return;
      showAnswer({ shown: null, photo: null, distance, milliseconds: performance.now() - arrived });
    };

    (async () => {
      try {
        await loadModels();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        });
      } catch {
        if (!disposed) setMessage("No se pudo usar la cámara. Revise los permisos del navegador.");
        return;
      }
      if (disposed) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (videoRef.current) videoRef.current.srcObject = stream;

      stopLoop = startFacePresenceLoop({
        getVideo: () => videoRef.current,
        shouldRun: () => answerRef.current === null,
        onTick: async (presence) => {
          if (!presence.detected) {
            arrivedRef.current = null;
            waitForExitRef.current = false;
            setMessage("Acerque su rostro a la cámara");
            return;
          }
          if (waitForExitRef.current) {
            setMessage("Listo. Que pase la siguiente persona");
            return;
          }
          arrivedRef.current ??= performance.now();
          const arrived = arrivedRef.current;
          setMessage("Reconociendo...");
          const video = videoRef.current;
          if (!video) return;
          const detection = await detectFaceConsensus(video);
          if (!detection.descriptor) {
            setMessage(detection.issue ?? "Acerque la cara a la cámara");
            giveUpIfLate(null);
            return;
          }
          // No `source`: test attempts must not mix with real marks in the audit.
          const response = await fetch("/api/face/search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ descriptor: detection.descriptor, companyId }),
          });
          if (disposed) return;
          if (!response.ok) {
            setMessage("Sin conexión con el servidor");
            return;
          }
          const result = (await response.json()) as SearchResponse;
          if (result.match) {
            showAnswer({
              shown: result.match.fullName,
              photo: result.match.photo ?? null,
              distance: result.match.distance,
              milliseconds: performance.now() - arrived,
            });
          } else {
            if (result.inactive) setMessage("Su registro está inactivo: actívelo en Empleados");
            giveUpIfLate(result.distance ?? null);
          }
        },
      });
    })();

    return () => {
      disposed = true;
      stopLoop?.();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [companyId, showAnswer]);

  const save = (next: FaceTestAttempt[]) => {
    setAttempts(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Private mode: the results stay on screen.
    }
  };

  const confirm = (outcome: FaceTestOutcome) => {
    if (!answer) return;
    save([
      ...attempts,
      {
        outcome,
        shown: answer.shown,
        distance: answer.distance,
        milliseconds: answer.milliseconds,
        at: new Date().toISOString(),
      },
    ]);
    arrivedRef.current = null;
    waitForExitRef.current = true;
    showAnswer(null);
  };

  const summary = summarizeFaceTest(attempts);
  const seconds = (value: number | null) => (value === null ? "—" : `${value.toFixed(1)} s`);
  const rows: Array<[string, string]> = [
    ["Intentos", String(summary.attempts)],
    ["Mostró a otra persona", String(summary.wrongPerson)],
    ["Reconoció a los registrados", summary.recognizedPercent === null ? "—" : `${summary.recognizedPercent.toFixed(0)} %`],
    ["No reconoció", String(summary.missed)],
    ["Ignoró a no registrados", String(summary.strangersIgnored)],
    ["Tiempo habitual", seconds(summary.medianSeconds)],
    ["Tiempo más lento", seconds(summary.slowestSeconds)],
  ];

  const copy = async () => {
    const text = [
      VERDICTS[summary.verdict],
      ...rows.map(([label, value]) => `${label}: ${value}`),
      navigator.userAgent,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Resultado copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/settings">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Ajustes
        </Link>
      </Button>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Probar reconocimiento</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pase a varias personas, una detrás de otra, y confirme si acertó. No registra asistencia.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,640px)_1fr]">
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="relative overflow-hidden rounded-xl bg-black" style={{ aspectRatio: "4/3" }}>
              <video ref={videoRef} autoPlay muted playsInline className="h-full w-full object-cover" />
              {!answer && (
                <p role="status" className="absolute inset-x-3 top-3 rounded-full bg-black/70 px-4 py-2 text-center text-sm text-white">
                  {message}
                </p>
              )}
              {answer && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-4 text-center text-white">
                  {answer.photo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={answer.photo} alt="" className="h-28 w-28 rounded-full object-cover" />
                  )}
                  <p className="text-2xl font-semibold">{answer.shown ?? "No lo reconozco"}</p>
                  <p className="text-sm text-white/70">{seconds(answer.milliseconds / 1000)}</p>
                </div>
              )}
            </div>
            {answer?.shown && (
              <div className="grid gap-2 sm:grid-cols-2">
                <Button size="lg" onClick={() => confirm("right")}>Sí, soy yo</Button>
                <Button size="lg" variant="destructive" onClick={() => confirm("wrong_person")}>
                  No, soy otra persona
                </Button>
              </div>
            )}
            {answer && !answer.shown && (
              <div className="grid gap-2 sm:grid-cols-2">
                <Button size="lg" onClick={() => confirm("missed")}>Estoy registrado</Button>
                <Button size="lg" variant="outline" onClick={() => confirm("stranger_ignored")}>
                  No estoy registrado
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{VERDICTS[summary.verdict]}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="space-y-2 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={copy} disabled={attempts.length === 0}>
                <Copy className="mr-2 h-4 w-4" />
                Copiar resultado
              </Button>
              <Button variant="ghost" size="sm" onClick={() => save([])} disabled={attempts.length === 0}>
                <Trash2 className="mr-2 h-4 w-4" />
                Empezar de nuevo
              </Button>
            </div>
            <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {[...attempts].reverse().map((attempt) => (
                <li key={attempt.at} className="flex justify-between gap-3">
                  <span>
                    {OUTCOMES[attempt.outcome]}
                    {attempt.shown ? ` · ${attempt.shown}` : ""}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{seconds(attempt.milliseconds / 1000)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
