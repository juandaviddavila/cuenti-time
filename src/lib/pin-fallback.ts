"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { detectFaceConsensus } from "@/lib/ai/face-api-service";
import { PIN_OFFER_AFTER_DOUBTS } from "@/lib/pin-rules";

const PHOTO_WIDTH = 320;

/** Sent with the mark so the server can check the PIN and the face again. */
export interface PinConfirmation {
  pin: string;
  descriptor: number[];
  photo: string;
}

export interface PinMatch {
  employeeId: string;
  fullName: string;
  position?: string | null;
  photo?: string | null;
  branchId?: string | null;
  distance: number;
}

export type PinOutcome =
  | { match: PinMatch; confirmation: PinConfirmation }
  | { error: string };

function photoOf(video: HTMLVideoElement): string | null {
  if (!video.videoWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_WIDTH;
  canvas.height = Math.round((PHOTO_WIDTH * video.videoHeight) / video.videoWidth);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** Reads the face again: whoever types the PIN has to be the one on camera. */
export async function confirmFaceWithPin(
  video: HTMLVideoElement | null,
  pin: string,
  source: "kiosk" | "registration",
  companyId?: string
): Promise<PinOutcome> {
  if (!video) return { error: "La cámara no está lista" };
  const { descriptor, issue } = await detectFaceConsensus(video);
  const photo = photoOf(video);
  if (!descriptor || !photo) return { error: issue ?? "Mire a la cámara y escríbalo otra vez" };
  try {
    const response = await fetch("/api/face/pin-match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin, descriptor, source, companyId }),
    });
    const data = (await response.json()) as { match?: PinMatch; error?: string };
    if (!response.ok || !data.match) {
      return { error: data.error ?? "No se pudo comprobar el PIN" };
    }
    return { match: data.match, confirmation: { pin, descriptor, photo } };
  } catch {
    return { error: "Sin conexión con el servidor" };
  }
}

/**
 * Offers the PIN after several doubtful scans in a row. While the pad is open
 * `openRef` is true and the camera loop has to stay quiet.
 */
export function usePinFallback() {
  const [offered, setOffered] = useState(false);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  /** Changes every time the pad opens: a late answer must not reach another person. */
  const padIdRef = useRef(0);
  const doubtsRef = useRef(0);

  const noteDoubt = useCallback((pinAvailable: boolean | undefined) => {
    if (!pinAvailable) return;
    doubtsRef.current += 1;
    if (doubtsRef.current >= PIN_OFFER_AFTER_DOUBTS) setOffered(true);
  }, []);
  const openPad = useCallback(() => {
    openRef.current = true;
    padIdRef.current += 1;
    setOpen(true);
  }, []);
  const reset = useCallback(() => {
    doubtsRef.current = 0;
    openRef.current = false;
    setOffered(false);
    setOpen(false);
  }, []);

  return useMemo(
    () => ({ offered, open, openRef, padIdRef, noteDoubt, openPad, reset }),
    [offered, open, noteDoubt, openPad, reset]
  );
}
