import { Component, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { RESTORE, RESTORE_BLOCKER, TRASH_KEEP_MS } from './game/trash'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_DAY, FORMAT_GAME_TIME } from './game-time'
import { GET_NOTIFICATION_LINE } from './notification-drawer'

// the Smartphone's Trash: removed Notifications and Agenda events, newest first, each with when it was removed, when it will be erased, and Restore,
// grayed out with its reason; there is no manual delete (spec #19, Smartphone behavior)
@Component({
  selector: 'app-trash-app',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <h2>Trash</h2>
    @for (line of lineList(); track line.id) {
      <div class="line">
        <mat-icon>{{ line.icon }}</mat-icon>
        <span class="text">
          <b>{{ line.title }}</b>
          <small>{{ line.detail }}</small>
          <small>Removed {{ line.removed }} · Erased {{ line.erased }}</small>
          @if (line.reason !== '') {
            <small class="reason">{{ line.reason }}</small>
          }
        </span>
        <button mat-button type="button" [disabled]="line.reason !== ''" (click)="restore(line.id)">Restore</button>
      </div>
    } @empty {
      <p class="empty">The Trash is empty.</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding-bottom: 12px; }
    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    .line { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 16px; }
    .text { flex: 1; min-width: 0; display: flex; flex-direction: column; font: var(--mat-sys-body-medium); }
    small { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .reason { font-style: italic; }
    .empty { margin: 0; padding: 6px 16px; font: var(--mat-sys-body-medium); }
  `,
})
export class TrashApp {
  private readonly game = inject(Game)
  protected readonly lineList = computed(() => {
    const state = this.game.state()
    const now = this.game.clock()
    return [...state.trashList].reverse().map(item => {
      const trashed = { id: item.id, removed: FORMAT_GAME_DATE(item.trashedAt), erased: FORMAT_GAME_DATE(item.trashedAt + TRASH_KEEP_MS), reason: RESTORE_BLOCKER({ state, now, id: item.id }) }
      const patient = item.kind === 'agenda-event' ? state.patientList.find(each => each.id === item.appointment.patientId) : undefined
      // an Agenda event: 'Appointment: Ada, 34', on 'Monday 2027-01-04 at 09:00', and whether it was cancelled
      return item.kind === 'notification'
        ? { ...GET_NOTIFICATION_LINE({ state, now, notification: item.notification }), ...trashed }
        : {
            ...trashed,
            icon: item.appointment.bArrived ? 'event' : 'event_busy',
            title: `${item.appointment.bEmergency ? 'Emergency' : 'Appointment'}: ${patient?.firstName ?? '?'}, ${patient?.age ?? '?'}`,
            detail: `${FORMAT_GAME_DAY(item.appointment.at)} at ${FORMAT_GAME_TIME(item.appointment.at)}${item.appointment.bArrived ? '' : ' · Cancelled'}`,
          }
    })
  })

  protected restore (v: string): void {
    this.game.state.set(RESTORE({ state: this.game.state(), now: this.game.now, id: v }))
  }
}
