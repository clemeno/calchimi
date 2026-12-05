import { Injectable, signal } from '@angular/core'
import { ADVANCE } from './game/advance'
import type { GameState } from './game/game-state'
import { NEW_GAME } from './game/game-state'

// a game day lasts one real hour (ADR 0003)
const GAME_SPEED = 24
// the longest real frame that counts: the render loop stops in a hidden tab, and its long first frame back must not catch up (ADR 0003)
const MAX_TICK_MS = 250
// one real second, in game milliseconds: the clock's step
const CLOCK_STEP_MS = 1000 * GAME_SPEED

// what the side or bottom sheet shows: the clicked mesh's userData; UI state, never saved
export interface PanelTarget {
  kind: string
  id: string
}

// the kinds of object with a panel; a click or F opens only these
export const PANEL_KIND_LIST = ['bed', 'setup', 'parcel']

// where the Smartphone is: at the belt, or held on one of its screens (spec #19, Smartphone behavior)
export type PhoneScreen = 'holstered' | 'locked' | 'home' | 'stock' | 'shop' | 'settings'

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

  tick (dtMs: number): void {
    this.now += Math.min(dtMs, MAX_TICK_MS) * GAME_SPEED
    this.clock.set(Math.floor(this.now / CLOCK_STEP_MS) * CLOCK_STEP_MS)
    // ADVANCE returns the same object when nothing is due, and setting the same object writes nothing
    this.state.set(ADVANCE({ state: this.state(), now: this.now }))
  }
}
