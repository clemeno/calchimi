import type { Mesh, Scene } from 'three'
import { CanvasTexture, Color, DirectionalLight, HemisphereLight, MathUtils, MeshStandardMaterial, SRGBColorSpace } from 'three'
import { FORMAT_GAME_DATE, FORMAT_GAME_MONTH, FORMAT_GAME_TIME } from './game-time'
import type { Plot } from './plot'

// the hour in the world (spec #19, Time): the sky, the sun, the moonlight floor and the house lamps follow it, and the wall calendar and clock show it

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const SKY = { day: new Color(0x9cc7e8), dusk: new Color(0xe8a07a), night: new Color(0x0e1a2e) }
// the sun rises in the east (+x) at 06:00 and sets in the west at 18:00, leaning south (+z)
const SUN = { intensity: 1.8, distance: 12, southLean: 5, lowColor: new Color(0xffb27a), highColor: new Color(0xffffff) }
// the moonlight floor: the sky light never drops below the night intensity, tinted blue, so nights stay playable
const AMBIENT = { day: 1.6, night: 0.55, dayColor: new Color(0xffffff), nightColor: new Color(0x8ea2d8), groundColor: 0x556633 }
const LAMP_INTENSITY = 6
// the faces' canvas sizes, in pixels, in their boxes' proportions
const CALENDAR_PX = { w: 480, h: 400 }
const CLOCK_PX = { w: 256, h: 256 }
const ACCENT = '#b3261e'
// a box's front face (+z, facing away from its wall) is its 5th material group
const FRONT_FACE = 4

// a canvas drawn on the front face of a box; a glowing one stays readable in the dark, like a digital clock
function ADD_FACE (_: { mesh: Mesh, w: number, h: number, bGlow: boolean }): { context: CanvasRenderingContext2D, texture: CanvasTexture } {
  const canvas = document.createElement('canvas')
  canvas.width = _.w
  canvas.height = _.h
  const context = canvas.getContext('2d')
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error('no 2D canvas for the wall calendar and clock')
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  const face = new MeshStandardMaterial({ map: texture, ...(_.bGlow ? { emissiveMap: texture, emissive: 0xffffff } : {}) })
  const materialList = Array.from(Array(6).keys(), index => index === FRONT_FACE ? face : _.mesh.material)
  _.mesh.material = materialList.flat()
  return { context, texture }
}

// the month, weeks from Monday to Sunday, today circled
function DRAW_CALENDAR (_: { context: CanvasRenderingContext2D, now: number }): void {
  const { context } = _
  const { w, h } = CALENDAR_PX
  const today = new Date(_.now)
  const year = today.getUTCFullYear()
  const month = today.getUTCMonth()
  const dayCount = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  // how many days of the first week belong to the month before
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7
  const headerH = 64
  // a row of weekday initials, then up to 6 weeks
  const rowH = (h - headerH) / 7
  const cellW = w / 7
  context.fillStyle = 'white'
  context.fillRect(0, 0, w, h)
  context.fillStyle = ACCENT
  context.fillRect(0, 0, w, headerH)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = 'white'
  context.font = 'bold 36px Roboto, sans-serif'
  context.fillText(FORMAT_GAME_MONTH(_.now), w / 2, headerH / 2)
  context.font = 'bold 26px Roboto, sans-serif'
  context.fillStyle = '#666'
  for (const [index, initial] of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].entries()) {
    context.fillText(initial, cellW * (index + 0.5), headerH + rowH / 2)
  }
  for (const index of Array(dayCount).keys()) {
    const cell = lead + index
    const x = cellW * (cell % 7 + 0.5)
    const y = headerH + rowH * (Math.floor(cell / 7) + 1.5)
    const bToday = index + 1 === today.getUTCDate()
    if (bToday) {
      context.fillStyle = ACCENT
      context.beginPath()
      context.arc(x, y, rowH * 0.48, 0, 2 * Math.PI)
      context.fill()
    }
    context.fillStyle = bToday ? 'white' : '#222'
    context.fillText(String(index + 1), x, y)
  }
}

// HH:MM in glowing digits
function DRAW_CLOCK (_: { context: CanvasRenderingContext2D, now: number }): void {
  const { context } = _
  const { w, h } = CLOCK_PX
  context.fillStyle = '#101010'
  context.fillRect(0, 0, w, h)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#7dffa0'
  context.font = 'bold 84px Roboto, sans-serif'
  context.fillText(FORMAT_GAME_TIME(_.now), w / 2, h / 2)
}

/**
 * Lights the scene by the hour and draws the wall calendar and clock: the sky color, the sun's angle and intensity, a moonlight floor, and the house lamps at night.
 * @param _ - The scene and the Plot
 * @param _.scene - The scene, whose background becomes the sky
 * @param _.plot - The Plot, with its calendar, clock and lamps
 * @returns A step to call every frame with the game time; it redraws the faces only when the minute changes
 * @example
 * ```typescript
 * const stepWorldTime = BUILD_WORLD_TIME({ scene, plot })
 * stepWorldTime(game.now)
 * ```
 */
export function BUILD_WORLD_TIME (_: { scene: Scene, plot: Plot }): (now: number) => void {
  const sky = new Color()
  const sun = new DirectionalLight()
  const ambient = new HemisphereLight(AMBIENT.dayColor, AMBIENT.groundColor)
  _.scene.background = sky
  _.scene.add(sun, ambient)
  const calendar = ADD_FACE({ mesh: _.plot.calendar, ...CALENDAR_PX, bGlow: false })
  const clock = ADD_FACE({ mesh: _.plot.clock, ...CLOCK_PX, bGlow: true })
  let shownMinute = Number.NaN
  let shownDate = ''

  function step (now: number): void {
    // 0 at 06:00, a quarter turn at noon
    const angle = ((now % DAY_MS) / DAY_MS - 0.25) * 2 * Math.PI
    const height = Math.sin(angle)
    const daylight = MathUtils.smoothstep(height, -0.1, 0.4)
    // sunrise and sunset tint the sky
    const glow = 1 - MathUtils.smoothstep(Math.abs(height), 0, 0.3)
    sky.lerpColors(SKY.night, SKY.day, daylight).lerp(SKY.dusk, glow * 0.7)
    sun.position.set(Math.cos(angle) * SUN.distance, height * SUN.distance, SUN.southLean)
    sun.intensity = SUN.intensity * daylight
    sun.color.lerpColors(SUN.lowColor, SUN.highColor, MathUtils.smoothstep(height, 0, 0.5))
    ambient.intensity = MathUtils.lerp(AMBIENT.night, AMBIENT.day, daylight)
    ambient.color.lerpColors(AMBIENT.nightColor, AMBIENT.dayColor, daylight)
    // the lamps come on as the sun sets
    const lampLevel = 1 - MathUtils.smoothstep(height, -0.05, 0.15)
    for (const lamp of _.plot.lampList) {
      lamp.intensity = LAMP_INTENSITY * lampLevel
    }

    const minute = Math.floor(now / MINUTE_MS)
    if (minute !== shownMinute) {
      shownMinute = minute
      DRAW_CLOCK({ context: clock.context, now })
      clock.texture.needsUpdate = true
      const date = FORMAT_GAME_DATE(now)
      if (date !== shownDate) {
        shownDate = date
        DRAW_CALENDAR({ context: calendar.context, now })
        calendar.texture.needsUpdate = true
      }
    }
  }

  return step
}
