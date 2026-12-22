import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 45000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4179",
    headless: true,
    // Opt in to an installed Edge for local checks without downloading another browser.
    channel: process.env.PLAYWRIGHT_CHANNEL === "msedge" ? "msedge" : undefined,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node deploy/server.mjs",
    env: { STATIC_ROOT: "dist", PORT: "4179" },
    url: "http://127.0.0.1:4179",
    reuseExistingServer: false,
  },
});
