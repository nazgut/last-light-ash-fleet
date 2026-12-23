# LAST LIGHT: Ash Fleet

A complete 2D top-down survival roguelite built with TypeScript, React and Canvas2D. You command the FSV–09 *Cinder*, a damaged survivor of a lost battle, across six sectors while an enemy fleet closes in.

## Play

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. For a production build:

```bash
npm run build
npm run preview
```

## Controls

- **WASD / arrow keys** — fly
- **Mouse** — aim
- **Left click / Space** — fire
- **Shift** — boost; increases fuel burn
- **1–4** — select an installed weapon
- **Esc / P** — pause or resume
- **Crew assignment** — select a crew token on the visible ship deck, then click a room; or drag the token directly onto a room
- **Unassign crew** — click or drag the selected crew token to the corridor
- **Build / repair** — click an empty deck slot to construct its room; use a damaged room's repair control to spend scrap

## Run structure

Escape with hull and at least one living crew member after crossing 210 AU. The ship begins with low hull and damaged life support. Destroy drones, interceptors, bombers and carriers; collect their salvage; and decide when to fight, boost, repair, build or run.

- **Crew:** every member consumes water and food and needs breathable air. Assign crew to stations to improve output and earn skill XP. Humans adapt to any station; Vesh, Krell, Myri and Orox learn their favored skills faster.
- **Rooms:** reactor, life support, water recycler, hydroponics, infirmary, shield array, munitions fabricator and drive room. Power limits can force rooms offline. Damage must be repaired with scrap.
- **Weapons:** install and switch among the pulse cannon, scattergun, rail lance and seeker rack. Heavy weapons consume fabricated or salvaged ammunition.
- **Encounters:** seeded RNG events offer risk/reward decisions, supplies, hazards and recruits from new species. Later sectors unlock more dangerous encounters and enemies.
- **Progressive interface:** crew telemetry, room fabrication, weapon networking and threat intelligence come online in stages rather than appearing at once.
- **Legacy:** death and victory both award persistent XP. Levels unlock reinforced hull, weapon schematics, reactor improvements and an additional starting crew member.

## Deterministic tests

```bash
npm test             # unit, system-interaction and 12-seed balance batch
npm run test:balance # full-run autopilot balance batch only
npm run test:e2e     # real Chromium gameplay, UI, both endings and persistence
```

For e2e on a machine with system Chromium, set `CHROMIUM_PATH=/path/to/chromium` if Playwright's browser is not installed. The browser suite covers start, movement, firing, pause/resume, encounters, crew assignment, construction, weapon installation, busy-scene rendering, defeat, victory, restart, saved XP and compact viewports.

All gameplay randomness uses the seeded PRNG in `src/game/rng.ts`. Balance tests drive the exact live simulation, not a separate model. Rendering has fixed caps of 80 enemies, 180 projectiles and 260 particles.

## Persistence and assets

Legacy progress and mute preference are stored only in this browser's `localStorage`; they do not sync between devices, and clearing site data resets them. There is no backend or account system.

All ship art, effects, starfields, icons and audio are generated locally through code. No external art or audio assets are required.
