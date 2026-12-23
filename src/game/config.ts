import type { RoomKind, SpeciesId, WeaponId } from "./types";
export const INPUT_CONFIG = { MOUSE_SENS_X: 0.0026, MOUSE_SENS_Y: 0.0022, INVERT_X: false, INVERT_Y: false } as const;
export const GAME_CONFIG = {
  STEP: 1/60, ROUTE_GOAL: 210, SECTOR_LENGTH: 35, PLAYER_SPEED: 220, BOOST_SPEED: 340, PLAYER_RADIUS: 18,
  MAX_ENEMIES: 80, MAX_PROJECTILES: 180, MAX_PICKUPS: 48, MAX_PARTICLES: 260,
  INITIAL_HULL: 62, INITIAL_FUEL: 68, INITIAL_WATER: 58, INITIAL_FOOD: 48, INITIAL_AIR: 76, INITIAL_AMMO: 30, INITIAL_SCRAP: 38,
  EVENT_FIRST_AT: 18, EVENT_MIN_GAP: 27, EVENT_MAX_GAP: 36,
} as const;
export const SPECIES: Record<SpeciesId, { name: string; trait: string; description: string; color: string; skill: "engineering"|"gunnery"|"science"|"medical"; xpMultiplier: number }> = {
  human: { name: "Human", trait: "Adaptive", description: "+15% experience at any station", color: "#e8edf2", skill: "science", xpMultiplier: 1.15 },
  vesh: { name: "Vesh", trait: "Current-reader", description: "+45% engineering experience", color: "#65d9d0", skill: "engineering", xpMultiplier: 1.45 },
  krell: { name: "Krell", trait: "War-bred", description: "+45% gunnery experience", color: "#ffab6b", skill: "gunnery", xpMultiplier: 1.45 },
  myri: { name: "Myri", trait: "Symbiotic", description: "+45% medical experience", color: "#c5a3ff", skill: "medical", xpMultiplier: 1.45 },
  orox: { name: "Orox", trait: "Deep memory", description: "+45% science experience", color: "#a8d76f", skill: "science", xpMultiplier: 1.45 },
};
export const ROOM_DEFS: Record<RoomKind, { name: string; short: string; description: string; cost: number; power: number; skill: "engineering"|"gunnery"|"science"|"medical"; color: string }> = {
  reactor: { name: "Reactor", short: "PWR", description: "Generates power; an engineer increases output.", cost: 40, power: 0, skill: "engineering", color: "#f5c96b" },
  lifeSupport: { name: "Life support", short: "AIR", description: "Restores breathable air for the crew.", cost: 22, power: 2, skill: "science", color: "#75d9e8" },
  water: { name: "Water recycler", short: "H₂O", description: "Recycles water; staffed production is faster.", cost: 20, power: 2, skill: "science", color: "#68aefc" },
  food: { name: "Hydroponics", short: "FOOD", description: "Grows food and slightly improves crew health.", cost: 24, power: 2, skill: "science", color: "#9bd979" },
  infirmary: { name: "Infirmary", short: "MED", description: "Heals injured crew; doctors accelerate recovery.", cost: 28, power: 3, skill: "medical", color: "#d6a6ff" },
  shield: { name: "Shield array", short: "SHLD", description: "Regenerates shields that absorb incoming fire.", cost: 32, power: 3, skill: "engineering", color: "#7f9cff" },
  munitions: { name: "Munitions fab", short: "AMMO", description: "Fabricates ammunition for heavy weapons.", cost: 26, power: 2, skill: "gunnery", color: "#ffab6b" },
  engine: { name: "Drive room", short: "DRV", description: "Lowers fuel burn and slows fleet pursuit.", cost: 30, power: 2, skill: "engineering", color: "#ffdf85" },
};
export const WEAPON_DEFS: Record<WeaponId, { name: string; description: string; cooldown: number; damage: number; speed: number; ammo: number; scrapCost: number; unlockLevel: number; color: string }> = {
  pulse: { name: "Pulse cannon", description: "Reliable energy bolts. No ammunition required.", cooldown: .24, damage: 13, speed: 650, ammo: 0, scrapCost: 0, unlockLevel: 1, color: "#78f6e5" },
  scatter: { name: "Scattergun", description: "Five close-range pellets. Brutal against drones.", cooldown: .72, damage: 8, speed: 540, ammo: 1, scrapCost: 20, unlockLevel: 1, color: "#ffbf78" },
  rail: { name: "Rail lance", description: "Slow, precise shot that punches through targets.", cooldown: 1.05, damage: 52, speed: 900, ammo: 2, scrapCost: 34, unlockLevel: 3, color: "#b9a0ff" },
  missile: { name: "Seeker rack", description: "Heavy area damage for carriers and dense packs.", cooldown: 1.5, damage: 68, speed: 390, ammo: 3, scrapCost: 42, unlockLevel: 5, color: "#ff7f76" },
};
export const LEGACY_UNLOCKS = [
  { level: 2, id: "hull", name: "Reinforced keel", description: "New runs begin with +18 maximum hull and +18 hull." },
  { level: 3, id: "rail", name: "Rail lance schematic", description: "Rail lances can be installed during a run." },
  { level: 4, id: "reactor", name: "Hot-start reactor", description: "New runs begin with +2 reactor output and +10 scrap." },
  { level: 5, id: "missile", name: "Seeker rack schematic", description: "Seeker racks can be installed during a run." },
  { level: 6, id: "crew", name: "Emergency cryopod", description: "A fifth crew member joins every new run." },
] as const;
export const CREW_NAMES = ["Iona Vale", "Tessik", "Brann Korr", "Sera Myr", "Oxo-7", "Mara Venn", "Khepri", "Ash Ren"];
export function xpForLevel(level: number): number { return 100 + Math.max(0, level - 1) * 45; }
export function metaLevelForXp(xp: number): number {
  let level = 1, remaining = Math.max(0, xp);
  while (level < 20 && remaining >= 120 + (level - 1) * 80) { remaining -= 120 + (level - 1) * 80; level += 1; }
  return level;
}
