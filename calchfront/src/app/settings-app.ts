import { afterRenderEffect, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatSlideToggleModule } from '@angular/material/slide-toggle'
import { IS_SET, READ_FILE_CONTENT } from 'cme-utils'
import { BACKGROUND_LIST, SET_BACKGROUND } from './game/background'
import { SET_OPEN_TO_PUBLIC, SET_OPENING_HOURS, WEEKDAY_LIST } from './game/booking'
import type { GameState, Weekday } from './game/game-state'
import { NEW_GAME } from './game/game-state'
import { READ_SAVE } from './game/save'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_TIME, FORMAT_HOUR, FORMAT_OPENING_HOURS } from './game-time'

const WEEKDAY_NAME: Record<Weekday, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }
const HOUR_LIST = Array.from(Array(24).keys())

// the game that replaces this one once the player confirms: an imported Save, or a new game for Restart
interface Replacement {
  state: GameState
  bRestart: boolean
}

// the Smartphone's Settings: Open to the public, the Opening hours of each weekday as a grid of whole hours, the background,
// and the Save's Export, Import and Restart (spec #19, Smartphone behavior and Save)
@Component({
  selector: 'app-settings-app',
  imports: [MatButtonModule, MatSlideToggleModule],
  template: `
    <h2>Settings</h2>
    <mat-slide-toggle class="row mat-slide-toggle-full-width" labelPosition="before" [checked]="game.state().bOpenToPublic" (change)="setOpen($event.checked)">Open to the public</mat-slide-toggle>
    <h3>Opening hours</h3>
    @for (weekday of weekdayList(); track weekday.id) {
      <button type="button" class="row weekday" [attr.aria-expanded]="weekday.id === shownWeekday()" (click)="shownWeekday.set(weekday.id)">
        <span>{{ weekday.name }}</span><small>{{ weekday.text }}</small>
      </button>
      @if (weekday.id === shownWeekday()) {
        <div class="hours" role="group" [attr.aria-label]="weekday.name + ', tap an hour to open or close it'">
          @for (hour of hourList; track hour) {
            <button type="button" class="hour" [attr.aria-pressed]="weekday.hourList.includes(hour)" [attr.aria-label]="formatHour(hour) + ':00 to ' + formatHour(hour + 1) + ':00'"
              (click)="toggleHour({ weekday: weekday.id, hour })">{{ formatHour(hour) }}</button>
          }
        </div>
      }
    }
    <h3>Background</h3>
    <div class="swatches">
      @for (background of backgroundList; track background.id) {
        <button type="button" class="swatch" [style.background]="background.gradient" [attr.aria-label]="background.name" [title]="background.name"
          [attr.aria-pressed]="background.id === game.state().backgroundId" (click)="setBackground(background.id)"></button>
      }
    </div>
    <h3>Save</h3>
    <div class="actions">
      <button mat-stroked-button type="button" (click)="game.export()">Export</button>
      <button mat-stroked-button type="button" (click)="fileInput.click()">Import</button>
      <input #fileInput type="file" accept=".json,application/json" hidden (change)="importFile(fileInput)" />
      <button mat-stroked-button type="button" (click)="askRestart()">Restart</button>
    </div>
    @if (importReason() !== '') {
      <p class="note" role="alert">This file is {{ importReason() }}: nothing changed.</p>
    }
    @if (replacement(); as replacing) {
      <p class="note">{{ replacing.bRestart ? 'Start a new game?' : 'Replace this game with the imported one, on ' + formatDate(replacing.state.now) + ' at ' + formatTime(replacing.state.now) + '?' }} This game is lost.</p>
      <div class="actions">
        <button #cancel mat-button type="button" (click)="replacement.set(null)">Cancel</button>
        @if (replacing.bRestart) {
          <button mat-button type="button" (click)="game.export()">Export first</button>
        }
        <button mat-flat-button type="button" (click)="replace(replacing.state)">{{ replacing.bRestart ? 'Restart' : 'Replace' }}</button>
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding-bottom: 12px; }
    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    h3 { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); margin: 12px 16px 4px; }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 16px; min-height: 44px; font: var(--mat-sys-body-medium); box-sizing: border-box; }
    .weekday, .hour, .swatch { border: 0; background: transparent; color: inherit; cursor: pointer; }
    .weekday:focus-visible, .hour:focus-visible, .swatch:focus-visible { outline: 2px solid var(--mat-sys-primary); outline-offset: -2px; }
    .weekday { width: 100%; text-align: start; }
    .weekday[aria-expanded='true'] { background: var(--mat-sys-surface-container-high); }
    small { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
    .hours { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; padding: 8px 16px 12px; background: var(--mat-sys-surface-container-high); }
    .hour { min-height: 40px; border-radius: 8px; box-shadow: inset 0 0 0 1px var(--mat-sys-outline-variant); font: var(--mat-sys-label-large); }
    .hour[aria-pressed='true'] { background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); box-shadow: none; }
    .swatches { display: flex; flex-wrap: wrap; gap: 10px; padding: 4px 16px; color: var(--mat-sys-primary); }
    .swatch { width: 44px; height: 44px; border-radius: 50%; }
    .swatch[aria-pressed='true'] { box-shadow: 0 0 0 3px var(--mat-sys-surface), 0 0 0 5px var(--mat-sys-primary); }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; padding: 4px 16px; }
    .note { margin: 8px 16px 0; font: var(--mat-sys-body-medium); }
  `,
})
export class SettingsApp {
  protected readonly game = inject(Game)
  protected readonly backgroundList = BACKGROUND_LIST
  protected readonly hourList = HOUR_LIST
  protected readonly formatHour = FORMAT_HOUR
  // the weekday whose hours show for editing
  protected readonly shownWeekday = signal<Weekday>('mon')
  protected readonly weekdayList = computed(() => {
    const { openingHours } = this.game.state()
    return WEEKDAY_LIST.map(id => ({ id, name: WEEKDAY_NAME[id], hourList: openingHours[id], text: FORMAT_OPENING_HOURS(openingHours[id]) }))
  })

