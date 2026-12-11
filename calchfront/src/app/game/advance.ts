import { IS_SET, SORT_OBJECTS } from 'cme-utils'
import { BOOK_DUE_REQUESTS, BRING_DUE_EMERGENCIES } from './booking'
import { OPEN_CONSULTATION } from './consultation'
import type { Appointment, Batch, GameState, NotificationNews } from './game-state'
import { GET_KNOWLEDGE_NEWS_LIST } from './knowledge'
import { ADD_NOTIFICATIONS } from './notification'
import { SEEDED_RANDOM } from './seeded-random'
import { ERASE_DUE_TRASH } from './trash'

/**
 * Applies every event due by `now`, in time order: each finished Batch puts its output into Stock, frees its Setup and adds Alchemy +1,
 * each Order due becomes one Parcel at the front door, each booking request due books an Appointment or is lost (BOOK_DUE_REQUESTS),
 * each Emergency due comes or not (BRING_DUE_EMERGENCIES), and each Appointment whose hour has begun makes its Patient a waiting Patient,
 * their Consultation open with a random opening complaint (OPEN_CONSULTATION), and Trash items 30 game days old are erased (ERASE_DUE_TRASH);
 * each Appointment booked, Parcel delivered, Patient or Emergency arriving, and Alchemy step a Batch reaches (GET_KNOWLEDGE_NEWS_LIST)
 * adds an unread Notification, in time order, a booking at `now`.
 * @param _ - The state and the time
 * @param _.state - The current state, never mutated
 * @param _.now - The game time to advance to, in game milliseconds
 * @returns A new state, or the same object when nothing is due, so the `Game` service writes its signal only on a change
 * @example
 * ```typescript
 * ADVANCE({ state, now: state.now + 60_000 }) === state // returns true
 * ```
 */
export function ADVANCE (_: { state: GameState, now: number }): GameState {
  // shortcut: finished Batches, delivered Orders and booking requests don't affect each other (Alchemy Knowledge unlocks no Ailment),
  // and arrivals come after booking, which books an hour at least 2 h ahead; so one pass per kind keeps time order for now; sort all events by time once more depend on each other
  const booked = BOOK_DUE_REQUESTS(_)
  // the Appointments BOOK_DUE_REQUESTS just booked
  const bookedList = booked === _.state ? [] : booked.appointmentList.filter(appointment => !_.state.appointmentList.includes(appointment))
  // an Emergency coming adds its Appointment, already begun, which arrives below
  const state = ERASE_DUE_TRASH({ state: BRING_DUE_EMERGENCIES({ state: booked, now: _.now }), now: _.now })
  const dueBatchList = state.setupList.flatMap(setup => IS_SET(setup.batch) && setup.batch.endsAt <= _.now ? [setup.batch] : [])
    .sort(SORT_OBJECTS({ on: (v: Batch) => v.endsAt, bPureNumeric: true }))
  const stock = { ...state.stock }
  for (const batch of dueBatchList) {
    stock[batch.outputId] = (stock[batch.outputId] ?? 0) + batch.quantity
  }

  // the Orders are in checkout order, so the Parcels pile up oldest first
  const dueOrderList = state.orderList.filter(order => order.arrivesAt <= _.now)
  // the Appointments are in booking order, so arrivals go by hour
  const arrivingList = state.appointmentList.filter(appointment => !appointment.bArrived && appointment.at <= _.now).sort(SORT_OBJECTS({ on: (v: Appointment) => v.at, bPureNumeric: true }))
  const random = SEEDED_RANDOM({ seed: state.seed })
  const openedList = arrivingList.map(appointment => OPEN_CONSULTATION({
    patientId: appointment.patientId,
    ailmentId: state.patientList.find(patient => patient.id === appointment.patientId)?.ailmentId ?? '',
    getRandomValues: random.getRandomValues,
  }))

  const newsList: NotificationNews[] = [
    ...bookedList.map(appointment => ({ kind: 'appointment-booked' as const, at: _.now, patientId: appointment.patientId })),
    ...dueOrderList.map(order => ({ kind: 'parcel-delivered' as const, at: order.arrivesAt, patientId: null })),
    ...arrivingList.map(appointment => ({ kind: appointment.bEmergency ? 'emergency-arrived' as const : 'patient-arrived' as const, at: appointment.at, patientId: appointment.patientId })),
    // each Batch, in endsAt order, adds Alchemy +1
    ...Array.from(dueBatchList.entries()).flatMap(([index, batch]) => GET_KNOWLEDGE_NEWS_LIST({ speciality: 'alchemy', from: state.knowledge.alchemy + index, to: state.knowledge.alchemy + index + 1, at: batch.endsAt })),
  ]
    .sort(SORT_OBJECTS({ on: (v: NotificationNews) => v.at, bPureNumeric: true }))

  // every event notifies, but a finished Batch only through a step it reaches
  return dueBatchList.length === 0 && newsList.length === 0
    ? state
    : ADD_NOTIFICATIONS({
      newsList,
      state: {
        ...state,
        seed: random.getSeed(),
        setupList: state.setupList.map(setup => IS_SET(setup.batch) && dueBatchList.includes(setup.batch) ? { ...setup, batch: null } : setup),
        stock,
        knowledge: { ...state.knowledge, alchemy: state.knowledge.alchemy + dueBatchList.length },
        orderList: state.orderList.filter(order => !dueOrderList.includes(order)),
        parcelList: [...state.parcelList, ...dueOrderList.map(order => ({ contents: order.contents }))],
        appointmentList: state.appointmentList.map(appointment => arrivingList.includes(appointment) ? { ...appointment, bArrived: true } : appointment),
        consultationList: [...state.consultationList, ...openedList],
      },
    })
}
