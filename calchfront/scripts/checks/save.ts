// The Save by hand (#38): the writer, a reload, the "can't save" banner, Settings' Export, Import and Restart, a second tab,
// an unreadable Save, and storage failing at start. Rerun it after a change to the Save:
// from calchfront, node scripts/browser.ts scripts/checks/save.ts; each line prints what it saw next to what to expect.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { BrowserPage } from '../browser.ts'

// the files Import picks
const FILE_DIR = join(import.meta.dirname, '..', '..', '..', '.scratch', 'tmp', 'save-check')
const GAME = "ng.getComponent(document.querySelector('app-root')).game"
const SETTINGS = 'app-settings-app'
// the open confirmation's buttons: the last row of the Settings app
const CONFIRMATION = 'app-settings-app .actions:last-of-type'
const UNREADABLE_SAVE = '{"format":"calchimi-save","version":0,"state":{"coins":1}}'

export default async function (page: BrowserPage): Promise<void> {
  rmSync(FILE_DIR, { recursive: true, force: true })
  mkdirSync(FILE_DIR, { recursive: true })
  async function saved (): Promise<string> {
    return JSON.stringify(await page.evaluate("(() => { const s = JSON.parse(localStorage.getItem('calchimi-save') ?? 'null'); return s && { format: s.format, version: s.version, coins: s.state?.coins, now: new Date(s.state?.now).toISOString() } })()"))
  }
  async function live (): Promise<string> {
    return JSON.stringify(await page.evaluate(`({ status: ${GAME}.status(), coins: ${GAME}.state().coins, now: new Date(${GAME}.now).toISOString(), banner: document.querySelector('.banner')?.textContent ?? null })`))
  }
  async function pc (): Promise<string> {
    return JSON.stringify(await page.evaluate(`${page.scene}.pc.position.toArray().map(v => +v.toFixed(2))`))
  }
  async function notes (): Promise<string> {
    return JSON.stringify(await page.evaluate(`[...document.querySelectorAll('${SETTINGS} .note')].map(p => p.textContent.trim())`))
  }
  async function ready (): Promise<void> {
    await page.waitFor({ expression: `${page.scene}.nav && ${page.scene}.animation`, timeoutMs: 60_000 })
  }
  async function reload (): Promise<void> {
    await page.send({ method: 'Page.reload' })
    await page.wait(1000)
    await page.waitFor({ expression: "document.readyState === 'complete'" })
  }
  async function pick (name: string): Promise<void> {
    const { root } = await page.send({ method: 'DOM.getDocument' }) as { root: { nodeId: number } }
    const { nodeId } = await page.send({ method: 'DOM.querySelector', params: { nodeId: root.nodeId, selector: 'input[type=file]' } }) as { nodeId: number }
    await page.send({ method: 'DOM.setFileInputFiles', params: { files: [join(FILE_DIR, name)], nodeId } })
    await page.wait(500)
  }

  await ready()
  await page.wait(1500)
  console.log('start: saved', await saved(), 'live', await live(), '(expect calchimi-save, version 1, 30 Coins)')
  await page.evaluate(`${GAME}.state.update(s => ({ ...s, coins: 99 }))`)
  await page.wait(1200)
  console.log('a change: saved', await saved(), '(expect 99 Coins within a second)')
  const before = await saved()
  await page.wait(10_500)
  console.log('10 s on: saved', await saved(), 'was', before, '(expect `now` about 4 game minutes later)')
  const startSpot = await pc()
  await page.click(await page.screenOf({ x: 2.5, y: 0, z: 4 }))
  await page.wait(2000)
  const liveBefore = await live()
  await reload()
  await ready()
  console.log('reload: live', await live(), 'was', liveBefore, '(expect 99 Coins, the same `now` within a second)')
  console.log('reload: PC', await pc(), 'start spot', startSpot, '(expect the start spot)')

  await page.evaluate("window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError') }")
  await page.evaluate(`${GAME}.state.update(s => ({ ...s, coins: 77 }))`)
  await page.wait(1200)
  console.log('refused: live', await live(), 'saved', await saved(), '(expect playing, the banner, 99 Coins saved)')
  await page.shot('save-banner')
  await page.evaluate('Storage.prototype.setItem = window.__setItem')
  await page.wait(10_500)
  console.log('retried: live', await live(), 'saved', await saved(), '(expect no banner, 77 Coins saved)')

  await page.key({ code: 'Escape' })
  await page.wait(800)
  await page.click(await page.buttonAt({ text: 'Export', within: SETTINGS }))
  const [exported] = await page.downloads()
  console.log('Export:', exported?.name, '(expect calchimi-2027-01-01-HHMM.json at the game time)', await live())
  await page.click(await page.buttonAt({ text: 'Restart', within: SETTINGS }))
  await page.wait(500)
  console.log('Restart:', await notes(), 'focus on', await page.evaluate('document.activeElement.textContent.trim()'), '(expect "Start a new game? …", Cancel)')
  await page.shot('save-restart-confirmation')
  await page.click(await page.buttonAt({ text: 'Export first', within: CONFIRMATION }))
  console.log('Export first:', JSON.stringify((await page.downloads()).map(file => file.name)))
  await page.click(await page.buttonAt({ text: 'Cancel', within: CONFIRMATION }))
  await page.wait(300)
  console.log('Cancel:', await notes(), await live(), '(expect no note, 77 Coins)')

  const save = JSON.parse(exported?.text ?? '{}') as { state: { now: number } }
  writeFileSync(join(FILE_DIR, 'damaged.json'), 'not JSON')
  writeFileSync(join(FILE_DIR, 'other-version.json'), JSON.stringify({ ...save, version: 0 }))
  writeFileSync(join(FILE_DIR, 'other-game.json'), JSON.stringify({ hello: 'world' }))
  writeFileSync(join(FILE_DIR, 'good.json'), JSON.stringify({ ...save, state: { ...save.state, coins: 555, now: Date.UTC(2027, 0, 4, 10, 40) } }))
  for (const name of ['damaged.json', 'other-version.json', 'other-game.json']) {
    await pick(name)
    console.log('Import', name, await notes(), await live(), '(expect why, 77 Coins)')
  }
  await pick('good.json')
  console.log('Import good.json:', await notes(), '(expect "Replace this game with the imported one, on 2027-01-04 at 10:40? …")')
  await page.shot('save-import-confirmation')
  await page.click(await page.buttonAt({ text: 'Replace', within: CONFIRMATION }))
  await page.wait(1300)
  console.log('Replace: live', await live(), 'saved', await saved(), '(expect 555 Coins on 2027-01-04 10:40)')
  for (const name of ['phone-upright', 'phone-sideways'] as const) {
    await page.device(name)
    await page.tap(await page.buttonAt({ text: 'Restart', within: SETTINGS }))
    await page.wait(500)
    await page.shot(`save-${name}-restart-confirmation`)
    await page.tap(await page.buttonAt({ text: 'Cancel', within: CONFIRMATION }))
  }
  await page.device('desktop')
  await page.click(await page.buttonAt({ text: 'Restart', within: SETTINGS }))
  await page.wait(300)
  await page.click(await page.buttonAt({ text: 'Restart', within: CONFIRMATION }))
  await page.wait(1300)
  console.log('Restart: live', await live(), 'saved', await saved(), '(expect 30 Coins on 2027-01-01 at 08:00)')
  await page.key({ code: 'KeyQ' })

  // a same-origin iframe shares localStorage and the Web Locks, so it stands in for a second tab
  await page.evaluate("document.body.insertAdjacentHTML('beforeend', '<iframe id=tab2 src=\"' + location.href + '\" style=\"position:fixed;inset:0;width:100%;height:100%;z-index:9999;border:0\"></iframe>')")
  await page.wait(6000)
  console.log('second tab:', JSON.stringify(await page.evaluate('tab2.contentDocument.body.innerText.trim()')), '(expect "calchimi is open in another tab", Play here)')
  await page.shot('save-second-tab')
  await page.evaluate("tab2.contentDocument.querySelector('button').click()")
  await page.wait(1000)
  console.log('Play here, the first tab open:', JSON.stringify(await page.evaluate('tab2.contentDocument.body.innerText.trim()')), '(expect the same screen)')
  await page.evaluate('tab2.remove()')

  // the reload's own pagehide write is refused, so the unreadable Save stays
  await page.evaluate(`window.__setItem = Storage.prototype.setItem; window.__setItem.call(localStorage, 'calchimi-save', ${JSON.stringify(UNREADABLE_SAVE)}); Storage.prototype.setItem = function () { throw new DOMException('off', 'QuotaExceededError') }`)
  await reload()
  await page.wait(3000)
  console.log('unreadable:', JSON.stringify(await page.evaluate('document.body.innerText.trim()')), 'untouched', await page.evaluate("localStorage.getItem('calchimi-save')") === UNREADABLE_SAVE, '(expect the screen, true)')
  await page.shot('save-unreadable')
  await page.click(await page.buttonAt({ text: 'Export it' }))
  const [unreadable] = await page.downloads()
  console.log('Export it:', unreadable?.name, unreadable?.text === UNREADABLE_SAVE, '(expect calchimi-save.json, true)')
  await page.device('phone-upright')
  await page.shot('save-unreadable-phone-upright')
  await page.device('desktop')
  await page.click(await page.buttonAt({ text: 'Restart' }))
  await ready()
  await page.wait(1500)
  console.log('Restart: live', await live(), 'saved', await saved(), '(expect 30 Coins saved)')

  const { identifier } = await page.send({ method: 'Page.addScriptToEvaluateOnNewDocument', params: { source: "Storage.prototype.getItem = function () { throw new DOMException('denied', 'SecurityError') }; Storage.prototype.setItem = Storage.prototype.getItem" } }) as { identifier: string }
  await reload()
  await ready()
  await page.wait(1500)
  console.log('storage fails at start: live', await live(), '(expect playing, 30 Coins, the banner)')
  for (const name of ['phone-upright', 'phone-sideways'] as const) {
    await page.device(name)
    await page.shot(`save-banner-${name}`)
  }
  await page.send({ method: 'Page.removeScriptToEvaluateOnNewDocument', params: { identifier } })
}
