// Drives calchfront in headless Chrome over the DevTools protocol, for the hand checks of the scene and the UI (AGENTS.md, Tests).
// From calchfront: node scripts/browser.ts <scenario.ts> [--url <a running app>] [--out <screenshot folder>]
// Without --url it starts its own ng serve on a free port. Chrome and the server are stopped with their child processes
// when the scenario ends, even when it fails or Ctrl+C stops it. How to write a scenario: .claude/skills/browser-check/SKILL.md.
import { spawn, spawnSync } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { constants, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { IS_SET, TO_STRING, WAIT_MS } from 'cme-utils'

export interface Point {
  x: number
  y: number
}

export type DeviceName = 'desktop' | 'phone-upright' | 'phone-sideways'

export interface BrowserPage {
  // the expression that reaches the SceneView component in the page (development builds only)
  scene: string
  // runs an expression in the page and returns its value as JSON; awaits a promise; an exception rejects
  evaluate: (v: string) => Promise<unknown>
  // polls an expression until it is truthy; a page exception while polling counts as falsy, a dead Chrome throws
  waitFor: (_: { expression: string, timeoutMs?: number }) => Promise<void>
  wait: (v: number) => Promise<void>
  // saves a PNG of the viewport, prints its path and returns it
  shot: (v: string) => Promise<string>
  // the viewport: a 1280×720 desktop, or a phone with touch, held upright (390×844) or sideways (844×390)
  device: (v: DeviceName) => Promise<void>
  // the screen point of a world point, through the scene's camera
  screenOf: (_: { x: number, y: number, z: number }) => Promise<Point>
  // the center of the first button in `within` (a CSS selector; the whole page by default) whose text, its icons' names left out,
  // starts with `text`, scrolled into view as a player would; for click or tap; throws when there is none
  buttonAt: (_: { text: string, within?: string }) => Promise<Point>
  click: (_: Point & { button?: MouseButton }) => Promise<void>
  drag: (_: { from: Point, to: Point, button?: MouseButton }) => Promise<void>
  // a positive deltaY scrolls down, which zooms out
  wheel: (_: Point & { deltaY: number }) => Promise<void>
  // presses a key by its code (KeyW, ArrowUp, Escape), holds it, then releases it
  key: (_: { code: string, holdMs?: number }) => Promise<void>
  tap: (v: Point) => Promise<void>
  touchDrag: (_: { from: Point, to: Point }) => Promise<void>
  // two fingers either side of the point, from one gap to the other: a growing gap zooms in
  pinch: (_: Point & { fromGap: number, toGap: number }) => Promise<void>
  // the files downloaded since the last call, oldest first, read as text: headless Chrome saves none, so each link clicked by script
  // for its download (as Export does) is caught and read instead; a download from a real click on a link in the page is lost
  downloads: () => Promise<Array<{ name: string, text: string }>>
  // any DevTools protocol command, for what the helpers above do not cover
  send: (_: { method: string, params?: object }) => Promise<unknown>
}

type MouseButton = 'left' | 'right'

interface CdpMessage {
  id?: number
  method?: string
  // the fields of the events this script logs: Runtime.consoleAPICalled, Runtime.exceptionThrown, Log.entryAdded
  params?: {
    type?: string
    args?: Array<{ value?: unknown, description?: string }>
    exceptionDetails?: { text: string, exception?: { description?: string } }
    entry?: { level: string, text: string, url?: string }
  }
  result?: unknown
  error?: { message: string }
}

interface EvaluateResult {
  result: { value?: unknown }
  exceptionDetails?: { text: string, exception?: { description?: string } }
}

const CALCHFRONT_DIR = join(import.meta.dirname, '..')
const POLL_MS = 250
const SERVER_TIMEOUT_MS = 180_000
const CHROME_TIMEOUT_MS = 20_000
const WAIT_FOR_TIMEOUT_MS = 30_000
const DRAG_STEP_COUNT = 10
const DRAG_STEP_MS = 30
const TAP_MS = 50
const KEY_HOLD_MS = 50
const DEVICE_SETTLE_MS = 500
const SERVER_LOG_TAIL = 4000
const CONNECTION_LOST = 'the DevTools connection closed: Chrome has exited'
const SCENE = "ng.getComponent(document.querySelector('app-scene-view'))"
// runs in every document before its scripts: see `downloads`
const DOWNLOAD_HOOK = `(() => {
  const click = HTMLAnchorElement.prototype.click
  window.__downloadList = []
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download')) {
      const name = this.download
      window.__downloadList.push(fetch(this.href).then(reply => reply.text()).then(text => ({ name, text })))
    } else {
      click.call(this)
    }
  }
})()`
const BUTTONS: Record<MouseButton | 'none', number> = { none: 0, left: 1, right: 2 }
const VIRTUAL_KEY_CODE: Partial<Record<string, number>> = { Escape: 27, Enter: 13, Space: 32, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }
const DEVICE: Record<DeviceName, { width: number, height: number, deviceScaleFactor: number, mobile: boolean }> = {
  desktop: { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false },
  'phone-upright': { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
  'phone-sideways': { width: 844, height: 390, deviceScaleFactor: 3, mobile: true },
}
const CHROME_PATH_LIST = [
  process.env['CHROME_PATH'],
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
]
// on POSIX a detached child leads its own process group, so the whole group can be stopped
const B_POSIX = process.platform !== 'win32'

// polls the test until it passes, or throws with the label once the time is up
async function POLL (_: { test: () => Promise<boolean>, timeoutMs: number, label: string }): Promise<void> {
  const end = Date.now() + _.timeoutMs
  let bPassed = await _.test()
  while (!bPassed && Date.now() < end) {
    await WAIT_MS(POLL_MS)
    bPassed = await _.test()
  }
  if (!bPassed) {
    throw new Error(`timed out after ${_.timeoutMs} ms: ${_.label}`)
  }
}

async function FREE_PORT (): Promise<number> {
  const { promise, resolve: done, reject } = Promise.withResolvers<number>()
  const server = createServer()
  server.on('error', reject)
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    const port = IS_SET(address) && typeof address !== 'string' ? address.port : 0
    server.close(() => { done(port) })
  })
  return await promise
}

