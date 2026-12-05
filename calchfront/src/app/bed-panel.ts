import { Component, computed, inject, input } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { IS_SET } from 'cme-utils'
import type { GrowthStage } from './game/bed'
import { GET_BED_GROWTH, HARVEST, HARVEST_BLOCKER } from './game/bed'
import { PLANT_BY_ID, RESOURCE_BY_ID } from './game/plant'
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

// the Bed panel: the plant, its stage and time until ready (game time, through the clock), and Harvest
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
  `,
  styles: `
    :host { display: block; }
    .actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 8px 16px 16px; }
    .reason { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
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

  protected harvest (): void {
    this.game.state.update(state => HARVEST({ state, now: this.game.now, bedId: this.bedId() }))
  }
}
