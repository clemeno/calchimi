import { Component, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatIconModule } from '@angular/material/icon'
import { IS_SET } from 'cme-utils'
import { AILMENT_BY_ID } from './game/ailment'
import type { GameState, KnowledgeNews, Notification, PatientNews } from './game/game-state'
import type { Unlock } from './game/knowledge'
import { GET_KNOWLEDGE_STANDING, SPECIALITY_NAME, UNLOCK_LIST } from './game/knowledge'
import { READ_NOTIFICATION, REMOVE_NOTIFICATION } from './game/notification'
import { PROCESS_BY_ID, SETUP_BY_ID } from './game/process'
import { GET_STOCK_NAME } from './game/stock'
import { TECHNIQUE_BY_ID } from './game/treatment'
import type { PhoneScreen, ShopTab } from './game.service'
import { Game } from './game.service'
import { FORMAT_GAME_DATE, FORMAT_GAME_DAY, FORMAT_GAME_TIME } from './game-time'

// a Notification as the drawer and the locked screen show it
export interface NotificationLine {
  id: string
  // where selecting it goes, and the Shop's tab when it goes there
  screen: PhoneScreen
  shopTab: ShopTab | null
  icon: string
  title: string
  detail: string
  // its time today, its date before
  when: string
  bRead: boolean
}

// what a Notification shows, but its time
type Look = Pick<NotificationLine, 'screen' | 'shopTab' | 'icon' | 'title' | 'detail'>

// an Appointment's or a Parcel's kind: its icon, the app it opens, and its title and detail from the Patient's first name and the Appointment's time
const LOOK_BY_KIND: Record<PatientNews['kind'], Pick<Look, 'icon' | 'screen' | 'shopTab'> & { text: (_: { name: string, at: number }) => [string, string] }> = {
  'appointment-booked': { icon: 'event_available', screen: 'agenda', shopTab: null, text: _ => ['Appointment booked', `${_.name}, ${FORMAT_GAME_DAY(_.at)} at ${FORMAT_GAME_TIME(_.at)}`] },
  'patient-arrived': { icon: 'directions_walk', screen: 'agenda', shopTab: null, text: _ => [`${_.name} has arrived`, 'Waiting in the Consultation room'] },
  'emergency-arrived': { icon: 'emergency', screen: 'agenda', shopTab: null, text: _ => [`Emergency: ${_.name} has arrived`, 'Waiting in the Consultation room'] },
  'parcel-delivered': { icon: 'local_shipping', screen: 'shop', shopTab: 'orders', text: () => ['Parcel delivered', 'At the front door'] },
}

const MOVE_UNLOCK_NAME: Readonly<Partial<Record<string, string>>> = { ask: 'Ask Moves', examine: 'Examine Moves', talk: 'Talk Moves' }

// an unlock as a step's Notification lists it: a Process with the Setup that runs it, which the Shop now sells
function GET_UNLOCK_NAME (v: Unlock): string {
  const process = PROCESS_BY_ID[v.id]
  const name = v.kind === 'process' && IS_SET(process)
    ? `${process.name} and the ${SETUP_BY_ID[process.setupId]?.name ?? process.setupId}`
    : v.kind === 'seed' ? GET_STOCK_NAME(v.id) : AILMENT_BY_ID[v.id]?.name ?? TECHNIQUE_BY_ID[v.id]?.name ?? MOVE_UNLOCK_NAME[v.id]

  return name ?? v.id
}

// a Knowledge step's or a Rank title's look: Seeds and Setups open the Shop on their tab, the rest Career
function GET_KNOWLEDGE_LOOK (_: { notification: KnowledgeNews }): Look {
  const { notification } = _
  const stepList = UNLOCK_LIST.filter(unlock => unlock.speciality === notification.speciality && unlock.knowledge === notification.knowledge && unlock.kind !== 'rank')
  const shopTab = stepList.some(unlock => unlock.kind === 'seed') ? 'seeds' : stepList.some(unlock => unlock.kind === 'process') ? 'setups' : null
  const where = `${SPECIALITY_NAME[notification.speciality]} Knowledge ${notification.knowledge}`

  return notification.kind === 'rank-title'
    ? { icon: 'workspace_premium', screen: 'career', shopTab: null, title: `New Rank title: ${GET_KNOWLEDGE_STANDING(notification).rankTitle}`, detail: where }
    : { icon: 'lock_open', screen: IS_SET(shopTab) ? 'shop' : 'career', shopTab, title: where, detail: `Unlocked: ${stepList.map(GET_UNLOCK_NAME).join(', ')}` }
}

/**
 * A Notification as a line to show, in the drawer, on the locked screen or in the Trash.
 * @param _ - The state, the time and the Notification
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds: a Notification from today shows its time, an older one its date
 * @param _.notification - The Notification
 * @returns Its icon, title, detail and time
 * @example
 * ```typescript
 * GET_NOTIFICATION_LINE({ state, now, notification }).title // returns 'Parcel delivered'
 * ```
 */
