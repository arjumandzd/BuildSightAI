import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "inspection.spec.js",
  timeout: 100000,
  expect: { timeout: 14000 },
  use: {
    channel: "chrome",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  },
  webServer: [
    {
      cwd: "../../buildsight-backend-source/buildsight-backend",
      command: ".venv\\Scripts\\python.exe -m uvicorn app.main:app --port 8018",
      env: {
        BUILDSIGHT_DATA_DIR: "data/browser-tests",
        DATABASE_URL: "sqlite:///data/browser-tests/tests.db",
      },
      url: "http://127.0.0.1:8018/health",
      timeout: 90000,
    },
    {
      command: "npm run dev -- --host localhost --port 5173 --strictPort",
      url: "http://localhost:5173",
      reuseExistingServer: true,
    },
  ],
});
