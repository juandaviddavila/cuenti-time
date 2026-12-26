/** Server side of the Cloudflare Turnstile bot check on the public forms. */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 8_000;
/** Cloudflare tokens never exceed this length. */
const MAX_TOKEN_LENGTH = 2048;

export const TURNSTILE_HEADER = "x-turnstile-token";

/** Form a token was issued for: one form's token does not open another. */
export type TurnstileAction = "login_code" | "register";

export interface TurnstileRefusal {
  status: number;
  code: "TURNSTILE_REQUIRED" | "TURNSTILE_FAILED" | "TURNSTILE_UNAVAILABLE";
  error: string;
}

const REFUSALS: Record<TurnstileRefusal["code"], TurnstileRefusal> = {
  TURNSTILE_REQUIRED: {
    status: 403,
    code: "TURNSTILE_REQUIRED",
    error: "Falta la verificación de seguridad. Recarga la página e intenta de nuevo.",
  },
  TURNSTILE_FAILED: {
    status: 403,
    code: "TURNSTILE_FAILED",
    error: "No pudimos confirmar que eres una persona. Intenta de nuevo.",
  },
  TURNSTILE_UNAVAILABLE: {
    status: 503,
    code: "TURNSTILE_UNAVAILABLE",
    error: "La verificación de seguridad no responde. Intenta en un momento.",
  },
};

let warnedMissingKeys = false;

/** Null while any key is missing: the check is then off. */
function readKeys(): { siteKey: string; secretKey: string } | null {
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim();
  const secretKey = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (siteKey && secretKey) return { siteKey, secretKey };
  if (process.env.TURNSTILE_ENFORCE === "true" && !warnedMissingKeys) {
    warnedMissingKeys = true;
    console.warn("[turnstile] TURNSTILE_ENFORCE=true but a key is missing: the bot check is OFF");
  }
  return null;
}

export function publicTurnstileConfig(): { enabled: boolean; siteKey: string | null } {
  const keys = readKeys();
  return { enabled: keys !== null, siteKey: keys?.siteKey ?? null };
}

async function verify(
  request: Request,
  action: TurnstileAction,
  secretKey: string
): Promise<TurnstileRefusal["code"] | null> {
  const token = request.headers.get(TURNSTILE_HEADER);
  if (!token) return "TURNSTILE_REQUIRED";
  if (token.length > MAX_TOKEN_LENGTH) return "TURNSTILE_FAILED";

  const body = new URLSearchParams({ secret: secretKey, response: token });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) body.set("remoteip", ip);
  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
      cache: "no-store",
    });
    const result = (await response.json()) as {
      success?: boolean;
      action?: string;
      "error-codes"?: string[];
    };
    if (result.success === true) return result.action === action ? null : "TURNSTILE_FAILED";
    if (result.success !== false) return "TURNSTILE_UNAVAILABLE";
    // Our own key is wrong: say it in the log, the visitor cannot fix it.
    if (result["error-codes"]?.some((code) => code.endsWith("-input-secret"))) {
      console.error("[turnstile] Cloudflare rejected TURNSTILE_SECRET_KEY");
      return "TURNSTILE_UNAVAILABLE";
    }
    return "TURNSTILE_FAILED";
  } catch {
    return "TURNSTILE_UNAVAILABLE";
  }
}

/** Null when the request may continue. */
export async function checkTurnstile(
  request: Request,
  action: TurnstileAction
): Promise<TurnstileRefusal | null> {
  const keys = readKeys();
  if (!keys) return null;
  const code = await verify(request, action, keys.secretKey);
  if (!code) return null;
  const enforced = process.env.TURNSTILE_ENFORCE === "true";
  console.warn(`[turnstile] ${action} ${code}${enforced ? "" : " (report only)"}`);
  return enforced ? REFUSALS[code] : null;
}
