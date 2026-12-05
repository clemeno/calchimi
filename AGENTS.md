# calchimi

## Project knowledge

Write project knowledge into the repo (`AGENTS.md`, `GLOSSARY.md`, `docs/`) or the issue tracker, and commit it: the project is worked on from several computers. Agent-local memory holds only facts about one machine.

Temp work (scratch scripts, scenarios, screenshots, logs) goes in `.scratch/tmp/` at the root, which git and lint ignore; create it when missing.

## Devices

From a 4K fullscreen desktop (keyboard and mouse, including WASD / ZQSD / arrow-key movement) through laptop and tablet to a touch-screen smartphone. Every UI, camera, input and performance choice works at both ends.

## Code

- **TypeScript**: write sources in TypeScript; `tsc` typechecks them and the bundler (Vite, Angular) builds them to JS. Only tool config files (`eslint.config.mjs`) stay JS.
- **Dependencies**: at their latest inter-compatible versions, the newest release every peer range accepts.

Every `.js` and `.ts` file follows [cme-utils](https://github.com/clemeno/cme-utils):

- **Lint**: the root `eslint.config.mjs` (cme-utils' config, one `return` per function) covers every file, `npm run lint` at the root. ESLint 10 applies only the nearest config, so a package's own config (`calchfront` with angular-eslint) imports the root one and adds to it.
- **Reuse**: before writing a helper, search cme-utils' exports (`node_modules/cme-utils/ts/index.ts`) and import the existing function.
- **Conventions**: the "Key Conventions" of [cme-utils' AGENTS.md](https://github.com/clemeno/cme-utils/blob/main/AGENTS.md): `UPPER_SNAKE` functions, one object parameter `_`, `b`-prefixed booleans, `IS_SET`, `TO_NUMBER` / `TO_STRING`.

## Agent skills

### Issue tracker

GitHub Issues in `clemeno/calchimi`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.
