import { CREW_NAMES, GAME_CONFIG, LEGACY_UNLOCKS, ROOM_DEFS, SPECIES, WEAPON_DEFS, xpForLevel } from "./config";
import { createEncounter, EVENT_DECK } from "./events";
import { awardRun, defaultMeta } from "./meta";
import { dailySeed, Rng } from "./rng";
import type {
  Controls, CrewMember, EncounterEvent, Enemy, EnemyKind, FxEvent, MetaState, Phase, Pickup,
  Projectile, ResourceKey, Room, RoomKind, RunRewards, SkillId, SpeciesId, UiSnapshot, WeaponId, WeaponState,
} from "./types";

const ROOM_POWER_PRIORITY: RoomKind[] = ["reactor", "lifeSupport", "engine", "shield", "infirmary", "water", "food", "munitions"];
const SPECIES_POOL: SpeciesId[] = ["vesh", "krell", "myri", "orox", "human"];
const RESOURCE_CAPS: Record<ResourceKey, number> = { fuel: 120, water: 120, food: 120, air: 100, ammo: 120, scrap: 999 };

export class GameSimulation {
  phase: Phase = "title";
  seed = 1;
  rng = new Rng(1);
  meta: MetaState;
  time = 0;
  route = 0;
  sector = 1;
  hull: number = GAME_CONFIG.INITIAL_HULL;
  maxHull = 100;
  shield = 0;
  maxShield = 45;
  fuel: number = GAME_CONFIG.INITIAL_FUEL;
  water: number = GAME_CONFIG.INITIAL_WATER;
  food: number = GAME_CONFIG.INITIAL_FOOD;
  air: number = GAME_CONFIG.INITIAL_AIR;
  ammo: number = GAME_CONFIG.INITIAL_AMMO;
  scrap: number = GAME_CONFIG.INITIAL_SCRAP;
  pursuit = 18;
  powerUsed = 0;
  powerCap = 6;
  player = { x: 0, y: 0, angle: -Math.PI / 2 };
  crew: CrewMember[] = [];
  rooms: Room[] = [];
  weapons: WeaponState[] = [];
  selectedWeapon: WeaponId = "pulse";
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  event: EncounterEvent | null = null;
  notice = "";
  log: string[] = [];
  kills = 0;
  rewards: RunRewards | null = null;
  uiTier = 0;
  muted = false;

  private nextId = 1;
  private spawnTimer = 5;
  private eventTimer: number = GAME_CONFIG.EVENT_FIRST_AT;
  private noticeTimer = 0;
  private fx: FxEvent[] = [];
  private lastSpecies: SpeciesId = "vesh";

  constructor(meta: MetaState = defaultMeta(), seed: number = dailySeed()) {
    this.meta = meta;
    this.reset(seed);
    this.phase = "title";
  }

  start(seed: number = dailySeed()): void {
    this.reset(seed);
    this.phase = "running";
    this.setNotice("Hull critical. Keep moving — WASD to fly, mouse to aim, click to fire.", 6);
  }

  private reset(seed: number): void {
    this.seed = seed;
    this.rng = new Rng(seed);
    this.time = 0;
    this.route = 0;
    this.sector = 1;
    this.maxHull = this.meta.level >= 2 ? 118 : 100;
    this.hull = GAME_CONFIG.INITIAL_HULL + (this.meta.level >= 2 ? 18 : 0);
    this.shield = 0;
    this.fuel = GAME_CONFIG.INITIAL_FUEL;
    this.water = GAME_CONFIG.INITIAL_WATER;
    this.food = GAME_CONFIG.INITIAL_FOOD;
    this.air = GAME_CONFIG.INITIAL_AIR;
    this.ammo = GAME_CONFIG.INITIAL_AMMO;
    this.scrap = GAME_CONFIG.INITIAL_SCRAP + (this.meta.level >= 4 ? 10 : 0);
    this.pursuit = 18;
    this.powerUsed = 0;
    this.powerCap = this.meta.level >= 4 ? 8 : 6;
    this.player = { x: 0, y: 0, angle: -Math.PI / 2 };
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.event = null;
    this.rewards = null;
    this.notice = "";
    this.log = ["Distress beacon offline. The enemy fleet is closing."];
    this.kills = 0;
    this.uiTier = 0;
    this.nextId = 1;
    this.spawnTimer = 5;
    this.eventTimer = GAME_CONFIG.EVENT_FIRST_AT;
    this.noticeTimer = 0;
    this.fx = [];
    this.lastSpecies = "vesh";
    this.crew = [];
    const startingSpecies: SpeciesId[] = ["human", "vesh", "krell", "myri"];
    if (this.meta.level >= 6) startingSpecies.push("orox");
    startingSpecies.forEach((species, index) => this.addCrew(species, CREW_NAMES[index]));
    this.rooms = [
      { id: "reactor", kind: "reactor", damaged: false, online: true, assignedCrew: this.crew[1]?.id ?? null },
      { id: "lifeSupport", kind: "lifeSupport", damaged: true, online: false, assignedCrew: null },
      { id: "engine", kind: "engine", damaged: false, online: true, assignedCrew: null },
    ];
    if (this.crew[1]) this.crew[1].assignment = "reactor";
    this.weapons = (Object.keys(WEAPON_DEFS) as WeaponId[]).map((id) => ({ id, installed: id === "pulse", cooldown: 0 }));
    this.selectedWeapon = "pulse";
    this.updateRooms(0);
  }

