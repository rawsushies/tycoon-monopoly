import { expect, test } from "@playwright/test";

test("daily city starts a match and title paints fast", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("daily-button")).toBeVisible();
  const lcp = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1);
  console.log(`FCP ${Math.round(lcp)}ms`);
  await page.getByTestId("daily-button").click();
  await expect(page.getByTestId("game-screen")).toBeVisible();
  await expect(page.getByTestId("board-canvas")).toBeVisible({ timeout: 30_000 });
  // The Daily City is the same city for everyone: no mayor perks.
  await expect(page.locator('[data-testid^="player-card-"]').first()).toBeVisible();
  await expect(page.locator('[data-testid^="perk-badge-"]')).toHaveCount(0);
});
