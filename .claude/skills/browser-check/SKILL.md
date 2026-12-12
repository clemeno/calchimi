---
name: browser-check
description: Check calchfront in headless Chrome by script, with clicks, keys, taps, pinches, phone emulation and screenshots. Use after a scene, input or UI change, which the spec checks by hand in the browser.
---

# Browser check

`calchfront/scripts/browser.ts` starts `ng serve` on a free port and a headless Chrome, runs a scenario, then stops both with their child processes, even when the scenario throws.

## Steps

1. Write a scenario in `.scratch/tmp/calch-check/<ticket>.ts`, or, when later changes will want it rerun, in `calchfront/scripts/checks/<feature>.ts`, committed (like `save.ts`). Its default export receives a `BrowserPage`. The interface at the top of `browser.ts` lists every helper. After each action, `console.log` the state it changed, next to the value you expect.
2. From `calchfront`, run `node scripts/browser.ts ../.scratch/tmp/calch-check/<ticket>.ts` in the foreground and let it end. Add `--url <url>` to use a server that is already running: it is left alone.
3. Read the output and the screenshots, which go to `.scratch/tmp/calch-browser/` unless `--out` says otherwise. Exit code 1 means the scenario threw, Chrome or `ng serve` died, or the URL did not load; 130 means Ctrl+C. `PAGE` lines are the page's exceptions, console errors and warnings, and failed loads.
4. You are done when every criterion the ticket checks by hand has a state line or a screenshot showing it, on the desktop and on a phone, upright and sideways.

## Scenario

```ts
// type only: Node erases it, so the path only has to resolve for the editor
import type { BrowserPage } from '../../../calchfront/scripts/browser.ts'

export default async function (page: BrowserPage): Promise<void> {
  await page.waitFor({ expression: `${page.scene}.nav && ${page.scene}.animation`, timeoutMs: 60_000 })
  await page.click(await page.screenOf({ x: 2.5, y: 0, z: 4 }))
  await page.wait(2000)
  console.log('click (2.5, 4)', await page.evaluate(`${page.scene}.pc.position.toArray()`), '(expect x 2.5, z 4)')
  await page.device('phone-upright')
  await page.tap({ x: 195, y: 700 })
  await page.shot('phone-tap')
}
```

## Gotchas

- `page.scene` reaches the SceneView through `ng.getComponent`, which only exists in development builds (`ng serve`'s default). Its private fields (`pc`, `path`, `nav`, `controls`, `camera`, `renderer`, `plot`) can be read at runtime.
- `screenOf` projects through the camera. A point behind the camera lands elsewhere on screen, so click points in front of it.
- The scene runs in real time: `wait` after an action before you read its result.
- WebGL runs in software (SwiftShader), so frame rates mean nothing. How it feels on a real phone stays the user's check.
- Headless Chrome saves no download: read what the page downloaded with `page.downloads()`.
- A same-origin iframe of the page shares its localStorage and Web Locks, so it stands in for a second tab: reach into it through `contentDocument`, as `checks/save.ts` does.
- A killed driver cannot stop its server. Use the foreground, never `run_in_background` with a stop.
