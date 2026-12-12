import { computed, Injectable, signal } from '@angular/core'
import { IS_SET } from 'cme-utils'
import { ADVANCE } from './game/advance'
import type { GameState } from './game/game-state'
import { NEW_GAME } from './game/game-state'
import { READ_SAVE, SAVE_KEY, WRITE_SAVE } from './game/save'
import { SLEEP, SLEEP_BLOCKER } from './game/sleep'
import { FORMAT_GAME_DATE, FORMAT_GAME_TIME } from './game-time'

// a game day lasts one real hour (ADR 0003)
const GAME_SPEED = 24
// the longest real frame that counts: the render loop stops in a hidden tab, and its long first frame back must not catch up (ADR 0003)
const MAX_TICK_MS = 250
// one real second, in game milliseconds: the clock's step
const CLOCK_STEP_MS = 1000 * GAME_SPEED
// real milliseconds the screen takes to fade to black for Sleep, and as many to clear
export const SLEEP_FADE_MS = 600
// real milliseconds: the Save is written at most this often after a change, and at least this often to keep `now` (spec #19, Save)
const SAVE_STEP_MS = 1000
const SAVE_KEEP_NOW_MS = 10_000
// Safari fails a download whose blob URL is revoked in the tick of the click
const DOWNLOAD_URL_LIFETIME_MS = 40_000

// what the side or bottom sheet shows: the clicked mesh's userData; UI state, never saved
export interface PanelTarget {
  kind: string
  id: string
}

// the kinds a click, F or Enter opens: each has a panel, except the wall calendar, which brings out the Smartphone on the Agenda
export const PANEL_KIND_LIST = ['bed', 'setup', 'parcel', 'couch', 'calendar', 'patient']

// where the Smartphone is: at the belt, or held on one of its screens (spec #19, Smartphone behavior)
export type PhoneScreen = 'holstered' | 'locked' | 'home' | 'drawer' | 'stock' | 'shop' | 'agenda' | 'trash' | 'career' | 'settings'

// the Shop's tabs (spec #19, Smartphone behavior)
export type ShopTab = 'seeds' | 'setups' | 'orders'

// before the game runs: taking the Web Lock and reading the Save, then playing, or blocked by another tab or a Save it can't read (spec #19, Save)
export type GameStatus = 'starting' | 'other-tab' | 'unreadable' | 'playing'

