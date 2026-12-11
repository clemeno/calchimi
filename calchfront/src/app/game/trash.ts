import { IS_SET, SORT_OBJECTS, TO_NUMBER } from 'cme-utils'
import { BOOK_AGAIN, FIND_CONSULTATION_APPOINTMENT, MOVE_STRAIN } from './consultation'
import type { Appointment, GameState, Notification } from './game-state'

// the Trash (spec #19, Consultation rules: Agenda and Trash): removed Notifications (REMOVE_NOTIFICATION) and Agenda events, restorable until erased

const DAY_MS = 86_400_000
// how long an item stays in the Trash
export const TRASH_KEEP_MS = 30 * DAY_MS
// a cancelled Appointment's Strain event, like "Come back later"'s
const CANCEL_STRAIN_EVENT = 1

// the Agenda event of that Patient at that hour
function FIND_AGENDA_EVENT (_: { state: GameState, patientId: string, at: number }): Appointment | undefined {
  return _.state.appointmentList.find(appointment => appointment.patientId === _.patientId && appointment.at === _.at)
}

// whether the Patient waits in the Consultation room
function IS_WAITING (_: { state: GameState, patientId: string }): boolean {
  return _.state.consultationList.some(consultation => consultation.patientId === _.patientId)
}

// after a cancelled Appointment: a Psychology Patient gains Strain +1 and drifts (MOVE_STRAIN), then books again from the next day (BOOK_AGAIN);
// a Medicine Patient won't come
function STRAIN_AND_BOOK_AGAIN (_: { state: GameState, patientId: string, now: number }): GameState {
  const strained = MOVE_STRAIN({ ..._, event: CANCEL_STRAIN_EVENT })
  return strained.patientList.some(patient => patient.id === _.patientId && patient.strain > 0) ? BOOK_AGAIN({ ..._, state: strained }) : strained
}

/**
 * Why an Agenda event can't go to the Trash: the Appointment of a Patient already waiting can't.
 * @param _ - The same input as TRASH_AGENDA_EVENT
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.patientId - The event's Patient
 * @param _.at - The event's hour, in game milliseconds
 * @returns The reason shown to the player, or '' when it can
 * @example
 * ```typescript
 * TRASH_AGENDA_EVENT_BLOCKER({ state, now, patientId: 'patient-1', at }) // returns 'A Patient is waiting' while they wait
 * ```
 */
export function TRASH_AGENDA_EVENT_BLOCKER (_: { state: GameState, now: number, patientId: string, at: number }): string {
  const appointment = FIND_AGENDA_EVENT(_)
  return !IS_SET(appointment)
    ? 'No such Agenda event'
    : IS_WAITING(_) && appointment === FIND_CONSULTATION_APPOINTMENT(_) ? 'A Patient is waiting' : ''
}

/**
 * Moves an Agenda event to the Trash. A past one only leaves the list. An upcoming Appointment is cancelled: its hour frees up and its Patient
 * won't come; a Psychology Patient gains Strain +1, drifts, and books again from the next day with a re-picked Ailment. No Reputation moves.
 * @param _ - The state, the time and the event
 * @param _.state - The current state, never mutated
 * @param _.now - The game time, in game milliseconds: when it is trashed
 * @param _.patientId - The event's Patient
 * @param _.at - The event's hour, in game milliseconds
 * @returns A new state, or the same state when TRASH_AGENDA_EVENT_BLOCKER gives a reason
 * @example
 * ```typescript
 * TRASH_AGENDA_EVENT({ state, now, patientId: 'patient-1', at }).trashList.at(-1)?.kind // returns 'agenda-event'
 * ```
 */
export function TRASH_AGENDA_EVENT (_: { state: GameState, now: number, patientId: string, at: number }): GameState {
  const appointment = FIND_AGENDA_EVENT(_)
  // a cancelled Appointment's Patient books again while its hour is still taken, so never into it
  const followed = IS_SET(appointment) && !appointment.bArrived ? STRAIN_AND_BOOK_AGAIN(_) : _.state
  const trashed = IS_SET(appointment)
    ? {
        ...followed,
        appointmentList: followed.appointmentList.filter(each => each !== appointment),
        trashList: [...followed.trashList, { id: `${appointment.patientId}@${appointment.at}`, trashedAt: _.now, kind: 'agenda-event' as const, appointment }],
      }
    : _.state

  return TRASH_AGENDA_EVENT_BLOCKER(_) === '' ? trashed : _.state
}

