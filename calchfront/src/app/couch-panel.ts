import { Component, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { IS_SET } from 'cme-utils'
import { GET_NEXT_EVENT_AT, GET_WAKE_AT, SLEEP_BLOCKER } from './game/sleep'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_DAY, FORMAT_GAME_DURATION, FORMAT_GAME_TIME } from './game-time'

const DAY_HOUR_COUNT = 24
// the hour the Couch offers to wake at first
const MORNING_HOUR = 8

// the Couch panel: the date and time, and Sleep until the next time a chosen full hour comes, within 24 h, or until the next event (spec #19, Time)
@Component({
  selector: 'app-couch-panel',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <p class="now"><span class="time">{{ time() }}</span><span>{{ day() }}</span></p>
    <div class="row">
      <span>Sleep until</span>
      <button mat-icon-button type="button" aria-label="One hour earlier" (click)="stepWakeHour(-1)"><mat-icon>remove</mat-icon></button>
      <output aria-live="polite">{{ wakeText() }}</output>
      <button mat-icon-button type="button" aria-label="One hour later" (click)="stepWakeHour(1)"><mat-icon>add</mat-icon></button>
    </div>
    <div class="actions">
      @if (wakeBlocker() !== '') {
        <span class="reason">{{ wakeBlocker() }}</span>
      }
      <button mat-flat-button type="button" [disabled]="wakeBlocker() !== '' || game.bAsleep()" (click)="game.sleep(wakeAt())">Sleep</button>
    </div>
    <div class="row">
      <span>Next event<small>{{ nextEventText() }}</small></span>
    </div>
    <div class="actions">
      @if (nextEventBlocker() !== '') {
        <span class="reason">{{ nextEventBlocker() }}</span>
      }
      <button mat-stroked-button type="button" [disabled]="nextEventBlocker() !== '' || game.bAsleep()" (click)="game.sleep(nextEventAt() ?? 0)">Sleep until then</button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .now { display: flex; flex-direction: column; margin: 8px 16px; font: var(--mat-sys-body-large); color: var(--mat-sys-on-surface-variant); }
    .time { font: var(--mat-sys-display-small); color: var(--mat-sys-on-surface); }
    .row { display: flex; align-items: center; gap: 4px; padding: 0 16px; min-height: 48px; font: var(--mat-sys-body-large); }
    .row span { flex: 1; display: flex; flex-direction: column; }
    small { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    output { min-width: 13ch; text-align: center; font: var(--mat-sys-title-medium); }
    .actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 0 16px 16px; }
    .reason { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class CouchPanel {
  protected readonly game = inject(Game)
  protected readonly time = computed(() => FORMAT_GAME_TIME(this.game.clock()))
  protected readonly day = computed(() => FORMAT_GAME_DAY(this.game.clock()))
  // an hour of the day, 0 to 23, not a count of hours: the choice holds while time passes and after a Sleep
  protected readonly wakeHour = signal(MORNING_HOUR)
  protected readonly wakeAt = computed(() => GET_WAKE_AT({ now: this.game.clock(), hour: this.wakeHour() }))
  protected readonly wakeText = computed(() => `${FORMAT_GAME_TIME(this.wakeAt())}${FORMAT_GAME_DATE(this.wakeAt()) === FORMAT_GAME_DATE(this.game.clock()) ? '' : ' tomorrow'}`)
  protected readonly wakeBlocker = computed(() => SLEEP_BLOCKER({ state: this.game.state(), now: this.game.clock(), until: this.wakeAt() }))
  protected readonly nextEventAt = computed(() => GET_NEXT_EVENT_AT({ state: this.game.state(), now: this.game.clock() }))
  // when nothing is on its way, what would count
  protected readonly nextEventText = computed(() => {
    const at = this.nextEventAt()
    return IS_SET(at) ? `${FORMAT_GAME_TIME(at)}, in ${FORMAT_GAME_DURATION(at - this.game.clock())}` : 'A Batch finishing, a plant ready, a Parcel or a Patient'
  })

  // with nothing on its way, a waiting Patient's reason, the only one the wake hour can get, still comes first
  protected readonly nextEventBlocker = computed(() => {
    const at = this.nextEventAt()
    const wakeBlocker = this.wakeBlocker()
    return IS_SET(at) ? SLEEP_BLOCKER({ state: this.game.state(), now: this.game.clock(), until: at }) : wakeBlocker !== '' ? wakeBlocker : 'Nothing on its way'
  })

  // the wake hour goes round the clock
  protected stepWakeHour (v: number): void {
    this.wakeHour.set((this.wakeHour() + v + DAY_HOUR_COUNT) % DAY_HOUR_COUNT)
  }
}