// a stopped process must take its children with it: an orphaned ng serve kept its port after #20 and #21
function STOP_TREE (v: ChildProcess): void {
  if (IS_SET(v.pid) && B_POSIX) {
    try {
      process.kill(-v.pid, 'SIGTERM')
    } catch {
      // the group has already exited
    }
  } else if (IS_SET(v.pid)) {
    spawnSync('taskkill', ['/pid', TO_STRING(v.pid), '/T', '/F'], { stdio: 'ignore' })
  }
}

// prints what the page reports as broken: exceptions, console errors and warnings, failed loads
function LOG_PAGE_PROBLEM (v: CdpMessage): void {
  const params = v.params ?? {}
  if (v.method === 'Runtime.exceptionThrown') {
    console.log('PAGE exception', params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text)
  } else if (v.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type ?? '')) {
    console.log(`PAGE console.${params.type ?? ''}`, (params.args ?? []).map(arg => arg.description ?? JSON.stringify(arg.value)).join(' '))
  } else if (v.method === 'Log.entryAdded' && params.entry?.level === 'error') {
    console.log('PAGE log', params.entry.text, params.entry.url ?? '')
  }
}

// the key value and Windows key code Chrome wants beside the code: KeyW is 'w' and 87, Digit1 is '1' and 49
function KEY_EVENT (v: string): { code: string, key: string, windowsVirtualKeyCode: number } {
  const letterOrDigit = /^(?:Key|Digit)(.)$/.exec(v)?.[1]
  const spaceOrNamed = v === 'Space' ? ' ' : v
  const key = IS_SET(letterOrDigit) ? letterOrDigit.toLowerCase() : spaceOrNamed
  return { code: v, key, windowsVirtualKeyCode: VIRTUAL_KEY_CODE[v] ?? key.toUpperCase().charCodeAt(0) }
}