/**
 * Why an item can't leave the Trash: a cancelled Appointment books again only while its hour is ahead and free, and its Patient
 * isn't waiting and hasn't come since.
 * @param _ - The same input as RESTORE
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.id - The item's id
 * @returns The reason shown to the player, or '' when it can
 * @example
 * ```typescript
 * RESTORE_BLOCKER({ state, now, id: 'patient-1@1798794000000' }) // returns 'Its hour has passed' once it has
 * ```
 */
export function RESTORE_BLOCKER (_: { state: GameState, now: number, id: string }): string {
  const item = _.state.trashList.find(each => each.id === _.id)
  // a cancelled Appointment: an Agenda event its Patient never came to
  const cancelled = item?.kind === 'agenda-event' && !item.appointment.bArrived ? item.appointment : null
  const patient = _.state.patientList.find(each => each.id === cancelled?.patientId)

  return !IS_SET(item)
    ? 'Not in the Trash'
    : !IS_SET(cancelled)
        ? ''
        : cancelled.at <= _.now
          ? 'Its hour has passed'
          : _.state.appointmentList.some(each => each.at === cancelled.at && each.patientId !== cancelled.patientId)
            ? 'Its hour is taken'
            : IS_WAITING({ ..._, patientId: cancelled.patientId })
              ? 'A Patient is waiting'
              // a Patient done since won't come back
              : patient?.pastConsultationList.some(past => past.at >= item.trashedAt) === true ? 'Came since it was cancelled' : ''
}

/**
 * Takes an item out of the Trash, as it was: a Notification back in the drawer, read, in its place; a past event back in the Agenda;
 * a cancelled Appointment booked again at its hour, in place of any Appointment its Patient booked since. Strain stays as it moved; no Reputation moves.
 * @param _ - The state, the time and the item
 * @param _.state - The current state, never mutated
 * @param _.now - The game time, in game milliseconds
 * @param _.id - The item's id
 * @returns A new state, or the same state when RESTORE_BLOCKER gives a reason
 * @example
 * ```typescript
 * RESTORE({ state, now, id: 'notification-1' }).notificationList // returns the list with notification-1 back
 * ```
 */
export function RESTORE (_: { state: GameState, now: number, id: string }): GameState {
  const item = _.state.trashList.find(each => each.id === _.id)
  const trashList = _.state.trashList.filter(each => each !== item)

  return RESTORE_BLOCKER(_) !== '' || !IS_SET(item)
    ? _.state
    : item.kind === 'notification'
      ? { ..._.state, trashList, notificationList: [..._.state.notificationList, item.notification].sort(SORT_OBJECTS({ on: (v: Notification) => TO_NUMBER(v.id.replace('notification-', '')), bPureNumeric: true })) }
      : {
          ..._.state,
          trashList,
          // a cancelled Appointment drops its Patient's upcoming one: at most one each
          appointmentList: [..._.state.appointmentList.filter(each => item.appointment.bArrived || each.bArrived || each.patientId !== item.appointment.patientId), item.appointment],
        }
}

/**
 * Erases for good the Trash items trashed 30 game days ago or more. `ADVANCE` runs it.
 * @param _ - The state and the time
 * @param _.state - The current state, never mutated
 * @param _.now - The game time to advance to, in game milliseconds
 * @returns A new state, or the same object when nothing is due
 * @example
 * ```typescript
 * ERASE_DUE_TRASH({ state: NEW_GAME(), now }) === state // returns true: the Trash is empty
 * ```
 */
export function ERASE_DUE_TRASH (_: { state: GameState, now: number }): GameState {
  const trashList = _.state.trashList.filter(item => item.trashedAt + TRASH_KEEP_MS > _.now)
  return trashList.length === _.state.trashList.length ? _.state : { ..._.state, trashList }
}
