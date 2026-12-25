import { test, expect } from "@playwright/test";
for (const name of ["room-Y.ply", "room-Z.pcd"]) {
  test(name, async ({ page }) => {
    await page.goto("http://127.0.0.1:5173");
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