async function START_SERVER (_: { childList: ChildProcess[] }): Promise<string> {
  const port = await FREE_PORT()
  const url = `http://localhost:${port}/`
  const ngPath = join(CALCHFRONT_DIR, 'node_modules', '@angular', 'cli', 'bin', 'ng.js')
  const child = spawn(process.execPath, [ngPath, 'serve', '--port', TO_STRING(port)], {
    cwd: CALCHFRONT_DIR,
    detached: B_POSIX,
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  _.childList.push(child)
  let log = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk: Buffer) => { log = (log + TO_STRING(chunk)).slice(-SERVER_LOG_TAIL) })
  }
  let exitText = ''
  // 'close' comes after the output ends, so the log printed below is complete
  child.on('close', () => { exitText = TO_STRING(child.exitCode ?? child.signalCode) })
  try {
    await POLL({
      label: `ng serve on ${url}`,
      timeoutMs: SERVER_TIMEOUT_MS,
      test: async () => {
        if (exitText !== '') {
          throw new Error(`ng serve exited (${exitText}) before serving ${url}`)
        }
        return await fetch(url).then(response => response.ok, () => false)
      },
    })
  } catch (error) {
    console.error(log)
    throw error
  }
  console.log('serving', url)
  return url
}

async function START_CHROME (_: { childList: ChildProcess[], profileDir: string }): Promise<string> {
  const chromePath = CHROME_PATH_LIST.find(path => IS_SET(path) && existsSync(path))
  if (!IS_SET(chromePath)) {
    throw new Error('no Chrome or Edge found: set CHROME_PATH')
  }
  const port = await FREE_PORT()
  const argList = [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${_.profileDir}`,
    `--window-size=${DEVICE.desktop.width},${DEVICE.desktop.height}`,
    // WebGL on software rendering: the frame rate says nothing about real hardware
    '--enable-unsafe-swiftshader',
    '--no-first-run',
    'about:blank',
  ]
  _.childList.push(spawn(chromePath, argList, { detached: B_POSIX, stdio: 'ignore' }))
  let webSocketUrl = ''
  await POLL({
    label: 'Chrome DevTools',
    timeoutMs: CHROME_TIMEOUT_MS,
    test: async () => {
      const targetList = await fetch(`http://127.0.0.1:${port}/json/list`)
        .then(async response => await (response.json() as Promise<Array<{ type: string, webSocketDebuggerUrl: string }>>), () => [])
      webSocketUrl = targetList.find(target => target.type === 'page')?.webSocketDebuggerUrl ?? ''
      return webSocketUrl !== ''
    },
  })
  return webSocketUrl
}

async function CONNECT (v: string): Promise<{ socket: WebSocket, send: BrowserPage['send'] }> {
  const socket = new WebSocket(v)
  const pending = new Map<number, PromiseWithResolvers<unknown>>()
  let lastId = 0
  socket.addEventListener('message', event => {
    const message = JSON.parse(TO_STRING(event.data)) as CdpMessage
    LOG_PAGE_PROBLEM(message)
    const waiter = IS_SET(message.id) ? pending.get(message.id) : undefined
    if (IS_SET(message.id)) {
      pending.delete(message.id)
    }
    if (IS_SET(waiter) && IS_SET(message.error)) {
      waiter.reject(new Error(message.error.message))
    } else if (IS_SET(waiter)) {
      waiter.resolve(message.result)
    }
  })
  // a dead Chrome sends no reply: fail every command still waiting, and every later one
  socket.addEventListener('close', () => {
    for (const waiter of pending.values()) {
      waiter.reject(new Error(CONNECTION_LOST))
    }
    pending.clear()
  })
  async function send (_: { method: string, params?: object }): Promise<unknown> {
    if (socket.readyState !== WebSocket.OPEN) {
      throw new Error(CONNECTION_LOST)
    }
    lastId += 1
    const waiter = Promise.withResolvers<unknown>()
    pending.set(lastId, waiter)
    socket.send(JSON.stringify({ id: lastId, method: _.method, params: _.params ?? {} }))
    return await waiter.promise
  }
  const opened = Promise.withResolvers<undefined>()
  socket.addEventListener('open', () => { opened.resolve(undefined) })
  socket.addEventListener('error', () => { opened.reject(new Error(`cannot connect to ${v}`)) })
  await opened.promise
  return { socket, send }
}

