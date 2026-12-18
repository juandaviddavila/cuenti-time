import assert from "node:assert/strict";
import { test } from "node:test";

interface WebpackConfig {
  resolve: { alias: Record<string, unknown> };
}
interface NextConfig {
  webpack: (config: WebpackConfig, options: { dev: boolean; isServer: boolean; config: object }) => WebpackConfig;
}

test("the browser-only face library is left out of the server bundle only", async () => {
  // next-pwa is disabled in development, so only the project's own webpack hook runs.
  Object.assign(process.env, { NODE_ENV: "development" });
  const config = (await import("../next.config.mjs")).default as unknown as NextConfig;
  const aliasFor = (isServer: boolean) =>
    config.webpack({ resolve: { alias: {} } }, { dev: false, isServer, config: {} }).resolve.alias;

  assert.equal(aliasFor(true)["@vladmandic/face-api"], false);
  assert.ok(!("@vladmandic/face-api" in aliasFor(false)));
});
