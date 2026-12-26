"use client";

import { useCallback, useEffect, useRef } from "react";
import type { TurnstileAction } from "@/lib/turnstile";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const CONFIG_TIMEOUT_MS = 8_000;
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

interface TurnstileConfig {
  enabled?: boolean;
  siteKey?: string | null;
}

/** Null when it fails or takes too long: a stalled answer must not freeze the form. */
function loadConfig(): Promise<TurnstileConfig | null> {
  return Promise.race([
    fetch("/api/auth/turnstile")
      .then((response) => (response.ok ? (response.json() as Promise<TurnstileConfig>) : null))
      .catch(() => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), CONFIG_TIMEOUT_MS)),
  ]);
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
  const setupRef = useRef<(() => Promise<void>) | null>(null);
  const readyRef = useRef<Promise<void>>(Promise.resolve());
  const widgetRef = useRef<{ api: TurnstileApi; id: string } | null>(null);
  const tokenRef = useRef<string | null>(null);
  /** The widget reported an error and has no token on the way. */
  const failedRef = useRef(false);
  const waitersRef = useRef<((token: string | null) => void)[]>([]);

  useEffect(() => {
    let cancelled = false;
    const releaseWaiters = () => waitersRef.current.splice(0).forEach((resolve) => resolve(null));

    const setup = async () => {
      if (widgetRef.current) return;
      const config = await loadConfig();
      if (cancelled || !config?.enabled || !config.siteKey) return;
      const api = await loadScript();
      if (cancelled || !api || !containerRef.current || widgetRef.current) return;
      const id = api.render(containerRef.current, {
        sitekey: config.siteKey,
        action,
        language: "es",
        appearance: "interaction-only",
        "refresh-expired": "auto",
        callback: (token: string) => {
          failedRef.current = false;
          const waiter = waitersRef.current.shift();
          if (!waiter) {
            tokenRef.current = token;
            return;
          }
          waiter(token);
          // Tokens work once: prepare the next one.
          if (widgetRef.current) api.reset(widgetRef.current.id);
        },
        "expired-callback": () => {
          tokenRef.current = null;
        },
        "error-callback": () => {
          tokenRef.current = null;
          failedRef.current = true;
          releaseWaiters();
          return true;
        },
      });
      if (id) widgetRef.current = { api, id };
    };
    // A failed setup leaves the form without a token; it never blocks it.
    const safeSetup = () => setup().catch(() => undefined);
    setupRef.current = safeSetup;
    failedRef.current = false;
    readyRef.current = safeSetup();

    return () => {
      cancelled = true;
      setupRef.current = null;
      releaseWaiters();
      tokenRef.current = null;
      if (widgetRef.current) widgetRef.current.api.remove(widgetRef.current.id);
      widgetRef.current = null;
    };
  }, [action]);

  const getHeaders = useCallback(async (): Promise<Record<string, string>> => {
    await readyRef.current;
    if (!widgetRef.current && setupRef.current) {
      // The first setup failed (or the check is off): try once more.
      readyRef.current = setupRef.current();
      await readyRef.current;
    }
    const widget = widgetRef.current;
    if (!widget) return {};

    const ready = tokenRef.current;
    tokenRef.current = null;
    if (ready || failedRef.current) {
      failedRef.current = false;
      // Prepares the next token, or gives a failed widget another chance.
      widget.api.reset(widget.id);
    }
    const token =
      ready ??
      (await new Promise<string | null>((resolve) => {
        const finish = (value: string | null) => {
          window.clearTimeout(timer);
          resolve(value);
        };
        const timer = window.setTimeout(() => {
          waitersRef.current = waitersRef.current.filter((waiter) => waiter !== finish);
          resolve(null);
        }, TOKEN_TIMEOUT_MS);
        waitersRef.current.push(finish);
      }));
    return token ? { "x-turnstile-token": token } : {};
  }, []);

  return { containerRef, getHeaders };
}
