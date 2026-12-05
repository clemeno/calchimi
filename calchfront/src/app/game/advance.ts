import { IS_SET } from 'cme-utils'
import { BOOK_DUE_REQUESTS } from './booking'
import type { GameState } from './game-state'

/**
 * Applies every event due by `now`, in time order: each finished Batch puts its output into Stock, frees its Setup and adds Alchemy +1,
 * each Order due becomes one Parcel at the front door, and each booking request due books an Appointment or is lost (BOOK_DUE_REQUESTS).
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
  // shortcut: finished Batches, delivered Orders and booking requests don't affect each other, so their order doesn't matter yet; sort by time once an event depends on another (#37's unlock Notifications)
  const state = BOOK_DUE_REQUESTS(_)
  const dueBatchList = state.setupList.flatMap(setup => IS_SET(setup.batch) && setup.batch.endsAt <= _.now ? [setup.batch] : [])
  const stock = { ...state.stock }
  for (const batch of dueBatchList) {
    stock[batch.outputId] = (stock[batch.outputId] ?? 0) + batch.quantity
  }

  // the Orders are in checkout order, so the Parcels pile up oldest first
  const dueOrderList = state.orderList.filter(order => order.arrivesAt <= _.now)

  return dueBatchList.length === 0 && dueOrderList.length === 0
    ? state
    : {
        ...state,
        setupList: state.setupList.map(setup => IS_SET(setup.batch) && dueBatchList.includes(setup.batch) ? { ...setup, batch: null } : setup),
        stock,
        knowledge: { ...state.knowledge, alchemy: state.knowledge.alchemy + dueBatchList.length },
        orderList: state.orderList.filter(order => !dueOrderList.includes(order)),
        parcelList: [...state.parcelList, ...dueOrderList.map(order => ({ contents: order.contents }))],
      }
}
