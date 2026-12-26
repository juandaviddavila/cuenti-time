import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { checkTurnstile, publicTurnstileConfig, TURNSTILE_HEADER } from "../src/lib/turnstile";

const realFetch = globalThis.fetch;
let calls: URLSearchParams[] = [];

function cloudflare(answer: () => Response | Promise<Response>) {
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    calls.push(new URLSearchParams(String(init?.body)));
    return answer();
  }) as typeof fetch;
}
const answers = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });
const request = (token?: string) =>
  new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1", ...(token ? { [TURNSTILE_HEADER]: token } : {}) },
  });

beforeEach(() => {
  calls = [];
  process.env.TURNSTILE_SITE_KEY = "site";
  process.env.TURNSTILE_SECRET_KEY = "secret";
  process.env.TURNSTILE_ENFORCE = "true";
  cloudflare(answers({ success: true, action: "login_code" }));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.TURNSTILE_SITE_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  delete process.env.TURNSTILE_ENFORCE;
});

describe("bot check", () => {
  it("accepts a token Cloudflare approves for the same action", async () => {
    assert.equal(await checkTurnstile(request("good"), "login_code"), null);
    assert.equal(calls[0].get("secret"), "secret");
    assert.equal(calls[0].get("response"), "good");
    assert.equal(calls[0].get("remoteip"), "203.0.113.7");
  });

  it("refuses a request without a token, or with an oversized one, without calling Cloudflare", async () => {
    assert.equal((await checkTurnstile(request(), "login_code"))?.code, "TURNSTILE_REQUIRED");
    assert.equal((await checkTurnstile(request("x".repeat(2049)), "login_code"))?.code, "TURNSTILE_FAILED");
    assert.equal(calls.length, 0);
  });

  it("refuses a rejected token and a token of another form", async () => {
    assert.equal((await checkTurnstile(request("good"), "register"))?.code, "TURNSTILE_FAILED");
    cloudflare(answers({ success: false, "error-codes": ["timeout-or-duplicate"] }));
    assert.deepEqual(await checkTurnstile(request("used"), "login_code"), {
      status: 403,
      code: "TURNSTILE_FAILED",
      error: "No pudimos confirmar que eres una persona. Intenta de nuevo.",
    });
  });

  it("refuses when Cloudflare does not answer", async () => {
    cloudflare(() => Promise.reject(new Error("offline")));
    assert.equal((await checkTurnstile(request("good"), "login_code"))?.status, 503);
    cloudflare(answers("down", 500));
    assert.equal((await checkTurnstile(request("good"), "login_code"))?.code, "TURNSTILE_UNAVAILABLE");
  });

  it("only reports while TURNSTILE_ENFORCE is not true", async () => {
    process.env.TURNSTILE_ENFORCE = "false";
    assert.equal(await checkTurnstile(request(), "login_code"), null);
  });

  it("is off until both keys exist, and never publishes the secret", async () => {
    assert.deepEqual(publicTurnstileConfig(), { enabled: true, siteKey: "site" });
    process.env.TURNSTILE_SECRET_KEY = "  ";
    assert.deepEqual(publicTurnstileConfig(), { enabled: false, siteKey: null });
    assert.equal(await checkTurnstile(request(), "login_code"), null);
  });
});