  protected readonly formatDate = FORMAT_GAME_DATE
  protected readonly formatTime = FORMAT_GAME_TIME
  // why the picked file was refused, '' while none
  protected readonly importReason = signal('')
  protected readonly replacement = signal<Replacement | null>(null)
  private readonly cancelButton = viewChild('cancel', { read: ElementRef })

  constructor () {
    // the confirmation takes the focus, on its safe choice
    afterRenderEffect(() => {
      (this.cancelButton()?.nativeElement as HTMLElement | undefined)?.focus()
    })
  }

  // Import checks the file first: a Save it can't read says why and changes nothing; one it can waits for the confirmation
  protected async importFile (input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0]
    // the same file can be picked again
    input.value = ''
    if (IS_SET(file)) {
      // a file the browser can't read reads as damaged
      const { result } = await READ_FILE_CONTENT(file)
      const state = READ_SAVE(IS_SET(result) ? result : '')
      this.importReason.set(typeof state === 'string' ? state : '')
      this.replacement.set(typeof state === 'string' ? null : { state, bRestart: false })
    }
  }

  protected askRestart (): void {
    this.importReason.set('')
    this.replacement.set({ state: NEW_GAME(), bRestart: true })
  }

  protected replace (state: GameState): void {
    this.game.play(state)
    this.replacement.set(null)
  }

  protected setOpen (bOpen: boolean): void {
    this.game.state.update(state => SET_OPEN_TO_PUBLIC({ state, now: this.game.now, bOpen }))
  }

  protected toggleHour (_: { weekday: Weekday, hour: number }): void {
    this.game.state.update(state => {
      const hourList = state.openingHours[_.weekday]
      return SET_OPENING_HOURS({ state, weekday: _.weekday, hourList: hourList.includes(_.hour) ? hourList.filter(hour => hour !== _.hour) : [...hourList, _.hour] })
    })
  }

  protected setBackground (backgroundId: string): void {
    this.game.state.update(state => SET_BACKGROUND({ state, backgroundId }))
  }
}
