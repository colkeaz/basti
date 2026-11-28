import { defineConfig } from "@playwright/test";

const portValue = process.env.BASTI_E2E_PORT?.trim() || "3000";
const port = Number(portValue);
if (!/^\d+$/u.test(portValue) || port < 1 || port > 65_535) {
  throw new Error("Set BASTI_E2E_PORT to a port number from 1 to 65535.");
}
const baseURL = `http://127.0.0.1:${port}`;
const serverScript = process.env.CI ? "start" : "dev";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL },
  webServer: {
    command: `npm run ${serverScript} -- --port ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
