# LAST LIGHT: Ash Fleet

A 2D top-down survival roguelite built with TypeScript, React and Canvas2D. Command the damaged FSV–09 *Cinder* across six sectors while a victorious enemy fleet closes in.

## Run

```bash
npm install
npm run dev
```

Production: `npm run build`, then `npm run preview`.

## Controls

- **WASD / arrows:** fly
- **Mouse:** aim
- **Left click / Space:** fire
- **Shift:** boost (uses more fuel)
- **1–4:** select installed weapons
- **Esc / P:** pause

## Systems

Escape with hull and at least one living crew member after crossing 210 AU. Fight drones, interceptors, bombers and carriers; collect salvage; repair battle damage; and balance fuel, water, food, air, ammunition, scrap and reactor power.

Crew assigned to rooms improve production and gain station XP. Humans adapt to any station; Vesh, Krell, Myri and Orox learn favored skills faster. Build life support, water recycling, hydroponics, infirmary, shields, munitions and drive rooms. Install pulse, scatter, rail and missile weapons.

Seeded RNG encounters provide supplies, hazards, risk/reward decisions and recruits from new species. Later sectors add harder encounters and enemies. UI systems come online progressively during a run.

Death and victory award Legacy XP. Permanent levels unlock hull reinforcement, weapon schematics, reactor improvements and another starting crew member. Progress and mute preference use browser-local `localStorage`; they do not sync across devices and clearing site data resets them.

## Tests

```bash
npm test
npm run test:balance
npm run test:e2e
```

Set `CHROMIUM_PATH=/path/to/chromium` for e2e if Playwright's own browser is unavailable. Browser tests cover movement, firing, pause, encounters, crew assignment, construction, weapons, busy scenes, both endings, restart, saved XP and compact viewports. Balance tests run the exact live simulation over 12 fixed seeds.

Rendering caps: 80 enemies, 180 projectiles and 260 particles. All art, effects and audio are generated locally; no external assets or backend are required.