  togglePause(): void {
    if (this.phase === "running") this.phase = "paused";
    else if (this.phase === "paused") this.phase = "running";
  }

  update(dt: number, controls: Controls): void {
    if (this.phase !== "running") return;
    this.time += dt;
    this.sector = Math.min(6, Math.floor(this.route / GAME_CONFIG.SECTOR_LENGTH) + 1);
    const nextTier = Math.min(4, Math.floor(this.time / 18));
    if (nextTier !== this.uiTier) {
      this.uiTier = nextTier;
      const messages = ["", "Life-support telemetry restored.", "Fabricator and crew stations restored.", "Weapons network and encounter records restored.", "Long-range threat analysis restored."];
      this.setNotice(messages[nextTier], 4);
    }

    const engine = this.room("engine");
    const driveSkill = engine?.assignedCrew ? this.crewSkill(engine.assignedCrew, "engineering") : 1;
    const moving = Math.abs(controls.x) + Math.abs(controls.y) > 0.05;
    const boost = controls.boost && moving && this.fuel > 0;
    const engineEfficiency = engine?.online ? Math.min(0.35, 0.12 + driveSkill * 0.025) : 0;
    const fuelBurn = (0.075 + (moving ? 0.075 : 0) + (boost ? 0.24 : 0)) * (1 - engineEfficiency);
    this.fuel = Math.max(0, this.fuel - fuelBurn * dt);
    const speedScale = this.fuel > 0 ? 1 : 0.42;
    const speed = (boost ? GAME_CONFIG.BOOST_SPEED : GAME_CONFIG.PLAYER_SPEED) * speedScale;
    const magnitude = Math.hypot(controls.x, controls.y) || 1;
    this.player.x += (controls.x / magnitude) * speed * dt;
    this.player.y += (controls.y / magnitude) * speed * dt;
    this.player.angle = Math.atan2(controls.aimY - this.player.y, controls.aimX - this.player.x);
    this.route += dt * (this.fuel > 0 ? (engine?.online ? 1.04 : 1) : 0.45);

    let aliveCrewCount = 0;
    for (const member of this.crew) if (member.health > 0) aliveCrewCount += 1;
    this.water = Math.max(0, this.water - aliveCrewCount * 0.022 * dt);
    this.food = Math.max(0, this.food - aliveCrewCount * 0.014 * dt);
    this.air = Math.max(0, this.air - (0.026 + aliveCrewCount * 0.007) * dt);
    this.pursuit = clamp(this.pursuit + (0.12 + this.sector * 0.012 - (engine?.online ? 0.055 : 0) + (this.fuel <= 0 ? 0.28 : 0)) * dt, 0, 100);

    this.updateRooms(dt);
    this.updateCrew(dt);
    this.updateWeapons(dt, controls);
    this.updateSpawning(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);

    this.eventTimer -= dt;
    if (this.eventTimer <= 0 && this.route < GAME_CONFIG.ROUTE_GOAL - 5) this.triggerEncounter();
    if (this.noticeTimer > 0) {
      this.noticeTimer -= dt;
      if (this.noticeTimer <= 0) this.notice = "";
    }
    if (this.hull <= 0 || aliveCrewCount === 0) this.finish(false);
    else if (this.route >= GAME_CONFIG.ROUTE_GOAL) this.finish(true);
  }

