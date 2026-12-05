import { IS_SET } from 'cme-utils'
import type { GameState } from './game-state'

/**
 * Applies every event due by `now`, in time order: each finished Batch puts its output into Stock, frees its Setup and adds Alchemy +1,
 * and each Order due becomes one Parcel at the front door.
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
  // shortcut: finished Batches and delivered Orders don't affect each other, so their order doesn't matter yet; sort by endsAt once an event depends on another (#37's unlock Notifications)
  const dueBatchList = _.state.setupList.flatMap(setup => IS_SET(setup.batch) && setup.batch.endsAt <= _.now ? [setup.batch] : [])
  const stock = { ..._.state.stock }
  for (const batch of dueBatchList) {
    stock[batch.outputId] = (stock[batch.outputId] ?? 0) + batch.quantity
  }

  // the Orders are in checkout order, so the Parcels pile up oldest first
  const dueOrderList = _.state.orderList.filter(order => order.arrivesAt <= _.now)

  return dueBatchList.length === 0 && dueOrderList.length === 0
    ? _.state
    : {
        ..._.state,
        setupList: _.state.setupList.map(setup => IS_SET(setup.batch) && dueBatchList.includes(setup.batch) ? { ...setup, batch: null } : setup),
        stock,
        knowledge: { ..._.state.knowledge, alchemy: _.state.knowledge.alchemy + dueBatchList.length },
        orderList: _.state.orderList.filter(order => !dueOrderList.includes(order)),
        parcelList: [..._.state.parcelList, ...dueOrderList.map(order => ({ contents: order.contents }))],
      }
}
