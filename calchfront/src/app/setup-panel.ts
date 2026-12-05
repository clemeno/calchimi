import { Component, computed, inject, input, linkedSignal, signal, untracked } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { IS_SET } from 'cme-utils'
import { START_BATCH, START_BATCH_BLOCKER } from './game/batch'
import { GET_LOCK_REASON } from './game/knowledge'
import { BATCH_MAX, PROCESS_BY_ID, RECIPE_LIST } from './game/process'
import { INSTALL_SETUP, INSTALL_SETUP_BLOCKER } from './game/setup'
import { GET_STOCK_NAME } from './game/stock'
import { Game } from './game.service'
import { FORMAT_GAME_DURATION } from './game-time'

// the Setup panel: while not installed, Install from Stock; while busy, its Batch and the time left (game time, through the clock); while free, what its Process can make, how many, and Start
@Component({
  selector: 'app-setup-panel',
  imports: [MatButtonModule, MatIconModule, MatListModule],
  template: `
    @if (!bInstalled()) {
      <p class="about">Not installed yet. {{ process()?.name }} runs here, {{ duration() }} a Batch.</p>
      <div class="actions">
        @if (installBlocker() !== '') {
          <span class="reason">{{ installBlocker() }}</span>
        }
        <button mat-flat-button type="button" [disabled]="installBlocker() !== ''" (click)="install()">Install</button>
      </div>
    } @else if (batch(); as batch) {
      <mat-list>
        <mat-list-item>
          <mat-icon matListItemIcon>hourglass_top</mat-icon>
          <span matListItemTitle>{{ batch.quantity }} {{ itemName(batch.outputId) }}</span>
          <span matListItemLine>{{ process()?.name }}, ready in {{ leftText() }}</span>
        </mat-list-item>
      </mat-list>
    } @else {
      <p class="about">{{ process()?.name }} takes {{ duration() }}, whatever the quantity, up to {{ batchMax }}.</p>
      <mat-action-list aria-label="What to make">
        @for (option of optionList(); track option.inputId) {
          <button mat-list-item type="button" [activated]="option === selected()" [attr.aria-pressed]="option === selected()" (click)="chosenId.set(option.inputId)">
            <mat-icon matListItemIcon>{{ option === selected() ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>
            <span matListItemTitle>{{ itemName(option.outputId) }}</span>
            <span matListItemLine>from {{ ratio() > 1 ? ratio() + ' ' : '' }}{{ itemName(option.inputId) }}{{ ratio() > 1 ? ' each' : '' }}, {{ option.haveCount }} in Stock</span>
          </button>
        }
      </mat-action-list>
      <div class="quantity">
        <span>Quantity</span>
        <button mat-icon-button type="button" aria-label="Fewer" [disabled]="quantity() <= 1" (click)="quantity.set(quantity() - 1)"><mat-icon>remove</mat-icon></button>
        <output aria-live="polite">{{ quantity() }}</output>
        <button mat-icon-button type="button" aria-label="More" [disabled]="quantity() >= batchMax" (click)="quantity.set(quantity() + 1)"><mat-icon>add</mat-icon></button>
      </div>
      <div class="actions">
        @if (blocker() !== '') {
          <span class="reason">{{ blocker() }}</span>
        }
        <button mat-flat-button type="button" [disabled]="blocker() !== ''" (click)="start()">Start</button>
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    .about { margin: 8px 16px 0; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    .quantity { display: flex; align-items: center; gap: 4px; padding: 0 16px; font: var(--mat-sys-body-large); }
    .quantity span { flex: 1; }
    output { min-width: 2ch; text-align: center; font: var(--mat-sys-title-medium); }
    .actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 8px 16px 16px; }
    .reason { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class SetupPanel {
  readonly setupId = input.required<string>()
  private readonly game = inject(Game)
  protected readonly batchMax = BATCH_MAX
  protected readonly itemName = GET_STOCK_NAME
  private readonly setup = computed(() => this.game.state().setupList.find(setup => setup.id === this.setupId()))
  protected readonly bInstalled = computed(() => IS_SET(this.setup()))
  protected readonly installBlocker = computed(() => INSTALL_SETUP_BLOCKER({ state: this.game.state(), setupId: this.setupId() }))
  protected readonly batch = computed(() => this.setup()?.batch ?? null)
  // a Setup runs one kind of Process
  protected readonly process = computed(() => Object.values(PROCESS_BY_ID).find(process => process?.setupId === this.setupId()))
  protected readonly duration = computed(() => FORMAT_GAME_DURATION(this.process()?.durationMs ?? 0))
  protected readonly ratio = computed(() => this.process()?.inputPerOutput ?? 1)
  // countdowns follow the clock, which changes once per real second
  protected readonly leftText = computed(() => FORMAT_GAME_DURATION(Math.max(0, (this.batch()?.endsAt ?? 0) - this.game.clock())))
  // what the Process makes from the plants whose Seed is unlocked, with the input in Stock
  protected readonly optionList = computed(() => {
    const state = this.game.state()
    return RECIPE_LIST
      .filter(recipe => recipe.processId === this.process()?.id && GET_LOCK_REASON({ state, kind: 'seed', id: recipe.plantId }) === '')
      .map(recipe => ({ inputId: recipe.inputId, outputId: recipe.outputId, haveCount: state.stock[recipe.inputId] ?? 0 }))
  })

  protected readonly chosenId = signal('')
  // the chosen input, else the first there is enough of, else the first
  protected readonly selected = computed(() => {
    const list = this.optionList()
    return list.find(option => option.inputId === this.chosenId()) ?? list.find(option => option.haveCount >= this.ratio()) ?? list[0] ?? null
  })

  // as many as the Stock allows, from 1 to 6, each time the input changes; a Stock change alone keeps the player's choice
  protected readonly quantity = linkedSignal({
    source: () => this.selected()?.inputId,
    computation: () => untracked(() => Math.min(BATCH_MAX, Math.max(1, Math.floor((this.selected()?.haveCount ?? 0) / this.ratio())))),
  })

  protected readonly blocker = computed(() => {
    const processId = this.process()?.id ?? ''
    const lockReason = GET_LOCK_REASON({ state: this.game.state(), kind: 'process', id: processId })
    const inputId = this.selected()?.inputId
    const batchReason = IS_SET(inputId)
      ? START_BATCH_BLOCKER({ state: this.game.state(), now: this.game.clock(), setupId: this.setupId(), processId, inputId, quantity: this.quantity() })
      : 'Nothing to make yet'
    return lockReason !== '' ? lockReason : batchReason
  })

  protected install (): void {
    this.game.state.update(state => INSTALL_SETUP({ state, setupId: this.setupId() }))
  }

  protected start (): void {
    const processId = this.process()?.id ?? ''
    const inputId = this.selected()?.inputId ?? ''
    this.game.state.update(state => START_BATCH({ state, now: this.game.now, setupId: this.setupId(), processId, inputId, quantity: this.quantity() }))
  }
}
