import { Component, computed, DestroyRef, ElementRef, inject } from '@angular/core'
import { MAT_BOTTOM_SHEET_DATA } from '@angular/material/bottom-sheet'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { IS_SET } from 'cme-utils'
import { BedPanel } from './bed-panel'
import { CouchPanel } from './couch-panel'
import type { GameState } from './game/game-state'
import { PLANT_BY_ID } from './game/plant'
import { SETUP_BY_ID } from './game/process'
import type { PanelTarget } from './game.service'
import { Game } from './game.service'
import { ParcelPanel } from './parcel-panel'
import { PatientPanel } from './patient-panel'
import { SetupPanel } from './setup-panel'

// what the app hands the panel in a bottom sheet: the sheet's height, for the scene to frame the PC above it
export interface PanelSheetData {
  onHeight: (v: number) => void
}

const PLACE_BY_KIND: Partial<Record<string, string>> = { bed: 'Garden', setup: 'Laboratory', parcel: 'Front door', couch: 'Living room', patient: 'Consultation room' }
// the kinds with a single object, named by their kind
const NAME_BY_KIND: Partial<Record<string, string>> = { parcel: 'Parcel', couch: 'Couch', calendar: 'Calendar' }
// the panels titled by what happens there, not by the object: the Patient card names the Patient
const TITLE_BY_KIND: Partial<Record<string, string>> = { patient: 'Consultation' }

/**
 * The name of an object with a panel, as its panel and the prompt show it.
 * @param _ - The state and the object
 * @param _.state - The current state
 * @param _.target - The object's kind and id
 * @returns For example 'Peppermint bed', 'Empty bed', 'Drying rack', 'Parcel', 'Couch', or a Patient's first name
 * @example
 * ```typescript
 * GET_TARGET_NAME({ state: NEW_GAME(), target: { kind: 'bed', id: 'bed-1' } }) // returns 'Peppermint bed'
 * ```
 */
export function GET_TARGET_NAME (_: { state: GameState, target: PanelTarget }): string {
  const plant = PLANT_BY_ID[_.state.bedList.find(bed => bed.id === _.target.id)?.plant?.plantId ?? '']
  const bedName = IS_SET(plant) ? `${plant.name} bed` : 'Empty bed'

  const setupName = SETUP_BY_ID[_.target.id]?.name
  const firstName = _.state.patientList.find(patient => patient.id === _.target.id)?.firstName

  return _.target.kind === 'bed' ? bedName : NAME_BY_KIND[_.target.kind] ?? setupName ?? firstName ?? _.target.id
}

// the object panel, in the side sheet or the bottom sheet: a header with the close button, then the panel of the object's kind
@Component({
  selector: 'app-panel',
  imports: [MatButtonModule, MatIconModule, BedPanel, CouchPanel, ParcelPanel, PatientPanel, SetupPanel],
  template: `
    @if (game.panelTarget(); as target) {
      <header>
        <div class="title">
          <h2>{{ name() }}</h2>
          <span>{{ place() }}</span>
        </div>
        <button mat-icon-button type="button" aria-label="Close (Esc)" title="Close (Esc)" (click)="game.panelTarget.set(null)"><mat-icon>close</mat-icon></button>
      </header>
      @switch (target.kind) {
        @case ('bed') {
          <app-bed-panel [bedId]="target.id" />
        }
        @case ('setup') {
          <app-setup-panel [setupId]="target.id" />
        }
        @case ('parcel') {
          <app-parcel-panel />
        }
        @case ('couch') {
          <app-couch-panel />
        }
        @case ('patient') {
          <app-patient-panel [patientId]="target.id" />
        }
      }
    }
  `,
  styles: `
    // full height, so the Consultation's chat can take what is left
    :host { display: flex; flex-direction: column; height: 100%; }
    header { display: flex; align-items: center; gap: 8px; padding: 8px 8px 0 16px; }
    .title { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    h2 { margin: 0; font: var(--mat-sys-title-large); overflow-wrap: anywhere; }
    .title span { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class Panel {
  protected readonly game = inject(Game)
  protected readonly name = computed(() => { const target = this.game.panelTarget(); return IS_SET(target) ? TITLE_BY_KIND[target.kind] ?? GET_TARGET_NAME({ state: this.game.state(), target }) : '' })
  protected readonly place = computed(() => PLACE_BY_KIND[this.game.panelTarget()?.kind ?? ''] ?? '')

  constructor () {
    const data = inject<PanelSheetData | null>(MAT_BOTTOM_SHEET_DATA, { optional: true })
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    if (IS_SET(data)) {
      // the sheet's container, with its safe-area padding, holds this panel
      const observer = new ResizeObserver(() => { data.onHeight((host.closest('mat-bottom-sheet-container') ?? host).getBoundingClientRect().height) })
      observer.observe(host)
      inject(DestroyRef).onDestroy(() => {
        observer.disconnect()
        data.onHeight(0)
      })
    }
  }
}
