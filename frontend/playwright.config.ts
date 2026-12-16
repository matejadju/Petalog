import type { PlaywrightTestConfig } from "@playwright/test";

export default {
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./e2e/setup.mjs",
  outputDir: "./e2e/artifacts/results",
  reporter: [["list"], ["html", { outputFolder: "e2e/artifacts/report", open: "never" }]],
  forbidOnly: true,
  workers: 1,
  retries: 0,
  use: {
    browserName: "chromium",
    baseURL: "http://127.0.0.1:15173",
    video: "retain-on-failure",
  },
} satisfies PlaywrightTestConfig;