function OPEN_PAGE (_: { send: BrowserPage['send'], outDir: string }): BrowserPage {
  const { send, outDir } = _
  let shotCount = 0

  async function evaluate (v: string): Promise<unknown> {
    const reply = await send({ method: 'Runtime.evaluate', params: { expression: v, returnByValue: true, awaitPromise: true } }) as EvaluateResult
    if (IS_SET(reply.exceptionDetails)) {
      throw new Error(`${reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text}\n  in: ${v}`)
    }
    return reply.result.value
  }

  async function mouse (_: Point & { type: string, button: MouseButton | 'none', bHeld: boolean }): Promise<void> {
    await send({
      method: 'Input.dispatchMouseEvent',
      params: { type: _.type, x: _.x, y: _.y, button: _.button, buttons: _.bHeld ? BUTTONS[_.button] : 0, clickCount: 1, pointerType: 'mouse' },
    })
  }

  async function touch (_: { type: string, pointList: Point[] }): Promise<void> {
    await send({ method: 'Input.dispatchTouchEvent', params: { type: _.type, touchPoints: Array.from(_.pointList.entries(), ([id, point]) => ({ ...point, id })) } })
  }

  // the points between from and to, from excluded
  function stepList (_: { from: Point, to: Point }): Point[] {
    return [...Array(DRAG_STEP_COUNT).keys()].map(index => {
      const t = (index + 1) / DRAG_STEP_COUNT
      return { x: _.from.x + (_.to.x - _.from.x) * t, y: _.from.y + (_.to.y - _.from.y) * t }
    })
  }

  return {
    scene: SCENE,
    evaluate,
    async waitFor (_) {
      // a page exception, or a page still navigating, counts as falsy; a dead Chrome does not
      async function test (): Promise<boolean> {
        return await evaluate(`!!(${_.expression})`).then(value => value === true, (error: unknown) => {
          if (error instanceof Error && error.message === CONNECTION_LOST) {
            throw error
          }
          return false
        })
      }
      await POLL({ label: _.expression, timeoutMs: _.timeoutMs ?? WAIT_FOR_TIMEOUT_MS, test })
    },
    async wait (v) {
      await WAIT_MS(v)
    },
    async shot (v) {
      const reply = await send({ method: 'Page.captureScreenshot', params: { format: 'png' } }) as { data: string }
      shotCount += 1
      const path = join(outDir, `${shotCount}-${v}.png`)
      writeFileSync(path, Buffer.from(reply.data, 'base64'))
      console.log('shot', path)
      return path
    },
    async device (v) {
      await send({ method: 'Emulation.setDeviceMetricsOverride', params: DEVICE[v] })
      await send({ method: 'Emulation.setTouchEmulationEnabled', params: { enabled: DEVICE[v].mobile, maxTouchPoints: 5 } })
      await WAIT_MS(DEVICE_SETTLE_MS)
    },
    async screenOf (_) {
      const expression = `(() => { const sv = ${SCENE}; const v = sv.camera.position.clone().set(${_.x}, ${_.y}, ${_.z}).project(sv.camera); const r = sv.renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height } })()`
      return await evaluate(expression) as Point
    },
    async buttonAt (_) {
      const root = IS_SET(_.within) ? `document.querySelector(${JSON.stringify(_.within)})` : 'document'
      const expression = `(() => {
        const button = [...(${root}?.querySelectorAll('button') ?? [])].find(each => {
          const copy = each.cloneNode(true)
          for (const icon of copy.querySelectorAll('mat-icon')) { icon.remove() }
          return copy.textContent.replace(/\\s+/g, ' ').trim().startsWith(${JSON.stringify(_.text)})
        })
        if (!button) { throw new Error('no button starting with ' + ${JSON.stringify(JSON.stringify(_.text))}) }
        button.scrollIntoView({ block: 'nearest' })
        const r = button.getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      })()`
      return await evaluate(expression) as Point
    },
    async click (_) {
      const button = _.button ?? 'left'
      await mouse({ ..._, type: 'mouseMoved', button: 'none', bHeld: false })
      await mouse({ ..._, type: 'mousePressed', button, bHeld: true })
      await mouse({ ..._, type: 'mouseReleased', button, bHeld: false })
    },
    async drag (_) {
      const button = _.button ?? 'left'
      await mouse({ ..._.from, type: 'mouseMoved', button: 'none', bHeld: false })
      await mouse({ ..._.from, type: 'mousePressed', button, bHeld: true })
      for (const point of stepList(_)) {
        await WAIT_MS(DRAG_STEP_MS)
        await mouse({ ...point, type: 'mouseMoved', button, bHeld: true })
      }
      await mouse({ ..._.to, type: 'mouseReleased', button, bHeld: false })
    },
    async wheel (_) {
      await send({ method: 'Input.dispatchMouseEvent', params: { type: 'mouseWheel', x: _.x, y: _.y, deltaX: 0, deltaY: _.deltaY } })
    },
    async key (_) {
      await send({ method: 'Input.dispatchKeyEvent', params: { type: 'rawKeyDown', ...KEY_EVENT(_.code) } })
      await WAIT_MS(_.holdMs ?? KEY_HOLD_MS)
      await send({ method: 'Input.dispatchKeyEvent', params: { type: 'keyUp', ...KEY_EVENT(_.code) } })
    },
    async tap (v) {
      await touch({ type: 'touchStart', pointList: [v] })
      await WAIT_MS(TAP_MS)
      await touch({ type: 'touchEnd', pointList: [] })
    },
    async touchDrag (_) {
      await touch({ type: 'touchStart', pointList: [_.from] })
      for (const point of stepList(_)) {
        await WAIT_MS(DRAG_STEP_MS)
        await touch({ type: 'touchMove', pointList: [point] })
      }
      await touch({ type: 'touchEnd', pointList: [] })
    },
    async pinch (_) {
      function fingers (v: number): Point[] {
        return [{ x: _.x - v / 2, y: _.y }, { x: _.x + v / 2, y: _.y }]
      }
      await touch({ type: 'touchStart', pointList: fingers(_.fromGap) })
      for (const point of stepList({ from: { x: _.fromGap, y: 0 }, to: { x: _.toGap, y: 0 } })) {
        await WAIT_MS(DRAG_STEP_MS)
        await touch({ type: 'touchMove', pointList: fingers(point.x) })
      }
      await touch({ type: 'touchEnd', pointList: [] })
    },
    async downloads () {
      return await evaluate('Promise.all(window.__downloadList.splice(0))') as Array<{ name: string, text: string }>
    },
    send,
  }
}

