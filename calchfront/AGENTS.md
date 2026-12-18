# calchfront

The browser game: Angular 22 (zoneless, OnPush), Angular Material 3, raw Three.js. Built from the spec [Spec: calchimi playable PoC](https://github.com/clemeno/calchimi/issues/19); decisions in `../docs/adr/`, vocabulary in `../GLOSSARY.md`, research notes in `../docs/research/`. The prototypes the spec cites live only on the `origin/prototype/*` branches: read them with `git show origin/prototype/<name>:prototypes/<name>/<file>`.

## Check

Run `npm run check` (lint, the scripts' typecheck, tests once, build) after every change and resolve every error and warning. One test file: `npx ng test --watch=false --include src/app/game/advance.spec.ts`.

## Modules

- `src/app/game/`: the game core, framework-free TypeScript (ADR 0002). Lint bans Angular, Three.js, camera-controls and recast imports in it.
- `src/app/game.service.ts`: the `Game` service holds the state in a signal and turns real frame time into game time (ADR 0003). It also keeps the Save: the Web Lock against a second tab, the read at start, the writer, and Export; the Save check is `game/save.ts`.
- `src/app/shell.ts`: the root component: the game (`app.ts`) once the Save is read, or the screen blocking it (another tab, a Save that can't be read), and the "can't save" banner.
- `src/app/scene-view.ts`: the one component owning the canvas and the render loop, which calls `game.tick` every frame (ADR 0001). It also owns the camera and the cutaway, the navmesh (recast, loaded through a dynamic `import()`), the PC and its head look, and the pointer input. It never runs game rules: a click on a mesh only sets `game.panelTarget`.
- `src/app/world-time.ts`: the hour in the world, stepped by the scene every frame: the sky, the sun, the moonlight floor, the house lamps, and the wall calendar and clock drawn on canvas textures.
- `src/app/plot.ts`: `BUILD_PLOT()` builds the Plot: textured boxes for the ground, hedge, path, house and Beds, and invisible boxes (walked around, pulling the camera in, clicked) with the furniture, Setups and plants from `props.glb` placed in them. It hands the scene the house's footprint, roof and walls (with what hangs on each) for the cutaway, and the Patients' route and waiting spots. Every clickable mesh carries `userData = { kind, id }`.
- `src/app/holster.ts`: the Smartphone at the PC's belt, stepped by the scene every frame: its LED blinks while anything is unread, and each new Notification shakes it, buzzes and calls `navigator.vibrate`.
- `src/app/patient-view.ts`: the waiting Patients, stepped by the scene every frame: each appears at the gate in their model and tint, walks to a waiting chair or standing spot, and is then picked through an invisible hitbox, as a `patient` thing; once no longer waiting, they walk back out through the gate.
- `src/app/app.ts`: the app's one keyboard handler, which runs the spec's Esc order. Later features add their keys and Esc steps there, not in new listeners. It also shows the HUD (Coins, the "[F] …" prompt) and hosts the object panel: a side sheet over the scene's right side, which never resizes the scene, or a bottom sheet on narrow screens. The wall calendar has no panel: when it becomes the panel target, `app.ts` brings out the Smartphone on the Agenda instead.
- `src/app/panel.ts`: the object panel every kind shares (header, close). A new panel adds its kind to `PANEL_KIND_LIST` (`game.service.ts`), the kinds a click, F or Enter can open, and its `@case` here: `bed-panel.ts`, `setup-panel.ts`, `parcel-panel.ts`, `couch-panel.ts`, and `patient-panel.ts`, a waiting Patient's Consultation, whose rules are in `game/consultation.ts` (the return booking in `game/booking.ts`) and the Moves' words in `game/move.ts`.
- `src/app/phone.ts`: the held Smartphone, modal over the running scene; `game.phoneScreen` says which screen, and `app.ts` drives its keys. A new app adds its screen to `PhoneScreen` (`game.service.ts`), its entry to `APP_LIST` and its `@case` here; a big one gets its own component, like `shop-app.ts`, `agenda-app.ts`, `trash-app.ts`, `career-app.ts` and `settings-app.ts`. The status bar opens the Notifications drawer, `notification-drawer.ts`, which also words the Notifications for the locked screen.
- `public/models/`: served GLB files, outside the bundle. `Mage.glb` (the PC) comes from [KayKit Adventurers 1.0](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0), CC0, with the hat's brim halved: each `Mage_Hat` vertex past 0.56 from the hat's axis moved radially to `0.56 + (r − 0.56) / 2`, its normal adjusted to match. The Patients' `Barbarian.glb`, `Knight.glb`, `Rogue.glb` and `Rogue_Hooded.glb` come from the same pack, unchanged; `patient-view.ts` hides their weapons, shields and mug.
- `public/models/props.glb`: one root node per model, by its pack's name, all CC0: KayKit [Furniture Bits](https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0), [Restaurant Bits](https://github.com/KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0) and [Dungeon Remastered](https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0), and Kenney's [Nature Kit](https://kenney.nl/assets/nature-kit). Built with `npx @gltf-transform/cli`: `merge <models> --merge-scenes`, then `dedup`, then `prune`; Kenney's teal `grass` and `leafsGreen` materials then recolored to base color factors `0.13, 0.42, 0.07` and `0.09, 0.33, 0.05`. A new prop: add its model the same way, and place it in `plot.ts` by that name.
- `public/textures/`: tiling color maps, resized to 512 px: `Grass001` and `Grass004` from [ambientCG](https://ambientcg.com), the others from [Poly Haven](https://polyhaven.com), all CC0. `plot.ts`'s `TEXTURE` gives each the meters one tile covers.

## Conventions

cme-utils' Key Conventions; lint checks the mechanical ones and its messages say how to fix each.

- Exported functions and constants: `UPPER_SNAKE_CASE`. Locals: camelCase. Classes and interfaces: PascalCase. Angular classes, members, signals and the generated `appConfig` / `routes` stay camelCase.
- Booleans start with `b` (`bIsReady`).
- Several inputs go in one object parameter named `_`; a single plain value is `v`.
- Convert with `TO_NUMBER` / `TO_STRING`; test for null or undefined with `IS_SET`.
- Loops: `for…of`, over `GET_OBJECT_ENTRY_LIST` or `.entries()` when the key or index is used.
- `async` / `await`; nullish coalescing for defaults.
- Game time shows through `game-time.ts`: `FORMAT_GAME_TIME` ('08:00'), `FORMAT_GAME_DATE` ('2027-01-01') and `FORMAT_GAME_DURATION` ('1 h 20 min'), all UTC (ADR 0003).
- Search cme-utils' exports (`node_modules/cme-utils/ts/index.ts`) before writing a helper. `ARRAY_SUM([])` returns NaN: guard it with `IS_AN_ARRAY_AND_NOT_EMPTY`.

## Game core rules

- `GameState` is one plain JSON object. It stores content by stable string id, and records when things happen in game milliseconds (`plantedAt`, `endsAt`), never countdowns.
- A rule is a pure `UPPER_SNAKE` function taking `_` and returning a new state built with spreads; its input stays untouched.
- Each player action `X` has a blocker `X_BLOCKER` taking the same `_` and returning the reason shown to the player, or `''`. A blocked `X` returns the same state, without throwing.
- `ADVANCE({ state, now })` applies the due events in time order, and returns the same object when nothing is due.
- A rule needing the time takes `now`, the `Game` service's; `state.now` lags behind it.
- Randomness: pass `SEEDED_RANDOM({ seed: state.seed }).getRandomValues` to `GET_RANDOM_INT_BETWEEN`, then store its `getSeed()` in the new state.
- The Save: a change to `GameState` keeps `save.spec.ts`'s round-trip test passing, and bumps `SAVE_VERSION` (`game/save.ts`) when an older Save can't be read as is (a field renamed, removed, or added without a default).

## Tests

Only the game core's exported functions get tests. A test builds its state from `NEW_GAME()` with spreads (and a fixed `seed` when it draws), its Appointments and Consultations with `fixture.ts`'s builders, hands it to the exported function wrapped in `DEEP_FREEZE`, and asserts on what comes back. The `Game` service, the scene and the UI are checked by hand in the browser: drive them with `scripts/browser.ts`, as `../.claude/skills/browser-check/SKILL.md` describes. `scripts/checks/` keeps the scenarios worth rerunning: `save.ts` after a change to the Save.
