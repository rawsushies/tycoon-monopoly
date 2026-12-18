import { expect, test, type Page } from "@playwright/test";

interface Snap {
  round: number;
  phase: string;
  current: number;
  human: boolean;
  idle: boolean;
  cash: number[];
}

const snapshot = (page: Page) => page.evaluate(() => (window.__dd ? window.__dd() : null)) as Promise<Snap | null>;

/** Waits until it is the human's move and nothing is animating (bots never act then). */
async function waitForHumanIdle(page: Page): Promise<Snap> {
  await expect.poll(async () => {
    const s = await snapshot(page);
    return Boolean(s?.human && s.idle);
  }, { timeout: 90_000 }).toBe(true);
  return (await snapshot(page))!;
}

test("a match survives a page reload: Continue restores the same round and cash", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page.getByTestId("continue-button")).toHaveCount(0);
  await page.getByTestId("play-button").click();
  await page.getByTestId("bot-count-3").click();
  await page.getByTestId("seed").fill("777");
  await page.getByTestId("perk-baron").click();
  await page.getByTestId("start-match").click();
  await expect(page.getByTestId("game-screen")).toBeVisible();

  await page.getByTestId("speed-skip").click();
  await expect(page.getByTestId("roll-button")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("roll-button").click();
  const before = await waitForHumanIdle(page);

  await page.reload();
  const cont = page.getByTestId("continue-button");
  await expect(cont).toBeVisible();
  await expect(cont).toContainText(`Round ${before.round}`);
  await cont.click();
  await expect(page.getByTestId("game-screen")).toBeVisible();
  await expect(page.getByTestId("perk-badge-p0")).toHaveAttribute("aria-label", /Industrial Baron/);

  const after = await waitForHumanIdle(page);
  expect({ round: after.round, phase: after.phase, current: after.current, cash: after.cash }).toEqual({
    round: before.round,
    phase: before.phase,
    current: before.current,
    cash: before.cash,
  });
  await expect(page.getByTestId("round-counter")).toContainText(`Round ${before.round}/`);
  expect(errors).toEqual([]);
});

test("a damaged save is discarded with a toast", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("dice-dynasty:save:v1", "{broken"));
  await page.reload();
  await expect(page.getByTestId("toast")).toContainText("Saved match discarded");
  await expect(page.getByTestId("continue-button")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("dice-dynasty:save:v1"))).toBeNull();
});