  private updateRooms(dt: number): void {
    const reactor = this.room("reactor");
    const reactorCrew = reactor?.assignedCrew ? this.crewSkill(reactor.assignedCrew, "engineering") : 1;
    const basePower = this.meta.level >= 4 ? 8 : 6;
    this.powerCap = Math.max(2, (basePower + (reactor?.assignedCrew ? reactorCrew * 0.55 : 0)) * (reactor?.damaged ? 0.55 : 1));
    this.powerUsed = 0;
    for (const kind of ROOM_POWER_PRIORITY) {
      const room = this.room(kind);
      if (!room) continue;
      if (kind === "reactor") {
        room.online = true;
        continue;
      }
      const needed = ROOM_DEFS[kind].power;
      room.online = !room.damaged && this.powerUsed + needed <= this.powerCap;
      if (room.online) this.powerUsed += needed;
    }

    const water = this.room("water");
    if (water?.online) this.water = clamp(this.water + (0.065 + this.crewSkill(water.assignedCrew, "science") * 0.04) * dt, 0, 120);
    const food = this.room("food");
    if (food?.online) this.food = clamp(this.food + (0.05 + this.crewSkill(food.assignedCrew, "science") * 0.03) * dt, 0, 120);
    const life = this.room("lifeSupport");
    if (life?.online) this.air = clamp(this.air + (0.07 + this.crewSkill(life.assignedCrew, "science") * 0.035) * dt, 0, 100);
    const ammo = this.room("munitions");
    if (ammo?.online) this.ammo = clamp(this.ammo + (0.04 + this.crewSkill(ammo.assignedCrew, "gunnery") * 0.03) * dt, 0, 120);
    const infirmary = this.room("infirmary");
    if (infirmary?.online) {
      const healing = 0.3 + this.crewSkill(infirmary.assignedCrew, "medical") * 0.22;
      for (const member of this.crew) if (member.health > 0) member.health = Math.min(100, member.health + healing * dt);
    }
    const shield = this.room("shield");
    if (shield?.online) {
      this.maxShield = 40 + this.crewSkill(shield.assignedCrew, "engineering") * 6;
      this.shield = Math.min(this.maxShield, this.shield + (1.2 + this.crewSkill(shield.assignedCrew, "engineering") * 0.35) * dt);
    } else {
      this.maxShield = 45;
      this.shield = Math.max(0, this.shield - 0.2 * dt);
    }
  }

  private updateCrew(dt: number): void {
    for (const member of this.crew) {
      if (member.health <= 0) continue;
      if (this.water <= 0) member.health -= 0.75 * dt;
      if (this.food <= 0) member.health -= 0.2 * dt;
      if (this.air <= 0) member.health -= 1.5 * dt;
      if (member.assignment) {
        const skillId = ROOM_DEFS[member.assignment].skill;
        const trait = SPECIES[member.species];
        const multiplier = member.species === "human" ? trait.xpMultiplier : trait.skill === skillId ? trait.xpMultiplier : 1;
        const skill = member.skills[skillId];
        skill.xp += 1.5 * multiplier * dt;
        const needed = xpForLevel(skill.level);
        if (skill.xp >= needed && skill.level < 8) {
          skill.xp -= needed;
          skill.level += 1;
          this.setNotice(`${member.name} reached ${skillId} level ${skill.level}.`, 3);
        }
      }
      member.health = clamp(member.health, 0, 100);
    }
  }

  private updateWeapons(dt: number, controls: Controls): void {
    for (const weapon of this.weapons) weapon.cooldown = Math.max(0, weapon.cooldown - dt);
    if (!controls.fire) return;
    const state = this.weapons.find((weapon) => weapon.id === this.selectedWeapon);
    if (!state?.installed || state.cooldown > 0) return;
    const def = WEAPON_DEFS[state.id];
    if (this.ammo < def.ammo) {
      state.cooldown = 0.25;
      this.setNotice("Insufficient ammunition. Pulse cannon needs none.", 2);
      return;
    }
    this.ammo -= def.ammo;
    state.cooldown = def.cooldown * Math.max(0.65, 1 - this.bestGunnery() * 0.025);
    const baseAngle = this.player.angle;
    const pellets = state.id === "scatter" ? 5 : 1;
    for (let i = 0; i < pellets; i += 1) {
      const spread = state.id === "scatter" ? (i - 2) * 0.09 + this.rng.range(-0.018, 0.018) : 0;
      const angle = baseAngle + spread;
      const damage = def.damage * (1 + (this.bestGunnery() - 1) * 0.055);
      this.spawnProjectile(true, this.player.x + Math.cos(angle) * 25, this.player.y + Math.sin(angle) * 25, angle, def.speed, damage, state.id, state.id === "rail" ? 2 : 0);
    }
    this.fx.push({ type: "shot", x: this.player.x, y: this.player.y, color: def.color });
  }

