import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 90000,
  expect: { timeout: 20000 },
  testDir: "e2e",
  outputDir: "../data/test-results",
  use: {
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: [
    {
      command:
        "..\\.venv\\Scripts\\python.exe -m uvicorn app.main:app --app-dir ../backend --port 8017",
      env: { SCAN_ROOT: "../data/e2e" },
      url: "http://127.0.0.1:8017/api/health",
      timeout: 90000,
    },
    {
      command:
        "npx --no-install vite preview --host 127.0.0.1 --port 5173 --strictPort",

      url: "http://127.0.0.1:5173",
    },
  ],
});
