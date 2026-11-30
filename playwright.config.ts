import { defineConfig, devices } from "@playwright/test"

const baseURL = process.env.MEDHAVEN_BASE_URL || "https://medhaven.onrender.com"
const storageState = process.env.MEDHAVEN_AUTH_STORAGE_STATE

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"], ["json", { outputFile: "test-results/playwright-results.json" }]],
  outputDir: "test-results",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  projects: [
    {
      name: "production-public",
      testMatch: /recovery-production\.spec\.ts/,
    },
    ...(storageState
      ? [
          {
            name: "production-authenticated",
            testMatch: /recovery-authenticated\.spec\.ts/,
            use: { storageState },
          },
        ]
      : []),
  ],
})
