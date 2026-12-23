import { expect, test } from "@playwright/test";

test("complete gameplay and management flow remains playable through both endings", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto("/");
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  await expect(page.getByTestId("start-game")).toBeVisible();
  await page.screenshot({ path: "verification-shots/e2e-title.png" });

  await page.getByTestId("start-game").click();
  await expect(page.getByText("ACTIVE WEAPON")).toBeVisible();
  await expect(page.getByTestId("mini-deck")).toBeVisible();
  await page.getByTestId("mini-deck").getByTestId("crew-token-crew-1").click();
  await page.getByTestId("mini-deck").getByTestId("room-engine").click();
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.crew[0].assignment)).toBe("engine");
  const before = await page.evaluate(() => window.__gameProbe!());
  await page.keyboard.down("KeyW"); await page.waitForTimeout(250); await page.keyboard.up("KeyW");
  const after = await page.evaluate(() => window.__gameProbe!());
  expect(after.y).toBeLessThan(before.y);
  await page.mouse.move(1000, 430); await page.mouse.down(); await page.waitForTimeout(350); await page.mouse.up();
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.ammo)).toBe(30);

  await page.getByRole("button", { name: "Pause game" }).click();
  await expect(page.getByText("Drift. Breathe. Decide.")).toBeVisible();
  const pausedTime = await page.evaluate(() => window.__lastLight!.controller.simulation.time);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.time)).toBe(pausedTime);
  await page.getByRole("button", { name: /RESUME/ }).click();

  await page.evaluate(() => window.__lastLight!.controller.simulation.triggerEncounter("survivors"));
  await expect(page.getByTestId("event-modal")).toBeVisible();
  await page.getByRole("button", { name: /Bring them aboard/ }).click();
  await expect(page.getByTestId("event-modal")).toHaveCount(0);
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.crew.length)).toBe(5);

  await page.evaluate(() => window.__lastLight!.advance(19));
  await page.getByRole("button", { name: /CREW/ }).click();
  await expect(page.getByTestId("crew-panel")).toBeVisible();
  await page.getByTestId("full-deck").getByTestId("crew-token-crew-1").click();
  await page.getByTestId("full-deck").getByTestId("room-lifeSupport").click();
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.crew[0].assignment)).toBe("lifeSupport");
  await page.getByRole("button", { name: "Close panel" }).click();

  await page.evaluate(() => window.__lastLight!.advance(19));
  await page.getByRole("button", { name: /SHIP/ }).click();
  await expect(page.getByTestId("ship-panel")).toBeVisible();
  await page.getByRole("button", { name: /Water recycler/ }).click();
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.rooms.some((room) => room.kind === "water"))).toBe(true);
  await page.screenshot({ path: "verification-shots/e2e-rooms.png" });
  await page.getByRole("button", { name: "Close panel" }).click();

  await page.evaluate(() => {
    const sim = window.__lastLight!.controller.simulation;
    sim.scrap = 100;
    window.__lastLight!.advance(19);
  });
  await page.getByRole("button", { name: /WEAPONS/ }).click();
  await expect(page.getByTestId("weapons-panel")).toBeVisible();
  await page.getByRole("button", { name: /INSTALL · 20 SCRAP/ }).click();
  await page.getByRole("button", { name: "Close panel" }).click();
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.selectedWeapon)).toBe("scatter");

  await page.evaluate(() => window.__lastLight!.busy());
  await page.waitForTimeout(250);
  await page.screenshot({ path: "verification-shots/e2e-busy.png" });
  const frameStats = await page.evaluate(async () => {
    const intervals: number[] = [];
    let previous = performance.now();
    for (let i = 0; i < 120; i += 1) {
      await new Promise(requestAnimationFrame);
      const now = performance.now(); intervals.push(now - previous); previous = now;
    }
    intervals.sort((a, b) => a - b);
    return { medianMs: intervals[Math.floor(intervals.length / 2)], enemies: window.__lastLight!.controller.simulation.enemies.length };
  });
  console.log("Busy-scene frame timing", frameStats);
  expect(frameStats.medianMs).toBeLessThan(25);

  await page.evaluate(() => window.__lastLight!.lose());
  await expect(page.getByTestId("gameover-screen")).toBeVisible();
  await page.screenshot({ path: "verification-shots/e2e-gameover.png" });
  const savedXp = await page.evaluate(() => window.__lastLight!.controller.simulation.meta.xp);
  expect(savedXp).toBeGreaterThan(0);
  await page.reload();
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.meta.xp)).toBe(savedXp);

  await page.getByTestId("start-game").click();
  await page.evaluate(() => window.__lastLight!.win());
  await expect(page.getByTestId("victory-screen")).toBeVisible();
  await page.screenshot({ path: "verification-shots/e2e-victory.png" });
  await page.getByRole("button", { name: /FLY AGAIN/ }).click();
  await expect(page.getByText("ACTIVE WEAPON")).toBeVisible();
  expect(await page.evaluate(() => window.__lastLight!.controller.simulation.hull)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("compact viewport keeps the HUD and panels inside the screen", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto("/");
  await page.waitForFunction(() => window.__GAME_READY__ === true);
  await page.getByTestId("start-game").click();
  await page.evaluate(() => window.__lastLight!.advance(38));
  await page.getByRole("button", { name: /SHIP/ }).click();
  const bounds = await page.getByTestId("ship-panel").boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(800);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(600);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "verification-shots/e2e-compact.png" });
});
