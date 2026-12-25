import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.goto("http://127.0.0.1:5173");
  await page.getByLabel("Settings").click();
  await page.getByLabel("API base URL").fill("http://127.0.0.1:8017");
  await page.getByText("Save and test").click();
});
for (const name of ["room-Y.ply", "room-Z.pcd"]) {
  test(name, async ({ page }) => {
    await expect(page.getByText("Server · Connected")).toBeVisible();
    await page.getByText("Import scan file").click();
    await page
      .locator("input[type=file]")
      .setInputFiles("../data/samples/" + name);
    await page.getByLabel("Building ID").fill("B1");
    if (name.includes("-Z"))
      await page.getByText("Z up", { exact: true }).click();
    await page.getByText("Review scan").click();
    await expect(page.getByText("5.00 × 4.00 × 3.00 m")).toBeVisible({
      timeout: 15000,
    });
    await page.getByLabel("Reset camera").click();
    await page.getByText("Upload scan", { exact: true }).click();
    await expect(page.getByText("Uploaded scan")).toBeVisible();
    await expect(page.locator("canvas")).toBeVisible();
    await page.reload();
    await page.getByText(name.split(".")[0]).click();
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.getByText("60,000")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
}
test("large display sample preserves upload", async ({ page }) => {
  const { readFileSync } = await import("node:fs");
  const sample = readFileSync("../data/samples/room-Y.ply");
  const start = sample.indexOf("end_header\n") + "end_header\n".length;
  const header = Buffer.from(
    sample
      .subarray(0, start)
      .toString()
      .replace("vertex 60000", "vertex 540000"),
  );
  const buffer = Buffer.concat([
    header,
    ...Array(9).fill(sample.subarray(start)),
  ]);

  await page.getByText("Import scan file").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "large.ply",
    mimeType: "application/octet-stream",
    buffer,
  });
  await page.getByLabel("Building ID").fill("Large");
  await page.getByText("Review scan").click();
  await expect(page.getByText(/500,000 shown/)).toBeVisible({ timeout: 15000 });
  await page.getByText("Upload scan", { exact: true }).click();
  await expect(page.getByText("Uploaded scan")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("540,000")).toBeVisible();
  await expect(page.getByText(/500,000 shown/)).toBeVisible({ timeout: 15000 });
});
