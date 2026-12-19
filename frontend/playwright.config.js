import { defineConfig } from "@playwright/test";
import path from "node:path";
import os from "node:os";
import { randomUUID } from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const python = path.join(
  root,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const baseURL = "http://127.0.0.1:4312";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  retries: 0,
  timeout: 35000,
  expect: { timeout: 5000 },
  reporter: "list",
  use: {
    baseURL,
    actionTimeout: 5000,
    channel: process.env.PRELUDE_BROWSER || "chrome",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    cwd: root,
    command:
      '"' +
      python +
      '" -m uvicorn backend.app:app --host 127.0.0.1 --port 4312 --no-access-log',
    url: baseURL + "/api/v1/health",
    reuseExistingServer: false,
    env: {
      PRELUDE_DB: path.join(
        os.tmpdir(),
        "prelude-test-" + randomUUID() + ".sqlite",
      ),
      PRELUDE_SEED: "1",
      HINDSIGHT_API_KEY: "",
      GROQ_API_KEY: "",
      GUEST_HINDSIGHT_API_KEY: "",
      GUEST_GROQ_API_KEY: "",
    },
  },
});
