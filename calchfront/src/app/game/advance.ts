import { IS_SET, SORT_OBJECTS } from 'cme-utils'
import { BOOK_DUE_REQUESTS } from './booking'
import type { Appointment, GameState } from './game-state'

/**
 * Applies every event due by `now`, in time order: each finished Batch puts its output into Stock, frees its Setup and adds Alchemy +1,
 * each Order due becomes one Parcel at the front door, each booking request due books an Appointment or is lost (BOOK_DUE_REQUESTS),
 * and each Appointment whose hour has begun makes its Patient a waiting Patient.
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
  // shortcut: finished Batches, delivered Orders and booking requests don't affect each other, and arrivals come after booking, which books
  // an hour at least 2 h ahead; so one pass per kind keeps time order for now; sort all events by time once more depend on each other (#37's unlock Notifications)
  const state = BOOK_DUE_REQUESTS(_)
  const dueBatchList = state.setupList.flatMap(setup => IS_SET(setup.batch) && setup.batch.endsAt <= _.now ? [setup.batch] : [])
  const stock = { ...state.stock }
  for (const batch of dueBatchList) {
    stock[batch.outputId] = (stock[batch.outputId] ?? 0) + batch.quantity
  }

  // the Orders are in checkout order, so the Parcels pile up oldest first
  const dueOrderList = state.orderList.filter(order => order.arrivesAt <= _.now)
  // the Appointments are in booking order, so arrivals go by hour
  const arrivingList = state.appointmentList.filter(appointment => !appointment.bArrived && appointment.at <= _.now).sort(SORT_OBJECTS({ on: (v: Appointment) => v.at, bPureNumeric: true }))

  return dueBatchList.length === 0 && dueOrderList.length === 0 && arrivingList.length === 0
    ? state
    : {
        ...state,
        setupList: state.setupList.map(setup => IS_SET(setup.batch) && dueBatchList.includes(setup.batch) ? { ...setup, batch: null } : setup),
        stock,
        knowledge: { ...state.knowledge, alchemy: state.knowledge.alchemy + dueBatchList.length },
        orderList: state.orderList.filter(order => !dueOrderList.includes(order)),
        parcelList: [...state.parcelList, ...dueOrderList.map(order => ({ contents: order.contents }))],
        appointmentList: state.appointmentList.map(appointment => arrivingList.includes(appointment) ? { ...appointment, bArrived: true } : appointment),
        waitingPatientIdList: [...state.waitingPatientIdList, ...arrivingList.map(appointment => appointment.patientId)],
      }
}
