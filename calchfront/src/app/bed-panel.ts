import { afterRenderEffect, Component, computed, ElementRef, inject, input, linkedSignal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { IS_SET } from 'cme-utils'
import type { GrowthStage } from './game/bed'
import { GET_BED_GROWTH, HARVEST, HARVEST_BLOCKER, PLANT } from './game/bed'
import { PLANT_BY_ID, RESOURCE_BY_ID } from './game/plant'
import { GET_STOCK_NAME } from './game/stock'
import { Game } from './game.service'

const STAGE_NAME: Record<GrowthStage, string> = { sprout: 'Sprouting', growing: 'Growing', ready: 'Ready to harvest' }

/**
 * A game duration as the panels show it, to the nearest minute and at least 1 min: countdowns read the clock, up to 24 game seconds behind.
 * @param v - Game milliseconds
 * @returns For example '1 h 20 min', '4 h' or '5 min', and '' for 0
 * @example
 * ```typescript
 * FORMAT_GAME_DURATION(80 * 60_000) // returns '1 h 20 min'
 * ```
 */
export function FORMAT_GAME_DURATION (v: number): string {
  const minuteCount = v > 0 ? Math.max(1, Math.round(v / 60_000)) : 0
  const hourCount = Math.floor(minuteCount / 60)

  return [hourCount > 0 ? `${hourCount} h` : '', minuteCount % 60 > 0 ? `${minuteCount % 60} min` : ''].filter(part => part !== '').join(' ')
}

// the Bed panel: the plant, its stage and time until ready (game time, through the clock), and Harvest;
// then the Seeds in Stock, to plant in an empty Bed, or to replace the plant after a confirmation
@Component({
  selector: 'app-bed-panel',
  imports: [MatButtonModule, MatIconModule, MatListModule],
  template: `
    <mat-list>
      @if (plant(); as plant) {
        <mat-list-item>
          <mat-icon matListItemIcon>local_florist</mat-icon>
          <span matListItemTitle>{{ plant.name }}</span>
          <span matListItemLine>Each harvest gives 1 {{ freshName() }}, then the plant regrows in {{ regrowth() }}.</span>
        </mat-list-item>
        <mat-list-item>
          <mat-icon matListItemIcon>{{ growth()?.stage === 'ready' ? 'check_circle' : 'schedule' }}</mat-icon>
          <span matListItemTitle>{{ stageName() }}</span>
          @if (readyIn() !== '') {
            <span matListItemLine>ready in {{ readyIn() }}</span>
          }
        </mat-list-item>
      } @else {
        <mat-list-item>
          <mat-icon matListItemIcon>grass</mat-icon>
          <span matListItemTitle>Empty</span>
        </mat-list-item>
      }
    </mat-list>
    <div class="actions">
      @if (blocker() !== '') {
        <span class="reason">{{ blocker() }}</span>
      }
      <button mat-flat-button type="button" [disabled]="blocker() !== ''" (click)="harvest()">Harvest</button>
    </div>
    @if (replaceId() !== '') {
      <p class="note">Replace the {{ plant()?.name }} with {{ itemName(replaceId()) }}? The {{ plant()?.name }} plant is lost.</p>
      <div class="actions">
        <button #cancel mat-button type="button" (click)="replaceId.set('')">Cancel</button>
        <button mat-flat-button type="button" (click)="plantSeed(replaceId())">Replace</button>
      </div>
    } @else {
      <h3>{{ plant() ? 'Replace with a Seed' : 'Plant a Seed' }}</h3>
      @if (seedList().length === 0) {
        <p class="note">No Seeds in Stock: buy them in the Shop.</p>
      }
      <mat-action-list [attr.aria-label]="plant() ? 'Replace with a Seed' : 'Plant a Seed'">
        @for (seed of seedList(); track seed.id) {
          <button mat-list-item type="button" (click)="chooseSeed(seed.id)">
            <mat-icon matListItemIcon>spa</mat-icon>
            <span matListItemTitle>{{ seed.name }}</span>
            <span matListItemLine>{{ seed.count }} in Stock</span>
          </button>
        }
      </mat-action-list>
    }
  `,
  styles: `
    :host { display: block; }
    .actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 8px 16px 16px; }
    .reason { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    h3 { margin: 8px 16px 0; font: var(--mat-sys-title-small); }
    .note { margin: 8px 16px; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class BedPanel {
  readonly bedId = input.required<string>()
  private readonly game = inject(Game)
  // countdowns follow the clock, which changes once per real second
  protected readonly growth = computed(() => GET_BED_GROWTH({ state: this.game.state(), now: this.game.clock(), bedId: this.bedId() }))
  protected readonly plant = computed(() => PLANT_BY_ID[this.growth()?.plantId ?? ''] ?? null)
  protected readonly freshName = computed(() => RESOURCE_BY_ID[this.plant()?.freshId ?? '']?.name.toLowerCase() ?? '')
  protected readonly regrowth = computed(() => FORMAT_GAME_DURATION(this.plant()?.regrowthMs ?? 0))
  protected readonly stageName = computed(() => { const growth = this.growth(); return IS_SET(growth) ? STAGE_NAME[growth.stage] : '' })
  protected readonly readyIn = computed(() => FORMAT_GAME_DURATION(this.growth()?.readyInMs ?? 0))
  protected readonly blocker = computed(() => HARVEST_BLOCKER({ state: this.game.state(), now: this.game.clock(), bedId: this.bedId() }))
  protected readonly itemName = GET_STOCK_NAME
  protected readonly seedList = computed(() => {
    const { stock } = this.game.state()
    return Object.keys(PLANT_BY_ID).filter(plantId => (stock[plantId] ?? 0) > 0).map(plantId => ({ id: plantId, name: GET_STOCK_NAME(plantId), count: stock[plantId] ?? 0 }))
  })

  // the Seed waiting for the player to confirm the replacement, '' while none; another Bed starts with none
  protected readonly replaceId = linkedSignal({ source: this.bedId, computation: () => '' })
  private readonly cancelButton = viewChild('cancel', { read: ElementRef })

  constructor () {
    // the confirmation takes the focus from the Seed button it replaced, on its safe choice
    afterRenderEffect(() => {
      (this.cancelButton()?.nativeElement as HTMLElement | undefined)?.focus()
    })
  }

  protected harvest (): void {
    this.game.state.update(state => HARVEST({ state, now: this.game.now, bedId: this.bedId() }))
  }

  // an empty Bed is planted at once; a plant is replaced only after the confirmation
  protected chooseSeed (seedId: string): void {
    if (IS_SET(this.plant())) {
      this.replaceId.set(seedId)
    } else {
      this.plantSeed(seedId)
    }
  }

  protected plantSeed (seedId: string): void {
    this.game.state.update(state => PLANT({ state, now: this.game.now, bedId: this.bedId(), seedId }))
    this.replaceId.set('')
  }
}
