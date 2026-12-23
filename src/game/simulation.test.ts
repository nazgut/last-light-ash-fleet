import { describe, expect, it } from "vitest";
import { GAME_CONFIG, WEAPON_DEFS } from "./config";
import { defaultMeta } from "./meta";
import { GameSimulation } from "./simulation";
import type { BalanceResult, Controls, Enemy } from "./types";

const idle: Controls = { x: 0, y: 0, aimX: 100, aimY: 0, fire: false, boost: false };

function advance(sim: GameSimulation, seconds: number, controls: Controls = idle): void {
  const steps = Math.ceil(seconds * 60);
  for (let i = 0; i < steps; i += 1) {
    if (sim.phase === "event") sim.chooseEvent(sim.event?.options[0].id ?? "leave");
    if (sim.phase !== "running") break;
    sim.update(1 / 60, controls);
  }
}

describe("deterministic survival simulation", () => {
  it("starts with battle damage and a damaged life-support room", () => {
    const sim = new GameSimulation(defaultMeta(), 42);
    sim.start(42);
    expect(sim.hull).toBeLessThan(sim.maxHull);
    expect(sim.rooms.find((room) => room.kind === "lifeSupport")?.damaged).toBe(true);
    expect(sim.crew).toHaveLength(4);
  });

  it("replays the same seed and inputs exactly", () => {
    const a = new GameSimulation(defaultMeta(), 1234);
    const b = new GameSimulation(defaultMeta(), 1234);
    a.start(1234); b.start(1234);
    const controls = { ...idle, x: 0.6, y: -0.8, fire: true };
    advance(a, 8, controls); advance(b, 8, controls);
    expect(a.snapshot()).toEqual(b.snapshot());
  });

  it("burns fuel and per-crew water while underway", () => {
    const sim = new GameSimulation(defaultMeta(), 2);
    sim.start(2);
    const fuel = sim.fuel;
    const water = sim.water;
    advance(sim, 2, { ...idle, x: 1 });
    expect(sim.fuel).toBeLessThan(fuel);
    expect(sim.water).toBeLessThan(water);
    expect(sim.player.x).toBeGreaterThan(0);
  });

  it("gives matching racial station experience faster", () => {
    const sim = new GameSimulation(defaultMeta(), 3);
    sim.start(3);
    sim.scrap = 100;
    expect(sim.buildRoom("munitions")).toBe(true);
    const krell = sim.crew.find((member) => member.species === "krell")!;
    const human = sim.crew.find((member) => member.species === "human")!;
    sim.assignCrew(krell.id, "munitions");
    advance(sim, 10);
    const krellXp = krell.skills.gunnery.xp;
    sim.assignCrew(human.id, "munitions");
    advance(sim, 8);
    expect(krellXp / 10).toBeGreaterThan(human.skills.gunnery.xp / 8);
  });

  it("never exceeds reactor capacity when rooms compete for power", () => {
    const sim = new GameSimulation(defaultMeta(), 4);
    sim.start(4);
    sim.scrap = 500;
    sim.repairRoom("lifeSupport");
    for (const room of ["water", "food", "infirmary", "shield", "munitions"] as const) sim.buildRoom(room);
    advance(sim, 1);
    expect(sim.powerUsed).toBeLessThanOrEqual(sim.powerCap);
    expect(sim.rooms.some((room) => !room.online && !room.damaged)).toBe(true);
  });

  it("installs and fires the scattergun with real ammo cost and five pellets", () => {
    const sim = new GameSimulation(defaultMeta(), 5);
    sim.start(5);
    const scrap = sim.scrap;
    expect(sim.installWeapon("scatter")).toBe(true);
    expect(sim.scrap).toBe(scrap - WEAPON_DEFS.scatter.scrapCost);
    const ammo = sim.ammo;
    sim.update(1 / 60, { ...idle, fire: true });
    expect(sim.projectiles.filter((shot) => shot.friendly)).toHaveLength(5);
    expect(sim.ammo).toBe(ammo - 1);
  });

  it("resolves RNG encounters and recruits new species", () => {
    const sim = new GameSimulation(defaultMeta(), 6);
    sim.start(6);
    sim.triggerEncounter("survivors");
    expect(sim.phase).toBe("event");
    const pursuit = sim.pursuit;
    sim.chooseEvent("rescue");
    expect(sim.phase).toBe("running");
    expect(sim.crew).toHaveLength(5);
    expect(sim.pursuit).toBe(pursuit + 8);
    for (let recruit = 0; recruit < 4; recruit += 1) {
      sim.triggerEncounter("survivors");
      sim.chooseEvent("rescue");
    }
    expect(new Set(sim.crew.map((member) => member.name)).size).toBe(sim.crew.length);
  });

  it("awards persistent legacy XP on death and victory", () => {
    const death = new GameSimulation(defaultMeta(), 7);
    death.start(7);
    death.hull = 0;
    advance(death, 0.1);
    expect(death.phase).toBe("gameover");
    expect(death.meta.runs).toBe(1);
    expect(death.rewards!.earnedXp).toBeGreaterThan(0);

    const victory = new GameSimulation(defaultMeta(), 8);
    victory.start(8);
    victory.route = GAME_CONFIG.ROUTE_GOAL - 0.01;
    advance(victory, 0.1);
    expect(victory.phase).toBe("victory");
    expect(victory.meta.victories).toBe(1);
  });

  it("caps hostile entities and projectiles under sustained pressure", () => {
    const sim = new GameSimulation(defaultMeta(), 9);
    sim.start(9);
    for (let i = 0; i < 120; i += 1) sim.spawnEnemy("carrier");
    expect(sim.enemies.length).toBe(GAME_CONFIG.MAX_ENEMIES);
    sim.hull = 1e9;
    advance(sim, 5);
    expect(sim.enemies.length).toBeLessThanOrEqual(GAME_CONFIG.MAX_ENEMIES);
    expect(sim.projectiles.length).toBeLessThanOrEqual(GAME_CONFIG.MAX_PROJECTILES);
  });
});

