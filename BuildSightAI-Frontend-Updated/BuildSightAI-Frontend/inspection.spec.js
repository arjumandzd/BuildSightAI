import { Buffer } from "node:buffer";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test("phone layout and complete inspection", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  async function nav(name) {
    await button("Navigation").click();
    await page.getByRole("navigation").getByText(name, { exact: true }).click();
  }
  await page.goto("http://localhost:5173");
  await button("Server").click();
  await page.getByLabel("API base URL").fill("http://127.0.0.1:8018");
  await button("Save and reconnect").click();
  await expect(
    page.getByText("Connected to the BuildSight AI FastAPI backend."),
  ).toBeVisible();
  await nav("Buildings");
  const name = "QA " + Date.now();
  await page.getByPlaceholder("e.g. Engineering Block").fill(name);
  await button("Register Building").click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await nav("Upload Scan");
  const select = page.getByRole("combobox");
  await select.selectOption({ index: 1 });
  const input = page.locator("input[type=file]");
  const fixture = (body) =>
    input.setInputFiles({
      name: "bad.ply",
      mimeType: "",
      buffer: Buffer.from(body),
    });
  await fixture("");
  await expect(page.getByText(/file is empty/)).toBeVisible();
  await fixture(
    "ply\nformat ascii 1.0\nelement vertex 1\nproperty float opacity\nend_header\n0",
  );
  await expect(page.getByText(/Gaussian splat/)).toBeVisible();
  const root =
    "../../buildsight-backend-source/buildsight-backend/data/test-room/";
  for (const file of ["before.ply", "after.ply"]) {
    await input.setInputFiles(root + file);
    await expect(page.getByText("48,000").first()).toBeVisible();
    if (file === "before.ply") {
      await page.route("**/buildings/*/scans", (route) => route.abort(), {
        times: 1,
      });
      await button("Upload Scan").click();
      await button("Retry upload").click();
    } else await button("Upload Scan").click();
    await expect(page.getByText(/Upload confirmed/)).toBeVisible();
  }
  await nav("3D Viewer");
  await page.getByRole("combobox").first().selectOption({ index: 1 });
  await page.getByRole("combobox").last().selectOption({ index: 1 });
  await button("Reset view").click();
  await expect(page.locator("canvas")).toBeVisible();
  await nav("Geometric Analysis");
  await select.selectOption({ index: 1 });
  await page.getByRole("checkbox").check();
  for (const [i, n] of [5, 4, 3].entries())
    await page
      .getByRole("spinbutton")
      .nth(i + 2)
      .fill(String(n));
  await button("Run analysis").click();
  await expect(page.getByText("Plane inliers")).toBeVisible();
  await nav("Scan Comparison");
  const choices = page.getByRole("combobox");
  await choices.first().selectOption({ index: 1 });
  await choices.nth(1).selectOption({ index: 2 });
  await choices.last().selectOption({ index: 1 });
  await page.getByRole("spinbutton").first().fill("0.02");
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/inspections") && r.request().method() === "POST",
  );
  await button("Run ICP Comparison").click();
  const row = await (await saved).json();
  await expect(page.getByText("ICP fitness")).toBeVisible();
  await expect(page.getByText("Moderate", { exact: true })).toBeVisible();
  await expect(page.getByText(row.result.recommendation)).toBeVisible();
  await page.screenshot({ path: "data/comparison.png", fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.reload();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await nav("Inspection Reports");
  await page.getByPlaceholder("Enter inspection ID").fill(String(row.id));
  await button("Open Inspection").click();
  await expect(page.getByText("Maximum deviation")).toBeVisible();
  const download = page.waitForEvent("download");
  await button("Download report").click();
  const txt = readFileSync(await (await download).path(), "utf8");
  expect(txt).toContain("Inspection " + row.id);
  expect(txt).toContain("Screening: Moderate");
  expect(txt).toContain(row.result.recommendation);
  const d = row.result.deviation;
  for (const n of [d.mean_m, d.median_m, d.p95_m, d.max_m]) {
    expect(txt).toContain(n.toFixed(5));
    expect(txt).toContain((1000 * n).toFixed(2));
    await expect(
      page.getByText((1000 * n).toFixed(2) + " mm", { exact: true }).first(),
    ).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("large binary preview samples display only", async ({ page }) => {
  await page.goto("http://localhost:5173");
  await page.getByRole("button", { name: "Server", exact: true }).click();
  await page.getByLabel("API base URL").fill("http://127.0.0.1:8018");
  await page.getByText("Save and reconnect").click();
  await expect(
    page.getByText("Connected to the BuildSight AI FastAPI backend."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Navigation" }).click();
  await page.getByRole("navigation").getByText("Upload Scan").click();
  if ((await page.getByRole("combobox").locator("option").count()) === 1) {
    await page.request.post("http://127.0.0.1:8018/buildings", {
      data: { name: "QA large" },
    });
    await page.getByTitle("Refresh backend data").click();
  }
  await page.getByRole("combobox").selectOption({ index: 1 });
  const source = readFileSync(
    "../../buildsight-backend-source/buildsight-backend/data/test-room/before.ply",
  );
  const offset = source.indexOf("end_header\n") + 11;
  const bytes = Buffer.concat([
    Buffer.from(
      source
        .subarray(0, offset)
        .toString()
        .replace("vertex 48000", "vertex 528000"),
    ),
    ...Array(11).fill(source.subarray(offset)),
  ]);
  await page.locator("input[type=file]").setInputFiles({
    name: "large.ply",
    mimeType: "application/octet-stream",
    buffer: bytes,
  });
  await expect(page.getByText("500,000")).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("528,000")).toBeVisible();
  const response = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/scans"),
  );
  await page
    .getByRole("main")
    .getByRole("button", { name: "Upload Scan", exact: true })
    .click();
  const meta = await (await response).json();
  expect(meta.point_count).toBe(528000);
  const original = await page.request.get(
    "http://127.0.0.1:8018" + meta.download_url,
  );
  expect((await original.body()).equals(bytes)).toBe(true);
});
