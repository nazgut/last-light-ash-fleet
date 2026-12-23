import { LEGACY_UNLOCKS, metaLevelForXp } from "./config";
import { storage } from "./storage";
import type { MetaState, SpeciesId } from "./types";
const META_KEY = "lastLight.meta";
const SPECIES = new Set<SpeciesId>(["human", "vesh", "krell", "myri", "orox"]);
export function defaultMeta(): MetaState { return { version: 1, xp: 0, level: 1, runs: 0, bestDistance: 0, victories: 0, seenSpecies: ["human"] }; }
export function loadMeta(): MetaState {
  const raw = storage.get<Partial<MetaState> | null>(META_KEY, null);
  if (!raw || raw.version !== 1) return defaultMeta();
  const xp = finiteNonNegative(raw.xp);
  const species = Array.isArray(raw.seenSpecies) ? raw.seenSpecies.filter((item): item is SpeciesId => typeof item === "string" && SPECIES.has(item as SpeciesId)) : [];
  return { version: 1, xp, level: metaLevelForXp(xp), runs: Math.floor(finiteNonNegative(raw.runs)), bestDistance: finiteNonNegative(raw.bestDistance), victories: Math.floor(finiteNonNegative(raw.victories)), seenSpecies: Array.from(new Set<SpeciesId>(["human", ...species])) };
}
export function saveMeta(meta: MetaState): void { storage.set(META_KEY, meta); }
export function awardRun(previous: MetaState, run: { route: number; kills: number; crew: number; species: SpeciesId[]; victory: boolean }): { meta: MetaState; earnedXp: number; newUnlocks: string[] } {
  const earnedXp = Math.max(10, Math.floor(run.route * 1.4 + run.kills * 5 + run.crew * 8 + run.species.length * 12 + (run.victory ? 160 : 0)));
  const oldLevel = previous.level, xp = previous.xp + earnedXp, level = metaLevelForXp(xp);
  const meta: MetaState = { version: 1, xp, level, runs: previous.runs + 1, bestDistance: Math.max(previous.bestDistance, run.route), victories: previous.victories + (run.victory ? 1 : 0), seenSpecies: Array.from(new Set<SpeciesId>([...previous.seenSpecies, ...run.species])) };
  saveMeta(meta);
  return { meta, earnedXp, newUnlocks: LEGACY_UNLOCKS.filter((unlock) => unlock.level > oldLevel && unlock.level <= level).map((unlock) => unlock.name) };
}
export function resetMeta(): void { storage.remove(META_KEY); }
function finiteNonNegative(value: unknown): number { return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0; }