// the browser saves the text as a file
function DOWNLOAD (_: { text: string, name: string }): void {
  const url = URL.createObjectURL(new Blob([_.text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = _.name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => { URL.revokeObjectURL(url) }, DOWNLOAD_URL_LIFETIME_MS)
}

// holds the game state for Angular, drives game time from the scene's render loop (ADR 0002), and keeps the Save (spec #19, Save)
@Injectable({ providedIn: 'root' })
export class Game {
  readonly status = signal<GameStatus>('starting')
  // the browser refused the last write, or the read at start: the banner asks for Export
  readonly bSaveFailed = signal(false)
  // the Save that can't be read, for "Export it", untouched
  private unreadableSave = ''
  // the state last written, and when, real milliseconds
  private writtenState: GameState | null = null
  private writtenAt = 0
  readonly state = signal<GameState>(NEW_GAME())
  // game milliseconds, moved every frame: a plain field, so nothing re-renders every frame
  now = this.state().now
  // `now` floored to the real second, for countdowns: a signal notifies only when its value changes
  readonly clock = signal(this.now)
  readonly panelTarget = signal<PanelTarget | null>(null)
  // the object F or Enter would open, set by the scene when it changes: the prompt names it
  readonly facingTarget = signal<PanelTarget | null>(null)
  // UI state, never saved: a new session starts with it at the belt
  readonly phoneScreen = signal<PhoneScreen>('holstered')
  // the Shop's cart, counts by Seed or Setup id: UI state, never saved, kept while the phone is away
  readonly cart = signal<Record<string, number>>({})
  // the Shop's tab: UI state, never saved; Seeds each time the Shop opens, unless a Parcel's Notification opens it on Orders
  readonly shopTab = signal<ShopTab>('seeds')
  // the corner button's badge, the status bar's count and the LED
  readonly unreadCount = computed(() => this.state().notificationList.filter(notification => !notification.bRead).length)
  // the screen is black while the PC Sleeps: UI state, never saved
  readonly bAsleep = signal(false)

  constructor () {
    setInterval(() => { this.writeDue() }, SAVE_STEP_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.write()
      }
    })
    window.addEventListener('pagehide', () => { this.write() })
    this.start()
  }

  // takes the Web Lock, held until the tab closes, then reads the Save; "Play here" retries in a second tab
  start (): void {
    this.lockThenLoad().catch((error: unknown) => { console.error('the game could not start', error) })
  }

  private async lockThenLoad (): Promise<void> {
    // Web Locks need a secure context: over plain http (a phone on the LAN), each tab plays without the lock
    const bLocked = 'locks' in navigator
      ? await new Promise<boolean>(resolve => {
        navigator.locks.request(SAVE_KEY, { ifAvailable: true }, async lock => {
          resolve(IS_SET(lock))
          // never settles while the lock is held, so the tab keeps it
          await (IS_SET(lock) ? new Promise(() => undefined) : Promise.resolve())
        }).catch((error: unknown) => {
          console.warn('the Web Lock failed: this tab plays without it', error)
          resolve(true)
        })
      })
      : true
    if (bLocked) {
      this.load()
    } else if (this.status() !== 'playing') {
      // a second "Play here" while the first takes the lock: the tab itself holds it
      this.status.set('other-tab')
    }
  }

  // a new game when there is no Save, or when storage fails, with the banner; a Save that can't be read waits for the player's choice
  private load (): void {
    let text: string | null = null
    try {
      text = localStorage.getItem(SAVE_KEY)
    } catch (error) {
      console.warn('the browser refused to read the Save', error)
      this.bSaveFailed.set(true)
    }
    const state = IS_SET(text) ? READ_SAVE(text) : NEW_GAME()
    if (typeof state === 'string') {
      this.unreadableSave = text ?? ''
      this.status.set('unreadable')
    } else {
      this.play(state)
    }
  }

  // replaces the game, at start and on Import or Restart; the writer saves it within a second
  play (state: GameState): void {
    this.setNow(state.now)
    this.state.set(state)
    this.status.set('playing')
  }

  // downloads the Save, named from the game date and time: calchimi-2027-01-04-1040.json
  export (): void {
    DOWNLOAD({ text: WRITE_SAVE({ state: this.state(), now: this.now }), name: `calchimi-${FORMAT_GAME_DATE(this.now)}-${FORMAT_GAME_TIME(this.now).replace(':', '')}.json` })
  }

  // downloads the Save that can't be read, as it is
  exportUnreadable (): void {
    DOWNLOAD({ text: this.unreadableSave, name: `${SAVE_KEY}.json` })
  }

  tick (dtMs: number): void {
    this.setNow(this.now + Math.min(dtMs, MAX_TICK_MS) * GAME_SPEED)
    // ADVANCE returns the same object when nothing is due, and setting the same object writes nothing
    this.state.set(ADVANCE({ state: this.state(), now: this.now }))
  }

  // Sleep behind a fade: the screen goes black, `now` jumps while it is, then it clears (spec #19, Time);
  // a time that comes during the fade needs no jump, since the ticks have applied what was due
  sleep (until: number): void {
    if (SLEEP_BLOCKER({ state: this.state(), now: this.now, until }) === '') {
      this.bAsleep.set(true)
      setTimeout(() => {
        const state = SLEEP({ state: this.state(), now: this.now, until })
        if (state !== this.state()) {
          this.setNow(state.now)
          this.state.set(state)
        }
        this.bAsleep.set(false)
      }, SLEEP_FADE_MS)
    }
  }

  // at most once per real second after a change, and every 10 real seconds otherwise, to keep `now`;
  // half a step of slack, or a timer firing a few milliseconds early would wait an 11th second
  private writeDue (): void {
    if (this.state() !== this.writtenState || Date.now() - this.writtenAt >= SAVE_KEEP_NOW_MS - SAVE_STEP_MS / 2) {
      this.write()
    }
  }

  // only while playing, so nothing is written over a Save before the player chooses; a refused write shows the banner, and the next one retries
  private write (): void {
    if (this.status() === 'playing') {
      const state = this.state()
      try {
        localStorage.setItem(SAVE_KEY, WRITE_SAVE({ state, now: this.now }))
        this.bSaveFailed.set(false)
      } catch (error) {
        if (!this.bSaveFailed()) {
          console.warn('the browser refused to save', error)
        }
        this.bSaveFailed.set(true)
      }
      this.writtenState = state
      this.writtenAt = Date.now()
    }
  }

  private setNow (v: number): void {
    this.now = v
    this.clock.set(Math.floor(v / CLOCK_STEP_MS) * CLOCK_STEP_MS)
  }
}
