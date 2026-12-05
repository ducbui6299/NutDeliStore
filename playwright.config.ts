import { defineConfig, devices } from "@playwright/test";
import { loadEnvFile } from "node:process";
loadEnvFile(".env.test");
const production = process.env.TEST_PRODUCTION === "true";
const apiPort = Number(process.env.API_PORT || 4001);
const webPort = Number(process.env.TEST_WEB_PORT || 3001);
const apiOrigin = "http://127.0.0.1:" + apiPort;
const webOrigin = "http://127.0.0.1:" + webPort;
export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: webOrigin,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: [
    {
      command: production
        ? "node --env-file=.env.test apps/api/dist/server.js"
        : "node --env-file=.env.test --import tsx apps/api/src/server.ts",
      url: apiOrigin + "/api/health",
      reuseExistingServer: false,
    },
    {
      command:
        "npm run " +
        (production ? "start" : "dev") +
        " -w @nutdeli/web -- --port " +
        webPort,
      url: webOrigin,
      env: { API_INTERNAL_URL: apiOrigin },
      reuseExistingServer: false,
    },
  ],
});
