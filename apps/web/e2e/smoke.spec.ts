import { expect, test, type Page } from "@playwright/test";

interface DebugSnapshot {
  round: number;
  phase: string;
  current: number;
  winner: string | null;
  engine: boolean;
  bots: boolean;
}

const snapshot = (page: Page) => page.evaluate(() => (window.__dd ? window.__dd() : null)) as Promise<DebugSnapshot | null>;

let zoneKeysChecked = false;

/** Answer whatever the human is being asked, preferring cheap / safe choices. */
async function playHumanStep(page: Page): Promise<void> {
  const tryClick = async (testId: string) => {
    const el = page.getByTestId(testId);
    if (await el.isVisible().catch(() => false)) {
      if (await el.isEnabled().catch(() => false)) {
        await el.click({ timeout: 2_000 }).catch(() => undefined);
        return true;
      }
    }
    return false;
  };
  if (await tryClick("roll-button")) return;
  // City mode: an unzoned parcel asks for a zone first (one is pre-selected; pick homes explicitly).
  // The first time, check the picker is a real radio group: arrows move both choice and focus.
  if (!zoneKeysChecked && (await page.getByTestId("zone-residential").isVisible().catch(() => false))) {
    const radios = page.locator('.zone-picker [role="radio"]:enabled');
    const on = page.locator('.zone-picker [role="radio"][aria-checked="true"]');
    if ((await radios.count()) > 1 && (await on.count()) === 1) {
      zoneKeysChecked = true;
      const before = await on.getAttribute("data-testid");
      await on.focus();
      await page.keyboard.press("ArrowRight");
      const after = await on.getAttribute("data-testid");
      expect(after).not.toBe(before);
      await expect(page.getByTestId(after!)).toBeFocused();
    }
  }
  await tryClick("zone-residential");
  if (await tryClick("build-level-0")) return;
  if (await tryClick("skip-button")) return;
  if (await tryClick("pass-button")) return;
  if (await tryClick("pick-confirm")) return;
  const sell = page.locator('[data-testid^="sell-"]:enabled').first();
  if (await sell.isVisible().catch(() => false)) {
    await sell.click().catch(() => undefined);
    return;
  }
  await tryClick("bankrupt-button");
}

test("title → setup → match with 3 bots → roll and play a few rounds", async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /dice\s*dynasty/i })).toBeVisible();
  await page.getByTestId("play-button").click();

  await expect(page.getByRole("heading", { name: "New match" })).toBeVisible();
  await page.getByTestId("player-name").fill("Tester");
  await page.getByTestId("bot-count-3").click();
  await page.getByTestId("seed").fill("2024");
  await page.getByTestId("perk-shopkeeper").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("perk-shopkeeper")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("start-match").click();

  // Board + HUD render
  await expect(page.getByTestId("game-screen")).toBeVisible();
  await expect(page.locator("[data-testid=board-canvas] canvas")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-testid^="player-card-"]')).toHaveCount(4);
  await expect(page.getByTestId("player-card-p0")).toContainText("Tester");
  await expect(page.getByTestId("perk-badge-p0")).toHaveAttribute("aria-label", /Shopkeeper/);
  await expect(page.locator('[data-testid^="perk-badge-"]')).toHaveCount(4);
  await expect(page.getByTestId("round-counter")).toContainText("Round 1/");
  await expect(page.getByTestId("city-panel")).toContainText("Your city");

  // The human (seat 0) moves first: Roll works and the dice result is reported.
  const roll = page.getByTestId("roll-button");
  await expect(roll).toBeEnabled();
  await roll.click();
  await expect(page.getByTestId("ticker")).toContainText(/rolled \d \+ \d/, { timeout: 10_000 });

  const first = await snapshot(page);
  expect(first).not.toBeNull();
  if (!first?.engine) return; // fixture/demo mode: nothing more to drive

  // Skip animations and play until round 4 (or the game ends).
  await page.getByTestId("speed-skip").click();
  const deadline = Date.now() + 150_000;
  let snap = first;
  while (Date.now() < deadline) {
    snap = (await snapshot(page)) ?? snap;
    if (snap.winner || snap.round >= 4) break;
    if (snap.current === 0) await playHumanStep(page);
    await page.waitForTimeout(80);
  }
  expect(snap.winner !== null || snap.round >= 4).toBe(true);
  await expect(page.getByTestId("round-counter")).toContainText(/Round \d+\//);

  // Event log drawer opens and has entries.
  await page.getByTestId("log-button").click();
  await expect(page.getByTestId("event-log").locator("li").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("setup is remembered between visits", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("play-button").click();
  await page.getByTestId("player-name").fill("Remy");
  await page.getByTestId("bot-count-1").click();
  await page.getByTestId("start-match").click();
  await expect(page.getByTestId("game-screen")).toBeVisible();
  await page.reload();
  await page.getByTestId("play-button").click();
  await expect(page.getByTestId("player-name")).toHaveValue("Remy");
  await expect(page.getByTestId("bot-count-1")).toHaveAttribute("aria-checked", "true");
});

test("phone layout: compact HUD leaves the board the screen, next tiles fold out", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByTestId("play-button").click();
  await page.getByTestId("bot-count-3").click();
  await page.getByTestId("start-match").click();
  await expect(page.locator("[data-testid=board-canvas] canvas")).toBeVisible({ timeout: 30_000 });
  const cards = page.locator('[data-testid^="player-card-"]');
  await expect(cards).toHaveCount(4);
  // All four players fit on one row.
  const tops = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await expect(page.getByTestId("upcoming-strip")).toHaveCount(0);
  // First-game tips fold into a pill beside the next-tiles pill; neither covers the other.
  await expect(page.getByTestId("tip-toggle")).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("tip-toggle").click();
  await expect(page.getByTestId("tip")).toBeVisible();
  await expect(page.getByTestId("roll-button")).toBeVisible();
  await page.getByTestId("upcoming-toggle").click();
  await expect(page.getByTestId("upcoming-strip")).toBeVisible();
  await expect(page.getByTestId("roll-button")).toBeVisible();
});
