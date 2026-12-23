import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Award, Boxes, Crosshair, Droplets, Fuel, HeartPulse, LockKeyhole, Package, Pause,
  Play, RotateCcw, Shield, Users, Volume2, VolumeX, Wind, Wrench, Zap,
} from "lucide-react";
import { startGame, stopGame, type GameController } from "@/game/boot";
import { LEGACY_UNLOCKS, WEAPON_DEFS } from "@/game/config";
import type { UiSnapshot, WeaponId } from "@/game/types";
import ShipDeck from "./ShipDeck";

type Panel = "ship" | "crew" | "weapons" | null;

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<GameController | null>(null);
  const [snapshot, setSnapshot] = useState<UiSnapshot | null>(null);
  const [panel, setPanel] = useState<Panel>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    controllerRef.current = startGame(canvas, setSnapshot);
    return () => { stopGame(); controllerRef.current = null; };
  }, []);

  const act = (action: (controller: GameController) => void) => {
    const controller = controllerRef.current;
    if (!controller) return;
    action(controller);
    setSnapshot(controller.simulation.snapshot());
  };
  const start = () => { setPanel(null); act((controller) => controller.start()); };
  const togglePanel = (next: Exclude<Panel, null>) => setPanel((current) => current === next ? null : next);

  return (
    <div id="game-root">
      <canvas id="game-canvas" ref={canvasRef} aria-label="Last Light space combat game" />
      <div className="scanlines" />
      {snapshot && (
        <div id="ui-overlay" className={panel ? "panel-open" : ""}>
          {(snapshot.phase === "running" || snapshot.phase === "paused" || snapshot.phase === "event") && (
            <GameHud snapshot={snapshot} panel={panel} act={act} togglePanel={togglePanel} closePanel={() => setPanel(null)} />
          )}
          {snapshot.phase === "title" && <TitleScreen snapshot={snapshot} start={start} act={act} />}
          {snapshot.phase === "paused" && <PauseOverlay resume={() => act((controller) => controller.togglePause())} restart={start} />}
          {snapshot.phase === "event" && snapshot.event && (
            <div className="modal-backdrop" data-testid="event-modal">
              <section className="event-card">
                <div className="eyebrow">RNG ENCOUNTER · SECTOR {snapshot.sector}</div>
                <h2>{snapshot.event.title}</h2>
                <p>{snapshot.event.body}</p>
                <div className="event-options">
                  {snapshot.event.options.map((option) => (
                    <button key={option.id} onClick={() => act((controller) => controller.simulation.chooseEvent(option.id))}>
                      <span>{option.label}</span><small>{option.detail}</small>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          )}
          {(snapshot.phase === "gameover" || snapshot.phase === "victory") && <EndScreen snapshot={snapshot} restart={start} />}
        </div>
      )}
    </div>
  );
}

function GameHud({ snapshot, panel, act, togglePanel, closePanel }: {
  snapshot: UiSnapshot;
  panel: Panel;
  act: (action: (controller: GameController) => void) => void;
  togglePanel: (panel: Exclude<Panel, null>) => void;
  closePanel: () => void;
}) {
  const routePercent = Math.min(100, snapshot.route / snapshot.routeGoal * 100);
  return (
    <>
      <header className="hud-top">
        <div className="brand-mini"><span>LAST LIGHT</span><small>ASH FLEET</small></div>
        <div className="resource-bar">
          <Meter icon={<HeartPulse size={15} />} label="HULL" value={snapshot.hull} max={snapshot.maxHull} danger />
          <Meter icon={<Fuel size={15} />} label="FUEL" value={snapshot.fuel} max={120} />
          <Meter icon={<Droplets size={15} />} label="WATER" value={snapshot.water} max={120} />
          {snapshot.uiTier >= 1 && <Meter icon={<Wind size={15} />} label="AIR" value={snapshot.air} max={100} />}
          {snapshot.uiTier >= 1 && <Meter icon={<Package size={15} />} label="FOOD" value={snapshot.food} max={120} />}
          {snapshot.shield > 0 && <Meter icon={<Shield size={15} />} label="SHIELD" value={snapshot.shield} max={snapshot.maxShield} />}
        </div>
        <div className="top-actions">
          <button className="icon-button" aria-label="Toggle sound" onClick={() => act((controller) => controller.toggleMute())}>{snapshot.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <button className="icon-button" aria-label="Pause game" onClick={() => act((controller) => controller.togglePause())}><Pause size={18} /></button>
        </div>
      </header>

      <section className="route-strip">
        <div><span>ESCAPE VECTOR</span><strong>SECTOR {snapshot.sector}/6</strong></div>
        <div className="route-track"><i style={{ width: `${routePercent}%` }} /><b style={{ left: `${routePercent}%` }} /></div>
        <span>{Math.max(0, Math.ceil(snapshot.routeGoal - snapshot.route))} AU TO JUMP GATE</span>
      </section>

      <aside className="threat-panel">
        <div className="eyebrow">PURSUIT SIGNAL</div>
        <div className={`threat-value ${snapshot.pursuit > 70 ? "critical" : ""}`}>{Math.round(snapshot.pursuit)}<small>%</small></div>
        <div className="threat-track"><i style={{ width: `${snapshot.pursuit}%` }} /></div>
        <p>{snapshot.pursuit > 80 ? "Fleet firing range imminent" : snapshot.pursuit > 50 ? "Hostile lock strengthening" : "Signature partially masked"}</p>
        {snapshot.uiTier >= 4 && <div className="intel"><span>HOSTILES <b>{snapshot.enemies.length}</b></span><span>KILLS <b>{snapshot.kills}</b></span></div>}
      </aside>

      {!panel && <ShipDeck snapshot={snapshot} act={act} compact onExpand={() => togglePanel("ship")} />}

      <div className="hud-bottom-left">
        <div className="weapon-readout"><Crosshair size={17} /><div><small>ACTIVE WEAPON</small><strong>{WEAPON_DEFS[snapshot.selectedWeapon].name}</strong></div><kbd>{Object.keys(WEAPON_DEFS).indexOf(snapshot.selectedWeapon) + 1}</kbd></div>
        <div className="control-hint"><span><kbd>WASD</kbd> FLY</span><span><kbd>SHIFT</kbd> BOOST</span><span><kbd>CLICK</kbd> FIRE</span><span><kbd>ESC</kbd> PAUSE</span></div>
      </div>

      <nav className="dock" aria-label="Ship management">
        <button onClick={() => togglePanel("ship")} className={panel === "ship" ? "active" : ""}>
          <Boxes size={19} /><span>SHIP DECK</span><small>{snapshot.rooms.length} ROOMS · LIVE</small>
        </button>
        <button onClick={() => togglePanel("crew")} className={panel === "crew" ? "active" : ""}>
          <Users size={19} /><span>CREW</span><small>{snapshot.crew.filter((member) => member.health > 0).length} ABOARD · COMMAND</small>
        </button>
        <button disabled={snapshot.uiTier < 3} onClick={() => togglePanel("weapons")} className={panel === "weapons" ? "active" : ""}>
          <Crosshair size={19} /><span>WEAPONS</span><small>{snapshot.uiTier < 3 ? `ONLINE ${timeUntil(3, snapshot.time)}` : `${snapshot.weapons.filter((weapon) => weapon.installed).length} INSTALLED`}</small>
        </button>
      </nav>

      <div className="run-resources">
        <span><Zap size={14} /> POWER <b>{snapshot.powerUsed.toFixed(0)}/{snapshot.powerCap.toFixed(0)}</b></span>
        <span><Package size={14} /> SCRAP <b>{Math.floor(snapshot.scrap)}</b></span>
        <span>AMMO <b>{Math.floor(snapshot.ammo)}</b></span>
      </div>

      {snapshot.notice && <div className="notice" role="status">{snapshot.notice}</div>}
      {snapshot.uiTier >= 4 && snapshot.log.length > 0 && <div className="event-log">{snapshot.log.slice(-2).map((line, index) => <p key={`${index}-${line}`}>{line}</p>)}</div>}
      {panel && <ManagementPanel snapshot={snapshot} panel={panel} act={act} close={closePanel} />}
    </>
  );
}

function ManagementPanel({ snapshot, panel, act, close }: {
  snapshot: UiSnapshot;
  panel: Exclude<Panel, null>;
  act: (action: (controller: GameController) => void) => void;
  close: () => void;
}) {
  return (
    <section className="management-panel" data-testid={`${panel}-panel`}>
      <header><div><div className="eyebrow">SHIP OPERATIONS</div><h2>{panel === "ship" ? "Deck plan & construction" : panel === "crew" ? "Crew command" : "Weapon hardpoints"}</h2></div><button className="close-button" onClick={close} aria-label="Close panel">×</button></header>
      <div className="panel-scroll">
        {(panel === "ship" || panel === "crew") && <ShipDeck snapshot={snapshot} act={act} />}
        {panel === "weapons" && <WeaponsPanel snapshot={snapshot} act={act} />}
      </div>
    </section>
  );
}

function WeaponsPanel({ snapshot, act }: { snapshot: UiSnapshot; act: (action: (controller: GameController) => void) => void }) {
  return <div className="weapon-grid">{(Object.keys(WEAPON_DEFS) as WeaponId[]).map((id, index) => {
    const def = WEAPON_DEFS[id];
    const state = snapshot.weapons.find((weapon) => weapon.id === id)!;
    const locked = snapshot.meta.level < def.unlockLevel;
    return <article key={id} className={snapshot.selectedWeapon === id ? "selected" : ""}>
      <div className="weapon-number">0{index + 1}</div><div className="eyebrow">{def.ammo ? `${def.ammo} AMMO / SHOT` : "ENERGY WEAPON"}</div><h3>{def.name}</h3><p>{def.description}</p>
      <div className="weapon-stats"><span>DMG <b>{def.damage}</b></span><span>CYCLE <b>{def.cooldown}s</b></span></div>
      {locked ? <button disabled><LockKeyhole size={14} /> LEGACY LEVEL {def.unlockLevel}</button> : state.installed ? <button disabled={snapshot.selectedWeapon === id} onClick={() => act((controller) => controller.simulation.selectWeapon(id))}>{snapshot.selectedWeapon === id ? "SELECTED" : `SELECT · ${index + 1}`}</button> : <button disabled={snapshot.scrap < def.scrapCost} onClick={() => act((controller) => controller.simulation.installWeapon(id))}>INSTALL · {def.scrapCost} SCRAP</button>}
    </article>;
  })}</div>;
}

function TitleScreen({ snapshot, start, act }: { snapshot: UiSnapshot; start: () => void; act: (action: (controller: GameController) => void) => void }) {
  return <main className="title-screen">
    <div className="title-copy">
      <div className="eyebrow">A SURVIVAL ROGUELITE</div>
      <h1>LAST LIGHT<span>ASH FLEET</span></h1>
      <p className="title-lede">Your armada is gone. Your ship is burning. Six hostile sectors stand between the last survivors and a jump gate.</p>
      <button className="primary-button" onClick={start} data-testid="start-game"><Play size={18} fill="currentColor" /> BEGIN ESCAPE <kbd>SPACE</kbd></button>
      <div className="title-controls"><span>WASD <b>Flight</b></span><span>MOUSE <b>Aim</b></span><span>CLICK <b>Fire</b></span></div>
      <p className="local-note">Permadeath earns Legacy XP. Progress is saved in this browser.</p>
    </div>
    <aside className="title-status">
      <div className="status-tag"><i /> DISTRESS CHANNEL OPEN</div>
      <div className="ship-schematic"><div className="schematic-ship">▶</div><span className="damage-node one" /><span className="damage-node two" /><div className="schematic-label">FSV–09 · CINDER<br /><b>HULL INTEGRITY 62%</b></div></div>
      {snapshot.meta.runs === 0 ? <div className="first-run-brief"><span>01</span><p>Keep the crew supplied. Salvage what you can. Every escape attempt strengthens the next.</p></div> : <div className="legacy-summary">
        <div className="eyebrow">LEGACY RECORD</div><div className="legacy-numbers"><span><b>{snapshot.meta.level}</b>LEVEL</span><span><b>{snapshot.meta.xp}</b>LEGACY XP</span><span><b>{snapshot.meta.bestDistance.toFixed(0)}</b>BEST AU</span></div>
        <div className="unlock-list">{LEGACY_UNLOCKS.map((unlock) => <div key={unlock.id} className={snapshot.meta.level >= unlock.level ? "unlocked" : "locked"}>{snapshot.meta.level >= unlock.level ? <Award size={15} /> : <LockKeyhole size={15} />}<span><strong>{unlock.name}</strong><small>{unlock.description}</small></span><b>LV {unlock.level}</b></div>)}</div>
      </div>}
      <div className="title-footer"><span>{snapshot.meta.runs} RUNS · {snapshot.meta.victories} ESCAPES</span><button className="icon-button" aria-label="Toggle sound" onClick={() => act((controller) => controller.toggleMute())}>{snapshot.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button></div>
    </aside>
  </main>;
}

function PauseOverlay({ resume, restart }: { resume: () => void; restart: () => void }) {
  return <div className="modal-backdrop"><section className="pause-card"><div className="eyebrow">SIMULATION SUSPENDED</div><h2>Drift. Breathe. Decide.</h2><p>Combat and consumption are paused.</p><button className="primary-button" onClick={resume}><Play size={17} /> RESUME <kbd>ESC</kbd></button><button className="text-button" onClick={restart}><RotateCcw size={15} /> Abandon and restart</button></section></div>;
}

function EndScreen({ snapshot, restart }: { snapshot: UiSnapshot; restart: () => void }) {
  const victory = snapshot.phase === "victory";
  const rewards = snapshot.rewards;
  return <div className={`modal-backdrop end-backdrop ${victory ? "victory" : "defeat"}`} data-testid={victory ? "victory-screen" : "gameover-screen"}>
    <section className="end-card">
      <div className="eyebrow">{victory ? "JUMP SIGNATURE CONFIRMED" : "DISTRESS SIGNAL LOST"}</div>
      <h2>{victory ? "The last light escapes." : "Another ghost joins the fleet."}</h2>
      <p>{victory ? "The gate collapses behind you. For the first time since the battle, there is a tomorrow." : "The run ends, but its schematics, records and hard-earned experience survive."}</p>
      <div className="reward-xp"><Award size={26} /><span><small>LEGACY EXPERIENCE</small><strong>+{rewards?.earnedXp ?? 0} XP</strong></span></div>
      <div className="end-stats"><span><b>{rewards?.distance.toFixed(0)}</b>AU TRAVELLED</span><span><b>{rewards?.kills}</b>HOSTILES DOWN</span><span><b>{snapshot.meta.level}</b>LEGACY LEVEL</span></div>
      {rewards && rewards.newUnlocks.length > 0 && <div className="new-unlocks"><small>NEW PERMANENT UNLOCKS</small>{rewards.newUnlocks.map((name) => <strong key={name}><Award size={15} /> {name}</strong>)}</div>}
      <button className="primary-button" onClick={restart}><RotateCcw size={17} /> FLY AGAIN <kbd>SPACE</kbd></button>
      <small className="local-note">A new seed changes encounters, enemies, salvage and species.</small>
    </section>
  </div>;
}

function Meter({ icon, label, value, max, danger = false }: { icon: ReactNode; label: string; value: number; max: number; danger?: boolean }) {
  const percent = Math.max(0, Math.min(100, value / max * 100));
  const low = percent < 25;
  return <div className={`meter ${danger && low ? "low" : ""}`} title={`${label}: ${Math.ceil(value)} / ${max}`}>
    <div>{icon}<span>{label}</span><b>{Math.ceil(value)}</b></div><div className="meter-track"><i style={{ width: `${percent}%` }} /></div>
  </div>;
}

function timeUntil(tier: number, time: number): string {
  const seconds = Math.max(0, Math.ceil(tier * 18 - time));
  return `00:${seconds.toString().padStart(2, "0")}`;
}