  private updateSpawning(dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0 || this.enemies.length >= GAME_CONFIG.MAX_ENEMIES) return;
    const pressure = this.sector + this.pursuit / 35;
    this.spawnTimer = Math.max(1.35, 4.5 - pressure * 0.36) * this.rng.range(0.8, 1.18);
    const roll = this.rng.next();
    let kind: EnemyKind = "drone";
    if (this.sector >= 4 && roll > 0.9) kind = "carrier";
    else if (this.sector >= 2 && roll > 0.7) kind = "bomber";
    else if (roll > 0.43) kind = "interceptor";
    this.spawnEnemy(kind);
    if (this.sector >= 3 && this.rng.chance(0.22)) this.spawnEnemy("drone");
    if (this.pursuit >= 85) this.spawnEnemy("interceptor");
  }

  spawnEnemy(kind: EnemyKind, angle?: number): void {
    if (this.enemies.length >= GAME_CONFIG.MAX_ENEMIES) return;
    const a = angle ?? this.rng.range(0, Math.PI * 2);
    const distance = this.rng.range(460, 560);
    const hp = kind === "drone" ? 30 : kind === "interceptor" ? 46 : kind === "bomber" ? 88 : 190;
    const scale = 1 + (this.sector - 1) * 0.09;
    this.enemies.push({
      id: this.nextId++, kind,
      x: this.player.x + Math.cos(a) * distance,
      y: this.player.y + Math.sin(a) * distance,
      vx: 0, vy: 0, hp: hp * scale, maxHp: hp * scale,
      radius: kind === "drone" ? 13 : kind === "interceptor" ? 16 : kind === "bomber" ? 23 : 32,
      cooldown: this.rng.range(0.8, 2), special: 4, age: 0,
    });
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      enemy.age += dt;
      enemy.cooldown -= dt;
      enemy.special -= dt;
      const dx = this.player.x - enemy.x;
      const dy = this.player.y - enemy.y;
      const distance = Math.hypot(dx, dy) || 1;
      const nx = dx / distance;
      const ny = dy / distance;
      const speed = enemy.kind === "drone" ? 88 : enemy.kind === "interceptor" ? 128 : enemy.kind === "bomber" ? 54 : 38;
      const preferred = enemy.kind === "drone" ? 180 : enemy.kind === "interceptor" ? 240 : enemy.kind === "bomber" ? 340 : 390;
      const radial = clamp((distance - preferred) / 100, -0.45, 1);
      const orbit = enemy.kind === "interceptor" ? (enemy.id % 2 === 0 ? 0.8 : -0.8) : 0.12;
      enemy.vx = (nx * radial - ny * orbit) * speed;
      enemy.vy = (ny * radial + nx * orbit) * speed;
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      if (enemy.cooldown <= 0 && distance < 520) {
        const angle = Math.atan2(dy, dx) + this.rng.range(-0.045, 0.045);
        const damage = enemy.kind === "bomber" ? 13 : enemy.kind === "carrier" ? 10 : enemy.kind === "interceptor" ? 7 : 5;
        const bulletSpeed = enemy.kind === "bomber" ? 230 : 300;
        this.spawnProjectile(false, enemy.x, enemy.y, angle, bulletSpeed, damage * (1 + this.sector * 0.045), "enemy");
        enemy.cooldown = enemy.kind === "interceptor" ? 1.5 : enemy.kind === "bomber" ? 3.1 : enemy.kind === "carrier" ? 2.4 : 2.25;
      }
      if (enemy.kind === "carrier" && enemy.special <= 0) {
        this.spawnEnemy("drone", Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x) + 0.2);
        enemy.special = 6.5;
      }
      if (distance < enemy.radius + GAME_CONFIG.PLAYER_RADIUS) {
        this.damagePlayer(enemy.kind === "bomber" ? 18 : 10);
        this.destroyEnemy(i, false);
      }
    }
  }

  private spawnProjectile(friendly: boolean, x: number, y: number, angle: number, speed: number, damage: number, kind: Projectile["kind"], pierce = 0): void {
    if (this.projectiles.length >= GAME_CONFIG.MAX_PROJECTILES) return;
    this.projectiles.push({
      id: this.nextId++, friendly, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      damage, life: friendly ? (kind === "scatter" ? 0.72 : 1.5) : 3.2,
      radius: kind === "missile" ? 7 : kind === "rail" ? 4 : friendly ? 3 : 5,
      kind, pierce, lastHit: -1,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const shot = this.projectiles[i];
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (shot.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (shot.friendly) {
        for (let j = this.enemies.length - 1; j >= 0; j -= 1) {
          const enemy = this.enemies[j];
          if (enemy.id === shot.lastHit) continue;
          const dx = enemy.x - shot.x;
          const dy = enemy.y - shot.y;
          if (dx * dx + dy * dy > (enemy.radius + shot.radius) ** 2) continue;
          enemy.hp -= shot.damage;
          shot.lastHit = enemy.id;
          this.fx.push({ type: "hit", x: shot.x, y: shot.y, color: WEAPON_DEFS[shot.kind as WeaponId]?.color });
          if (shot.kind === "missile") {
            this.explodeMissile(shot.x, shot.y, shot.damage * 0.55, enemy.id);
            shot.life = 0;
          }
          if (enemy.hp <= 0) this.destroyEnemy(j, true);
          if (shot.pierce > 0) shot.pierce -= 1;
          else shot.life = 0;
          break;
        }
        if (shot.life <= 0) this.projectiles.splice(i, 1);
      } else {
        const dx = this.player.x - shot.x;
        const dy = this.player.y - shot.y;
        if (dx * dx + dy * dy <= (GAME_CONFIG.PLAYER_RADIUS + shot.radius) ** 2) {
          this.damagePlayer(shot.damage);
          this.fx.push({ type: "hit", x: shot.x, y: shot.y, color: "#ff6f6f" });
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private explodeMissile(x: number, y: number, damage: number, directHit: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      if (enemy.id === directHit) continue;
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < 90) {
        enemy.hp -= damage * (1 - distance / 120);
        if (enemy.hp <= 0) this.destroyEnemy(i, true);
      }
    }
    this.fx.push({ type: "explosion", x, y, color: "#ff9f71" });
  }

  private destroyEnemy(index: number, reward: boolean): void {
    const enemy = this.enemies[index];
    if (!enemy) return;
    this.enemies.splice(index, 1);
    this.fx.push({ type: "explosion", x: enemy.x, y: enemy.y, color: enemy.kind === "carrier" ? "#ffbc7d" : "#ff726d" });
    if (!reward) return;
    this.kills += 1;
    this.pursuit = Math.max(0, this.pursuit - 0.16);
    if (this.pickups.length < GAME_CONFIG.MAX_PICKUPS && this.rng.chance(0.74)) {
      const roll = this.rng.next();
      const kind: Pickup["kind"] = roll < 0.6 ? "scrap" : roll < 0.76 ? "ammo" : roll < 0.9 ? "fuel" : "water";
      const base = enemy.kind === "carrier" ? 3 : 1;
      const amount = (kind === "scrap" ? this.rng.int(4, 8) : kind === "ammo" ? this.rng.int(3, 6) : this.rng.int(5, 9)) * base;
      this.pickups.push({ id: this.nextId++, kind, x: enemy.x, y: enemy.y, amount, life: 18 });
    }
  }

  private damagePlayer(amount: number): void {
    let remaining = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) this.hull = Math.max(0, this.hull - remaining);
    if (remaining > 8 && this.rng.chance(0.12)) {
      const candidates = this.rooms.filter((room) => !room.damaged && room.kind !== "reactor");
      if (candidates.length) {
        const room = this.rng.pick(candidates);
        room.damaged = true;
        this.setNotice(`${ROOM_DEFS[room.kind].name} damaged by impact.`, 3);
      }
    }
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i -= 1) {
      const pickup = this.pickups[i];
      pickup.life -= dt;
      const dx = this.player.x - pickup.x;
      const dy = this.player.y - pickup.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < 120) {
        const speed = (120 - distance) * 4;
        pickup.x += (dx / distance) * speed * dt;
        pickup.y += (dy / distance) * speed * dt;
      }
      if (distance < 25) {
        this.addResource(pickup.kind, pickup.amount);
        this.fx.push({ type: "pickup", x: pickup.x, y: pickup.y });
        this.pickups.splice(i, 1);
      } else if (pickup.life <= 0) this.pickups.splice(i, 1);
    }
  }

  buildRoom(kind: RoomKind): boolean {
    if (this.phase !== "running" && this.phase !== "paused") return false;
    if (this.room(kind)) return false;
    const def = ROOM_DEFS[kind];
    if (this.scrap < def.cost) {
      this.setNotice(`Need ${def.cost} scrap for ${def.name}.`, 2);
      return false;
    }
    this.scrap -= def.cost;
    this.rooms.push({ id: kind, kind, damaged: false, online: false, assignedCrew: null });
    this.updateRooms(0);
    this.setNotice(`${def.name} built. Assign crew to improve output.`, 3);
    this.fx.push({ type: "build", x: this.player.x, y: this.player.y, color: def.color });
    return true;
  }

  repairRoom(id: string): boolean {
    const room = this.rooms.find((item) => item.id === id);
    if (!room?.damaged) return false;
    if (this.scrap < 8) {
      this.setNotice("Need 8 scrap to repair this room.", 2);
      return false;
    }
    this.scrap -= 8;
    room.damaged = false;
    this.updateRooms(0);
    this.setNotice(`${ROOM_DEFS[room.kind].name} repaired.`, 2);
    return true;
  }

  repairHull(): boolean {
    if (this.scrap < 12 || this.hull >= this.maxHull) return false;
    this.scrap -= 12;
    this.hull = Math.min(this.maxHull, this.hull + 20);
    this.setNotice("Hull plating restored +20.", 2);
    return true;
  }

  assignCrew(crewId: string, kind: RoomKind | null): boolean {
    const member = this.crew.find((item) => item.id === crewId && item.health > 0);
    if (!member) return false;
    const target = kind ? this.room(kind) : null;
    if (kind && !target) return false;
    for (const room of this.rooms) {
      if (room.assignedCrew === crewId) room.assignedCrew = null;
    }
    if (target?.assignedCrew) {
      const displaced = this.crew.find((item) => item.id === target.assignedCrew);
      if (displaced) displaced.assignment = null;
    }
    member.assignment = kind;
    if (target) target.assignedCrew = crewId;
    this.updateRooms(0);
    return true;
  }

  installWeapon(id: WeaponId): boolean {
    const def = WEAPON_DEFS[id];
    const weapon = this.weapons.find((item) => item.id === id);
    if (!weapon || weapon.installed || this.meta.level < def.unlockLevel) return false;
    if (this.scrap < def.scrapCost) {
      this.setNotice(`Need ${def.scrapCost} scrap to install ${def.name}.`, 2);
      return false;
    }
    this.scrap -= def.scrapCost;
    weapon.installed = true;
    this.selectedWeapon = id;
    this.setNotice(`${def.name} installed and selected.`, 3);
    return true;
  }

  selectWeapon(id: WeaponId): void {
    const weapon = this.weapons.find((item) => item.id === id);
    if (weapon?.installed) this.selectedWeapon = id;
  }

  triggerEncounter(forcedId?: string): void {
    if (this.phase !== "running") return;
    const eligible = EVENT_DECK.filter((event) => event.minSector <= this.sector);
    let template = forcedId ? EVENT_DECK.find((event) => event.id === forcedId) : undefined;
    if (!template) {
      let total = 0;
      for (const event of eligible) total += event.minSector === this.sector ? 3 : 1;
      let roll = this.rng.range(0, total);
      template = eligible[0];
      for (const event of eligible) {
        roll -= event.minSector === this.sector ? 3 : 1;
        if (roll <= 0) {
          template = event;
          break;
        }
      }
    }
    this.lastSpecies = this.rng.pick(SPECIES_POOL);
    this.event = createEncounter(template.id, this.lastSpecies);
    this.phase = "event";
    this.eventTimer = this.rng.range(GAME_CONFIG.EVENT_MIN_GAP, GAME_CONFIG.EVENT_MAX_GAP);
  }

  chooseEvent(optionId: string): void {
    if (this.phase !== "event" || !this.event) return;
    const id = this.event.id;
    let message = "Decision logged.";
    switch (`${id}:${optionId}`) {
      case "survivors:rescue":
        this.recruit(this.lastSpecies);
        this.pursuit = clamp(this.pursuit + 8, 0, 100);
        message = `${SPECIES[this.lastSpecies].name} survivor joined the crew.`;
        break;
      case "survivors:salvage":
        this.addResource("scrap", 18); this.addResource("fuel", 8);
        message = "Pod stripped. No survivors recovered.";
        break;
      case "cache:supplies":
        this.addResource("water", 22); this.addResource("food", 18); this.addResource("air", 12);
        message = "Survival supplies secured.";
        break;
      case "cache:ordnance":
        this.addResource("ammo", 20); this.addResource("scrap", 10);
        message = "Ordnance secured.";
        break;
      case "merchant:fuel":
        if (this.scrap >= 16) { this.scrap -= 16; this.addResource("fuel", 32); message = "Fuel transfer complete."; }
        else message = "The traders reject your empty manifest.";
        break;
      case "merchant:repair":
        if (this.scrap >= 20) {
          this.scrap -= 20; this.hull = Math.min(this.maxHull, this.hull + 24);
          for (const room of this.rooms) room.damaged = false;
          message = "Hull and rooms restored.";
        } else message = "The traders reject your empty manifest.";
        break;
      case "merchant:leave": this.pursuit = Math.max(0, this.pursuit - 3); break;
      case "ionStorm:enter":
        this.pursuit = Math.max(0, this.pursuit - 22); this.damagePlayer(10);
        this.damageRandomRoom(); message = "The fleet lost your trail. Systems scorched.";
        break;
      case "ionStorm:around": this.fuel = Math.max(0, this.fuel - 16); this.pursuit = clamp(this.pursuit + 5, 0, 100); break;
      case "pilgrims:recruit":
        this.recruit(this.lastSpecies); this.addResource("food", 12); this.pursuit = clamp(this.pursuit + 6, 0, 100);
        message = "The pilgrims' pilot joins you.";
        break;
      case "pilgrims:charts":
        this.water = Math.max(0, this.water - 10); this.route += 10; this.pursuit = Math.max(0, this.pursuit - 10);
        message = "A hidden current shortens the route.";
        break;
      case "derelict:board":
        this.addResource("scrap", this.rng.int(34, 52));
        if (this.rng.chance(0.45)) {
          this.injureRandomCrew(28);
          this.spawnEnemy("drone"); this.spawnEnemy("drone"); this.spawnEnemy("interceptor");
          message = "Salvage recovered. The boarding party was ambushed.";
        } else message = "Rich salvage recovered without losses.";
        break;
      case "derelict:tow": this.addResource("scrap", 20); this.addResource("fuel", 10); break;
      case "minefield:dash":
        this.fuel = Math.max(0, this.fuel - 14); this.damagePlayer(3); message = "The ship clears the mines with minor damage.";
        break;
      case "minefield:shoot":
        if (this.ammo >= 10) { this.ammo -= 10; message = "A safe corridor opens."; }
        else { this.damagePlayer(8); message = "Too little ammunition. A mine clips the hull."; }
        break;
      case "minefield:drift": this.damagePlayer(8); this.pursuit = Math.max(0, this.pursuit - 8); break;
      case "spores:cultivate":
        this.addResource("air", 35); this.addResource("food", 18); this.recruit("myri"); message = "The garden takes root in hydroponics.";
        break;
      case "spores:burn": this.addResource("fuel", 12); this.addResource("ammo", 10); this.pursuit = clamp(this.pursuit + 4, 0, 100); break;
      case "hunter:fight":
        this.addResource("scrap", 45); this.spawnEnemy("bomber"); this.spawnEnemy("bomber");
        this.spawnEnemy("interceptor"); this.spawnEnemy("drone"); this.spawnEnemy("drone");
        message = "Their command pod broke. Elite hunters inbound; salvage recovered.";
        break;
      case "hunter:evade": this.fuel = Math.max(0, this.fuel - 24); this.pursuit = Math.max(0, this.pursuit - 15); break;
      default: break;
    }
    this.event = null;
    this.phase = "running";
    this.setNotice(message, 4);
    this.log.push(message);
    if (this.log.length > 8) this.log.shift();
  }

  private recruit(species: SpeciesId): void {
    const capacity = this.meta.level >= 6 ? 6 : 5;
    if (this.crew.filter((member) => member.health > 0).length >= capacity) {
      this.addResource("food", 12);
      this.addResource("water", 12);
      this.setNotice("Crew quarters full. Survivors leave supplies instead.", 3);
      return;
    }
    const name = CREW_NAMES.find((candidate) => !this.crew.some((member) => member.name === candidate))
      ?? `${SPECIES[species].name} ${this.nextId}`;
    this.addCrew(species, name);
    this.log.push(`${name} (${SPECIES[species].name}) joined the ship.`);
  }

  private addCrew(species: SpeciesId, name: string): void {
    this.crew.push({
      id: `crew-${this.nextId++}`, name, species, health: 100, assignment: null,
      skills: {
        engineering: { xp: 0, level: 1 }, gunnery: { xp: 0, level: 1 },
        science: { xp: 0, level: 1 }, medical: { xp: 0, level: 1 },
      },
    });
  }

  private damageRandomRoom(): void {
    const candidates = this.rooms.filter((room) => !room.damaged && room.kind !== "reactor");
    if (candidates.length) this.rng.pick(candidates).damaged = true;
  }

  private injureRandomCrew(amount: number): void {
    const candidates = this.crew.filter((member) => member.health > 0);
    if (candidates.length) {
      const member = this.rng.pick(candidates);
      member.health = Math.max(1, member.health - amount);
    }
  }

  private addResource(key: ResourceKey, amount: number): void {
    this[key] = clamp(this[key] + amount, 0, RESOURCE_CAPS[key]);
  }

  private room(kind: RoomKind): Room | undefined {
    return this.rooms.find((room) => room.kind === kind);
  }

  private crewSkill(crewId: string | null, skill: SkillId): number {
    if (!crewId) return 1;
    return this.crew.find((member) => member.id === crewId && member.health > 0)?.skills[skill].level ?? 1;
  }

  private bestGunnery(): number {
    let best = 1;
    for (const member of this.crew) if (member.health > 0) best = Math.max(best, member.skills.gunnery.level);
    return best;
  }

  private finish(victory: boolean): void {
    if (this.phase === "gameover" || this.phase === "victory") return;
    const species = Array.from(new Set(this.crew.map((member) => member.species)));
    const result = awardRun(this.meta, {
      route: Math.min(this.route, GAME_CONFIG.ROUTE_GOAL), kills: this.kills,
      crew: this.crew.filter((member) => member.health > 0).length, species, victory,
    });
    this.meta = result.meta;
    this.rewards = { earnedXp: result.earnedXp, kills: this.kills, distance: this.route, newUnlocks: result.newUnlocks };
    this.phase = victory ? "victory" : "gameover";
    this.fx.push({ type: victory ? "build" : "explosion", x: this.player.x, y: this.player.y, color: victory ? "#78f6e5" : "#ff6f6f" });
  }

  private setNotice(message: string, seconds: number): void {
    if (!message) return;
    this.notice = message;
    this.noticeTimer = seconds;
  }

  drainFx(): FxEvent[] {
    return this.fx.length ? this.fx.splice(0, this.fx.length) : [];
  }

  snapshot(): UiSnapshot {
    return {
      phase: this.phase, time: this.time, route: this.route, routeGoal: GAME_CONFIG.ROUTE_GOAL, sector: this.sector,
      hull: this.hull, maxHull: this.maxHull, shield: this.shield, maxShield: this.maxShield,
      fuel: this.fuel, water: this.water, food: this.food, air: this.air, ammo: this.ammo, scrap: this.scrap,
      powerUsed: this.powerUsed, powerCap: this.powerCap, pursuit: this.pursuit,
      selectedWeapon: this.selectedWeapon,
      weapons: this.weapons.map((weapon) => ({ ...weapon })),
      crew: this.crew.map((member) => ({ ...member, skills: {
        engineering: { ...member.skills.engineering }, gunnery: { ...member.skills.gunnery },
        science: { ...member.skills.science }, medical: { ...member.skills.medical },
      } })),
      rooms: this.rooms.map((room) => ({ ...room })),
      enemies: this.enemies.map((enemy) => ({ ...enemy })),
      projectiles: this.projectiles.map((shot) => ({ ...shot })),
      pickups: this.pickups.map((pickup) => ({ ...pickup })),
      player: { ...this.player }, event: this.event ? { ...this.event, options: this.event.options.map((option) => ({ ...option })) } : null,
      notice: this.notice, log: [...this.log], uiTier: this.uiTier, kills: this.kills,
      meta: { ...this.meta, seenSpecies: [...this.meta.seenSpecies] }, rewards: this.rewards ? { ...this.rewards, newUnlocks: [...this.rewards.newUnlocks] } : null,
      muted: this.muted,
    };
  }

  unlockedNames(): string[] {
    return LEGACY_UNLOCKS.filter((unlock) => this.meta.level >= unlock.level).map((unlock) => unlock.name);
  }
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