async function MAIN (): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { url: { type: 'string' }, out: { type: 'string' } } })
  const [scenarioPath] = positionals
  if (!IS_SET(scenarioPath)) {
    throw new Error('usage: node scripts/browser.ts <scenario.ts> [--url <a running app>] [--out <screenshot folder>]')
  }
  const outDir = resolve(values.out ?? join(CALCHFRONT_DIR, '..', '.scratch', 'tmp', 'calch-browser'))
  mkdirSync(outDir, { recursive: true })
  const childList: ChildProcess[] = []
  const profileDir = mkdtempSync(join(tmpdir(), 'calch-chrome-'))
  let socket: WebSocket | undefined
  // runs once, however the run ends; its own failure is logged, so the exit code stays the scenario's
  function cleanUp (): void {
    socket?.close()
    for (const child of childList) {
      STOP_TREE(child)
    }
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch (error) {
      console.error('cannot remove the Chrome profile', profileDir, error)
    }
  }
  // on POSIX the children lead their own process groups, so Ctrl+C reaches only Node: stop them here
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      console.error(`${signal}: stopping Chrome and ng serve`)
      cleanUp()
      process.exit(128 + constants.signals[signal])
    })
  }
  try {
    const scenario = await import(pathToFileURL(resolve(scenarioPath)).href) as { default: (v: BrowserPage) => Promise<void> }
    const url = values.url ?? await START_SERVER({ childList })
    const connection = await CONNECT(await START_CHROME({ childList, profileDir }))
    socket = connection.socket
    const page = OPEN_PAGE({ send: connection.send, outDir })
    for (const method of ['Runtime.enable', 'Log.enable', 'Page.enable']) {
      await page.send({ method })
    }
    await page.send({ method: 'Page.addScriptToEvaluateOnNewDocument', params: { source: DOWNLOAD_HOOK } })
    const navigation = await page.send({ method: 'Page.navigate', params: { url } }) as { errorText?: string }
    if (IS_SET(navigation.errorText)) {
      throw new Error(`cannot open ${url}: ${navigation.errorText}`)
    }
    await page.waitFor({ expression: "document.readyState === 'complete'" })
    await scenario.default(page)
  } finally {
    cleanUp()
  }
}

// the open socket would keep Node alive: exit once the scenario and the cleanup are done
MAIN().then(() => { process.exit(0) }, (error: unknown) => {
  console.error(error)
  process.exit(1)
})
