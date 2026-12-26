"use client";

import { useCallback, useEffect, useRef } from "react";
import type { TurnstileAction } from "@/lib/turnstile";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_TIMEOUT_MS = 15_000;
/** Long enough for a visitor who has to click the challenge. */
const TOKEN_TIMEOUT_MS = 60_000;

interface TurnstileApi {
  render: (container: HTMLElement, options: Record<string, unknown>) => string | null | undefined;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi | null> | null = null;

function loadScript(): Promise<TurnstileApi | null> {
  loading ??= new Promise((resolve) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement("script");
    const finish = (api: TurnstileApi | null) => {
      window.clearTimeout(timer);
      if (!api) {
        // A blocked or slow download can be tried again on the next visit.
        loading = null;
        script.remove();
      }
      resolve(api);
    };
    const timer = window.setTimeout(() => finish(null), SCRIPT_TIMEOUT_MS);
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => finish(window.turnstile ?? null);
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Bot check of a public form. Keep `containerRef` mounted: Cloudflare draws the
 * challenge there, only when it needs the visitor. `getHeaders` waits for a
 * fresh single-use token; without one the server decides what to answer.
 */
export function useTurnstile(action: TurnstileAction) {
  const containerRef = useRef<HTMLDivElement>(null);
  const readyRef = useRef<Promise<void>>(Promise.resolve());
  const widgetRef = useRef<{ api: TurnstileApi; id: string } | null>(null);
  const tokenRef = useRef<string | null>(null);
  const waiterRef = useRef<((token: string | null) => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    const deliver = (token: string | null) => {
      tokenRef.current = token;
      waiterRef.current?.(token);
    };

    readyRef.current = (async () => {
      const config = (await fetch("/api/auth/turnstile")
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)) as { enabled?: boolean; siteKey?: string | null } | null;
      if (cancelled || !config?.enabled || !config.siteKey) return;
      const api = await loadScript();
      if (cancelled || !api || !containerRef.current) return;
      const id = api.render(containerRef.current, {
        sitekey: config.siteKey,
        action,
        language: "es",
        appearance: "interaction-only",
        "refresh-expired": "auto",
        callback: deliver,
        "expired-callback": () => {
          tokenRef.current = null;
        },
        "error-callback": () => {
          deliver(null);
          return true;
        },
      });
      if (id) widgetRef.current = { api, id };
    })();

    return () => {
      cancelled = true;
      waiterRef.current?.(null);
      tokenRef.current = null;
      if (widgetRef.current) widgetRef.current.api.remove(widgetRef.current.id);
      widgetRef.current = null;
    };
  }, [action]);

  const getHeaders = useCallback(async (): Promise<Record<string, string>> => {
    await readyRef.current;
    const widget = widgetRef.current;
    if (!widget) return {};
    const token =
      tokenRef.current ??
      (await new Promise<string | null>((resolve) => {
        const timer = window.setTimeout(() => waiterRef.current?.(null), TOKEN_TIMEOUT_MS);
        waiterRef.current = (value) => {
          window.clearTimeout(timer);
          waiterRef.current = null;
          resolve(value);
        };
      }));
    tokenRef.current = null;
    // Tokens work once: prepare the next one now.
    if (widgetRef.current === widget) widget.api.reset(widget.id);
    return token ? { "x-turnstile-token": token } : {};
  }, []);

  return { containerRef, getHeaders };
}
