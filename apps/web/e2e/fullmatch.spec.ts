import { expect, test, type Page } from "@playwright/test";

/** Test ids of the human's controls, in the order a cautious player would press them. */
const CONTROLS = ["roll-button", "build-level-1", "build-level-0", "pick-confirm", "pass-button", "skip-button", "bankrupt-button"];

/**
 * One round trip: find the first visible, enabled control and press it with a real click.
 * Before building on an unzoned parcel, pick a zone (rotating so every zone gets used).
 */
async function humanStep(page: Page, turn: number): Promise<string | null> {
  const zones = ["zone-residential", "zone-commercial", "zone-industrial", "zone-civic"];
  const found = await page.evaluate(
    ({ ids, zone }) => {
      const usable = (id: string) => {
        const el = document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
        return !!el && !el.disabled && el.offsetParent !== null;
      };
      const sell = document.querySelector<HTMLButtonElement>('[data-testid^="sell-"]:not(:disabled)');
      return {
        zone: usable(zone) ? zone : null,
        id: ids.find(usable) ?? (sell ? sell.dataset.testid! : null),
      };
    },
    { ids: CONTROLS, zone: zones[turn % zones.length]! },
  );
  if (!found.id) return null;
  if (found.zone && found.id.startsWith("build-level")) await page.getByTestId(found.zone).click();
  await page.getByTestId(found.id).click({ timeout: 5_000 });
  return found.id;
}

test("a whole match at Skip speed plays through to the game-over screen", async ({ page }) => {
  test.setTimeout(170_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /city tycoon/i })).toBeVisible();
  await page.getByTestId("play-button").click();
  await page.getByTestId("bot-count-3").click();
  // Each rival mayor shows a personality.
  for (const seat of [1, 2, 3]) await expect(page.getByTestId(`bot-style-${seat}`)).not.toBeEmpty();
  await page.getByTestId("seed").fill("11");
  await page.getByTestId("start-match").click();
  await expect(page.locator("[data-testid=board-canvas] canvas")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("speed-skip").click();

  let turn = 0;
  let stuckSince = 0;
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    const snap = await page.evaluate(() => window.__dd?.() ?? null);
    expect(snap).not.toBeNull();
    if (snap!.winner) break;
    expect(snap!.lastError).toBeNull();
    if (!snap!.human || !snap!.idle) {
      stuckSince = 0;
      await page.waitForTimeout(25);
      continue;
    }
    const pressed = await humanStep(page, turn);
    if (pressed === "roll-button") turn++;
    if (pressed) {
      stuckSince = 0;
      continue;
    }
    // The human's turn with nothing to press is a dead end.
    stuckSince ||= Date.now();
    expect(Date.now() - stuckSince, `no control for phase ${snap!.phase}`).toBeLessThan(4_000);
    await page.waitForTimeout(50);
  }

  const end = await page.evaluate(() => window.__dd?.() ?? null);
  expect(end?.winner).toBeTruthy();
  expect(end?.phase).toBe("gameOver");
  await expect(page.getByTestId("game-over")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("play-again")).toBeVisible();
  expect(turn).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});
