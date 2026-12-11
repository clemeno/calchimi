import { afterNextRender, Component, computed, ElementRef, inject } from '@angular/core'
import { MatIconModule } from '@angular/material/icon'
import { SORT_OBJECTS } from 'cme-utils'
import type { Appointment } from './game/game-state'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_DAY, FORMAT_GAME_TIME } from './game-time'

interface AgendaDay {
  date: string
  name: string
  // 'Ada, 34', and ' · Emergency' for one
  entryList: Array<{ at: number, time: string, patientText: string, bDone: boolean }>
}

// the Smartphone's Agenda, read-only: the Appointments and the Emergencies come day by day, an Appointment done once its Patient has come and left (spec #19, Smartphone behavior);
// never the Ailment, which is for the PC to find
@Component({
  selector: 'app-agenda-app',
  imports: [MatIconModule],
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
    .row { display: flex; align-items: center; gap: 12px; margin: 0; padding: 6px 16px; min-height: 36px; font: var(--mat-sys-body-medium); }
    .time { font: var(--mat-sys-title-small); font-variant-numeric: tabular-nums; }
    .patient { flex: 1; }
    .done { color: var(--mat-sys-on-surface-variant); }
    .mark { display: flex; align-items: center; gap: 2px; font: var(--mat-sys-label-medium); }
    .mark mat-icon { font-size: 18px; width: 18px; height: 18px; }
  `,
})
export class AgendaApp {
  protected readonly game = inject(Game)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  protected readonly dayList = computed(() => {
    const { appointmentList, patientList, consultationList } = this.game.state()
    const patientById = new Map(patientList.map(patient => [patient.id, patient]))
    // the visits under way: each waiting Patient's last Appointment begun
    const underWayList = consultationList.map(consultation => appointmentList.filter(appointment => appointment.patientId === consultation.patientId && appointment.bArrived).at(-1))
    const dayList: AgendaDay[] = []
    for (const appointment of [...appointmentList].sort(SORT_OBJECTS({ on: (v: Appointment) => v.at, bPureNumeric: true }))) {
      const date = FORMAT_GAME_DATE(appointment.at)
      const patient = patientById.get(appointment.patientId)
      const entry = { at: appointment.at, time: FORMAT_GAME_TIME(appointment.at), patientText: `${patient?.firstName ?? '?'}, ${patient?.age ?? '?'}${appointment.bEmergency ? ' · Emergency' : ''}`, bDone: appointment.bArrived && !underWayList.includes(appointment) }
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

  constructor () {
    afterNextRender(() => { this.host.nativeElement.querySelector('.from-today')?.scrollIntoView({ block: 'start' }) })
  }
}