export function GET_NOTIFICATION_LINE (_: { state: GameState, now: number, notification: Notification }): NotificationLine {
  const { notification } = _
  const look = 'patientId' in notification ? GET_PATIENT_OR_PARCEL_LOOK({ ..._, notification }) : GET_KNOWLEDGE_LOOK({ notification })
  const bToday = FORMAT_GAME_DATE(notification.at) === FORMAT_GAME_DATE(_.now)

  return { id: notification.id, ...look, when: bToday ? FORMAT_GAME_TIME(notification.at) : FORMAT_GAME_DATE(notification.at), bRead: notification.bRead }
}

// an Appointment's or a Parcel's look
function GET_PATIENT_OR_PARCEL_LOOK (_: { state: GameState, notification: Pick<Notification, 'at'> & PatientNews }): Look {
  const { state, notification } = _
  const { text, ...look } = LOOK_BY_KIND[notification.kind]
  const name = state.patientList.find(patient => patient.id === notification.patientId)?.firstName ?? 'A Patient'
  // the Patient's Appointment booked with it: their first after it, a cancelled one in the Trash included
  const atList = [...state.appointmentList, ...state.trashList.flatMap(item => item.kind === 'agenda-event' ? [item.appointment] : [])]
    .flatMap(appointment => appointment.patientId === notification.patientId && appointment.at >= notification.at ? [appointment.at] : [])
  const [title, detail] = text({ name, at: atList.length > 0 ? Math.min(...atList) : notification.at })

  return { ...look, title, detail }
}

/**
 * The Notifications as lines to show, newest first.
 * @param _ - The state and the time
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @returns Each Notification's line (GET_NOTIFICATION_LINE)
 * @example
 * ```typescript
 * GET_NOTIFICATION_LINE_LIST({ state, now })[0].title // returns 'Parcel delivered'
 * ```
 */
export function GET_NOTIFICATION_LINE_LIST (_: { state: GameState, now: number }): NotificationLine[] {
  return [..._.state.notificationList].reverse().map(notification => GET_NOTIFICATION_LINE({ ..._, notification }))
}

// the Smartphone's Notifications drawer, opened from the status bar: selecting one marks it read and opens its app; a read one stays, dimmed, until removed to the Trash (spec #19, Notifications)
@Component({
  selector: 'app-notification-drawer',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <h2>Notifications</h2>
    @for (line of lineList(); track line.id) {
      <div class="line" [class.read]="line.bRead">
        <button type="button" class="open" (click)="open(line)">
          <mat-icon>{{ line.icon }}</mat-icon>
          <span class="text"><b>{{ line.title }}</b><small>{{ line.detail }}</small></span>
          <span class="when">{{ line.when }}</span>
        </button>
        @if (line.bRead) {
          <button mat-icon-button type="button" aria-label="Move to the Trash" title="Move to the Trash" (click)="remove(line.id)"><mat-icon>delete</mat-icon></button>
        }
      </div>
    } @empty {
      <p class="empty">No Notifications.</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding-bottom: 12px; }
    h2 { font: var(--mat-sys-title-large); margin: 8px 16px; }
    .line { display: flex; align-items: center; gap: 4px; padding-right: 8px; }
    .read { opacity: 0.55; }
    .open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 16px; border: 0; border-radius: 12px; background: transparent; color: inherit; text-align: start; cursor: pointer; }
    .open:hover { background: var(--mat-sys-surface-container-high); }
    .open:focus-visible { outline: 2px solid var(--mat-sys-primary); outline-offset: -2px; }
    .text { flex: 1; min-width: 0; display: flex; flex-direction: column; font: var(--mat-sys-body-medium); }
    .read b { font-weight: 400; }
    small { color: var(--mat-sys-on-surface-variant); font: var(--mat-sys-body-small); }
    .when { font: var(--mat-sys-label-small); color: var(--mat-sys-on-surface-variant); }
    .empty { margin: 0; padding: 6px 16px; font: var(--mat-sys-body-medium); }
  `,
})
export class NotificationDrawer {
  private readonly game = inject(Game)
  protected readonly lineList = computed(() => GET_NOTIFICATION_LINE_LIST({ state: this.game.state(), now: this.game.clock() }))

  // read, and on to its app, the Shop on its tab
  protected open (v: NotificationLine): void {
    this.game.state.set(READ_NOTIFICATION({ state: this.game.state(), id: v.id }))
    if (IS_SET(v.shopTab)) {
      this.game.shopTab.set(v.shopTab)
    }
    this.game.phoneScreen.set(v.screen)
  }

  protected remove (v: string): void {
    this.game.state.set(REMOVE_NOTIFICATION({ state: this.game.state(), now: this.game.now, id: v }))
  }
}