describe("balance: autonomous complete-run batch", () => {
  it("produces escapable but non-guaranteed seeded runs", () => {
    const results: BalanceResult[] = [];
    for (let seed = 100; seed < 112; seed += 1) results.push(runBalancePilot(seed));
    const victories = results.filter((result) => result.outcome === "victory").length;
    const sortedRoutes = results.map((result) => result.time).sort((a, b) => a - b);
    console.table(results.map(({ seed, outcome, time, kills, hull, fuel, water }) => ({ seed, outcome, time: +time.toFixed(1), kills, hull: +hull.toFixed(1), fuel: +fuel.toFixed(1), water: +water.toFixed(1) })));
    expect(results.every((result) => Number.isFinite(result.hull) && Number.isFinite(result.fuel))).toBe(true);
    expect(sortedRoutes[Math.floor(sortedRoutes.length / 2)]).toBeGreaterThan(45);
    expect(victories).toBeGreaterThan(0);
    expect(victories).toBeLessThan(results.length);
  }, 30_000);
});

function runBalancePilot(seed: number): BalanceResult {
  const sim = new GameSimulation(defaultMeta(), seed);
  sim.start(seed);
  sim.repairRoom("lifeSupport");
  sim.buildRoom("water");
  const human = sim.crew.find((member) => member.species === "human")!;
  const myri = sim.crew.find((member) => member.species === "myri")!;
  const vesh = sim.crew.find((member) => member.species === "vesh")!;
  sim.assignCrew(human.id, "engine");
  sim.assignCrew(myri.id, "lifeSupport");
  sim.assignCrew(vesh.id, "reactor");
  for (let step = 0; step < 60 * 320 && (sim.phase === "running" || sim.phase === "event"); step += 1) {
    if (sim.phase === "event") {
      const preferred: Record<string, string> = { survivors: "rescue", cache: "supplies", merchant: "leave", ionStorm: "around", pilgrims: "charts", derelict: "tow", minefield: "drift", spores: "cultivate", hunter: "evade" };
      sim.chooseEvent(preferred[sim.event!.id] ?? sim.event!.options[0].id);
      continue;
    }
    if (step % 120 === 0) managePilotShip(sim);
    const target = nearestEnemy(sim.enemies, sim.player.x, sim.player.y);
    const orbitAngle = sim.time * 0.52 + seed;
    const controls: Controls = {
      x: Math.cos(orbitAngle), y: Math.sin(orbitAngle),
      aimX: target?.x ?? sim.player.x + 100, aimY: target?.y ?? sim.player.y,
      fire: Boolean(target), boost: sim.fuel > 24 && sim.pursuit > 65,
    };
    sim.update(1 / 60, controls);
  }
  return {
    seed, outcome: sim.phase === "victory" ? "victory" : "gameover", time: sim.time,
    kills: sim.kills, hull: sim.hull, fuel: sim.fuel, water: sim.water,
  };
}

function managePilotShip(sim: GameSimulation): void {
  if (sim.hull < sim.maxHull * 0.62 && sim.scrap >= 12) sim.repairHull();
  for (const room of sim.rooms) if (room.damaged && sim.scrap >= 8) sim.repairRoom(room.id);
  if (!sim.rooms.some((room) => room.kind === "food") && sim.scrap >= 34) sim.buildRoom("food");
  if (!sim.rooms.some((room) => room.kind === "shield") && sim.scrap >= 42) sim.buildRoom("shield");
  if (!sim.rooms.some((room) => room.kind === "munitions") && sim.scrap >= 36) sim.buildRoom("munitions");
  const shield = sim.rooms.find((room) => room.kind === "shield" && room.online);
  if (shield && !shield.assignedCrew) {
    const free = sim.crew.find((member) => member.health > 0 && !member.assignment);
    if (free) sim.assignCrew(free.id, "shield");
  }
}

function nearestEnemy(enemies: Enemy[], x: number, y: number): Enemy | undefined {
  let best: Enemy | undefined;
  let bestDistance = Infinity;
  for (const enemy of enemies) {
    const distance = (enemy.x - x) ** 2 + (enemy.y - y) ** 2;
    if (distance < bestDistance) { bestDistance = distance; best = enemy; }
  }
  return best;
}
