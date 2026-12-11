import { afterNextRender, Component, computed, ElementRef, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { SORT_OBJECTS } from 'cme-utils'
import { FIND_CONSULTATION_APPOINTMENT } from './game/consultation'
import type { Appointment } from './game/game-state'
import { TRASH_AGENDA_EVENT, TRASH_AGENDA_EVENT_BLOCKER } from './game/trash'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_DAY, FORMAT_GAME_TIME } from './game-time'

interface AgendaDay {
  date: string
  name: string
  // 'Ada, 34', and ' · Emergency' for one
  entryList: Array<{ patientId: string, at: number, time: string, patientText: string, bDone: boolean, reason: string }>
}

// the Smartphone's Agenda: the Appointments and the Emergencies come day by day, an Appointment done once its Patient has come and left (spec #19, Smartphone behavior);
// never the Ailment, which is for the PC to find. Each event can go to the Trash, which cancels an upcoming Appointment, unless its Patient is waiting
@Component({
  selector: 'app-agenda-app',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <h2>Agenda</h2>
    @for (day of dayList(); track day.date) {
      <h3 [class.from-today]="day.date === fromTodayDate()">{{ day.name }}</h3>
      @for (entry of day.entryList; track $index) {
        <div class="row" [class.done]="entry.bDone">
          <span class="time">{{ entry.time }}</span>
          <span class="patient">{{ entry.patientText }}</span>
          @if (entry.bDone) {
            <span class="mark"><mat-icon>check</mat-icon>Done</span>
          }
          @if (entry.reason !== '') {
            <span class="reason">{{ entry.reason }}</span>
          }
          <button mat-icon-button type="button" aria-label="Move to the Trash" [title]="entry.reason || 'Move to the Trash'" [disabled]="entry.reason !== ''" (click)="trash(entry)"><mat-icon>delete</mat-icon></button>
        </div>
      }
    } @empty {
      <p class="row">No Appointments yet.{{ game.state().bOpenToPublic ? '' : ' Open to the public in Settings to take Appointments.' }}</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding-bottom: 12px; }
    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    h3 { font: var(--mat-sys-label-large); color: var(--mat-sys-on-surface-variant); margin: 12px 16px 4px; }
    .row { display: flex; align-items: center; gap: 12px; margin: 0; padding: 0 8px 0 16px; min-height: 36px; font: var(--mat-sys-body-medium); }
    .reason { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); text-align: end; }
    .time { font: var(--mat-sys-title-small); font-variant-numeric: tabular-nums; }
    .patient { flex: 1; white-space: nowrap; }
    .done { color: var(--mat-sys-on-surface-variant); }
    .mark { display: flex; align-items: center; gap: 2px; font: var(--mat-sys-label-medium); }
    .mark mat-icon { font-size: 18px; width: 18px; height: 18px; }
  `,
})
export class AgendaApp {
  protected readonly game = inject(Game)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  protected readonly dayList = computed(() => {
    const state = this.game.state()
    const { appointmentList, patientList, consultationList } = state
    const now = this.game.clock()
    const patientById = new Map(patientList.map(patient => [patient.id, patient]))
    // the Appointments under way: each waiting Patient's last one begun
    const underWayList = consultationList.map(consultation => FIND_CONSULTATION_APPOINTMENT({ state, patientId: consultation.patientId }))
    const dayList: AgendaDay[] = []
    for (const appointment of [...appointmentList].sort(SORT_OBJECTS({ on: (v: Appointment) => v.at, bPureNumeric: true }))) {
      const date = FORMAT_GAME_DATE(appointment.at)
      const patient = patientById.get(appointment.patientId)
      const entry = { at: appointment.at, time: FORMAT_GAME_TIME(appointment.at), patientText: `${patient?.firstName ?? '?'}, ${patient?.age ?? '?'}${appointment.bEmergency ? ' · Emergency' : ''}`, bDone: appointment.bArrived && !underWayList.includes(appointment), patientId: appointment.patientId, reason: TRASH_AGENDA_EVENT_BLOCKER({ state, now, patientId: appointment.patientId, at: appointment.at }) }
      const last = dayList.at(-1)
      if (last?.date === date) {
        last.entryList.push(entry)
      } else {
        dayList.push({ date, name: FORMAT_GAME_DAY(appointment.at), entryList: [entry] })
      }
    }

    return dayList
  })

  // the first day from today with Appointments: the Agenda opens on it, the past days above
  protected readonly fromTodayDate = computed(() => {
    const today = FORMAT_GAME_DATE(this.game.clock())
    return this.dayList().find(day => day.date >= today)?.date ?? null
  })

  // an upcoming Appointment is cancelled; Restore in the Trash books it again while its hour is ahead and free
  protected trash (_: { patientId: string, at: number }): void {
    this.game.state.set(TRASH_AGENDA_EVENT({ state: this.game.state(), now: this.game.now, patientId: _.patientId, at: _.at }))
  }

  constructor () {
    afterNextRender(() => { this.host.nativeElement.querySelector('.from-today')?.scrollIntoView({ block: 'start' }) })
  }
}
