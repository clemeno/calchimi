import { Component, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { MatListModule } from '@angular/material/list'
import { GET_OBJECT_ENTRY_LIST } from 'cme-utils'
import { UNPACK_PARCEL, UNPACK_PARCEL_BLOCKER } from './game/shop'
import { GET_STOCK_NAME } from './game/stock'
import { Game } from './game.service'

// the Parcel panel: the oldest Parcel's contents, how many more wait, and Unpack, which closes the panel once the door is clear
@Component({
  selector: 'app-parcel-panel',
  imports: [MatButtonModule, MatIconModule, MatListModule],
  template: `
    <mat-list>
      @for (line of lineList(); track line.id) {
        <mat-list-item>
          <mat-icon matListItemIcon>package_2</mat-icon>
          <span matListItemTitle>{{ line.name }} ×{{ line.count }}</span>
        </mat-list-item>
      }
    </mat-list>
    @if (moreCount() > 0) {
      <p class="more">{{ moreCount() }} more {{ moreCount() === 1 ? 'Parcel waits' : 'Parcels wait' }} after this one.</p>
    }
    <div class="actions">
      @if (blocker() !== '') {
        <span class="reason">{{ blocker() }}</span>
      }
      <button mat-flat-button type="button" [disabled]="blocker() !== ''" (click)="unpack()">Unpack</button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .more { margin: 0 16px; font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
    .actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 8px 16px 16px; }
    .reason { font: var(--mat-sys-body-medium); color: var(--mat-sys-on-surface-variant); }
  `,
})
export class ParcelPanel {
  private readonly game = inject(Game)
  protected readonly lineList = computed(() => GET_OBJECT_ENTRY_LIST(this.game.state().parcelList[0]?.contents ?? {}).map(([id, count]) => ({ id, name: GET_STOCK_NAME(id), count })))
  protected readonly moreCount = computed(() => Math.max(0, this.game.state().parcelList.length - 1))
  protected readonly blocker = computed(() => UNPACK_PARCEL_BLOCKER({ state: this.game.state() }))

  protected unpack (): void {
    this.game.state.update(state => UNPACK_PARCEL({ state }))
    if (this.game.state().parcelList.length === 0) {
      this.game.panelTarget.set(null)
    }
  }
}
