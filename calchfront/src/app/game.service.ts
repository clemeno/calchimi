import { computed, Injectable, signal } from '@angular/core'
import { ADVANCE } from './game/advance'
import type { GameState } from './game/game-state'
import { NEW_GAME } from './game/game-state'
import { SLEEP, SLEEP_BLOCKER } from './game/sleep'

// a game day lasts one real hour (ADR 0003)
const GAME_SPEED = 24
// the longest real frame that counts: the render loop stops in a hidden tab, and its long first frame back must not catch up (ADR 0003)
const MAX_TICK_MS = 250
// one real second, in game milliseconds: the clock's step
const CLOCK_STEP_MS = 1000 * GAME_SPEED
// real milliseconds the screen takes to fade to black for Sleep, and as many to clear
export const SLEEP_FADE_MS = 600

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

// holds the game state for Angular and drives game time from the scene's render loop (ADR 0002)
@Injectable({ providedIn: 'root' })
export class Game {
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

  private setNow (v: number): void {
    this.now = v
    this.clock.set(Math.floor(v / CLOCK_STEP_MS) * CLOCK_STEP_MS)
  }
}
