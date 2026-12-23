export type Phase = "title" | "running" | "paused" | "event" | "gameover" | "victory";
export type SkillId = "engineering" | "gunnery" | "science" | "medical";
export type RoomKind = "reactor" | "lifeSupport" | "water" | "food" | "infirmary" | "shield" | "munitions" | "engine";
export type WeaponId = "pulse" | "scatter" | "rail" | "missile";
export type SpeciesId = "human" | "vesh" | "krell" | "myri" | "orox";
export type EnemyKind = "drone" | "interceptor" | "bomber" | "carrier";
export type ResourceKey = "fuel" | "water" | "food" | "air" | "ammo" | "scrap";
export interface Skill { xp: number; level: number }
export interface CrewMember { id: string; name: string; species: SpeciesId; health: number; assignment: RoomKind | null; skills: Record<SkillId, Skill> }
export interface Room { id: string; kind: RoomKind; damaged: boolean; online: boolean; assignedCrew: string | null }
export interface WeaponState { id: WeaponId; installed: boolean; cooldown: number }
export interface Enemy { id: number; kind: EnemyKind; x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; radius: number; cooldown: number; special: number; age: number }
export interface Projectile { id: number; friendly: boolean; x: number; y: number; vx: number; vy: number; damage: number; life: number; radius: number; kind: WeaponId | "enemy"; pierce: number; lastHit: number }
export interface Pickup { id: number; kind: "scrap" | "fuel" | "water" | "ammo"; x: number; y: number; amount: number; life: number }
export interface EventOption { id: string; label: string; detail: string }
export interface EncounterEvent { id: string; title: string; body: string; options: EventOption[] }
export interface MetaState { version: 1; xp: number; level: number; runs: number; bestDistance: number; victories: number; seenSpecies: SpeciesId[] }
export interface RunRewards { earnedXp: number; kills: number; distance: number; newUnlocks: string[] }
export interface FxEvent { type: "shot" | "hit" | "explosion" | "pickup" | "build" | "warning"; x: number; y: number; color?: string }
export interface Controls { x: number; y: number; aimX: number; aimY: number; fire: boolean; boost: boolean }
export interface UiSnapshot {
  phase: Phase; time: number; route: number; routeGoal: number; sector: number; hull: number; maxHull: number; shield: number; maxShield: number;
  fuel: number; water: number; food: number; air: number; ammo: number; scrap: number; powerUsed: number; powerCap: number; pursuit: number;
  selectedWeapon: WeaponId; weapons: WeaponState[]; crew: CrewMember[]; rooms: Room[]; enemies: Enemy[]; projectiles: Projectile[]; pickups: Pickup[];
  player: { x: number; y: number; angle: number }; event: EncounterEvent | null; notice: string; log: string[]; uiTier: number; kills: number; meta: MetaState; rewards: RunRewards | null; muted: boolean;
}
export interface BalanceResult { seed: number; outcome: "victory" | "gameover"; time: number; kills: number; hull: number; fuel: number; water: number }
