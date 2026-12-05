import { GET_OBJECT_ENTRY_LIST, IS_SET } from 'cme-utils'
import type { GameState } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import { PLANT_BY_ID } from './plant'
import { GET_STOCK_NAME } from './stock'

// the Shop and delivery (spec #19, Core loop rules): a Seed's id is its plant's, a Setup's is its spot's

const HOUR_MS = 3_600_000
const SEED_PRICE = 10

// what the Shop sells, in Coins; the Drying rack and the Teapot come installed, so they aren't sold
export const PRICE_BY_ID: Readonly<Partial<Record<string, number>>> = {
  ...Object.fromEntries(Object.keys(PLANT_BY_ID).map(plantId => [plantId, SEED_PRICE])),
  'mortar-and-pestle': 25,
  'maceration-jar': 50,
  still: 80,
}

// game milliseconds from checkout to the Parcel at the door
export const DELIVERY_MS = 2 * HOUR_MS

/**
 * Why one more of a Seed or a Setup can't go in the cart: it isn't sold, it's locked, or it's a Setup, which comes one of each kind,
 * already installed, in Stock, on order, at the door or in the cart.
 * @param _ - The state, the cart and the Seed or Setup
 * @param _.state - The current state
 * @param _.cart - Counts by Seed or Setup id
 * @param _.id - A Seed's id (its plant's) or a Setup's
 * @returns The reason the Shop grays it out with, or '' when it can be bought
 * @example
 * ```typescript
 * GET_BUY_REASON({ state: NEW_GAME(), cart: {}, id: 'calendula' }) // returns 'Needs Pharmacy Knowledge 3'
 * ```
 */
export function GET_BUY_REASON (_: { state: GameState, cart: Record<string, number>, id: string }): string {
  const bSeed = IS_SET(PLANT_BY_ID[_.id])
  const lockReason = GET_LOCK_REASON({ state: _.state, kind: bSeed ? 'seed' : 'setup', id: _.id })
  // Seeds come in any number
  function bSetupIn (contents: Record<string, number>): boolean {
    return !bSeed && (contents[_.id] ?? 0) > 0
  }
  let reason = ''
  if (!IS_SET(PRICE_BY_ID[_.id])) {
    reason = 'Not sold'
  } else if (lockReason !== '') {
    reason = lockReason
  } else if (_.state.setupList.some(setup => setup.id === _.id)) {
    reason = 'Installed'
  } else if (bSetupIn(_.state.stock)) {
    reason = 'In Stock'
  } else if (_.state.orderList.some(order => bSetupIn(order.contents))) {
    reason = 'On order'
  } else if (_.state.parcelList.some(parcel => bSetupIn(parcel.contents))) {
    reason = 'At the front door'
  } else if (bSetupIn(_.cart)) {
    reason = 'In the cart'
  }

  return reason
}

/**
 * What a cart costs, in Coins.
 * @param v - Counts by Seed or Setup id
 * @returns The sum of each line's count times its price
 * @example
 * ```typescript
 * GET_CART_TOTAL({ chamomile: 2, still: 1 }) // returns 100
 * ```
 */
export function GET_CART_TOTAL (v: Record<string, number>): number {
  let total = 0
  for (const [id, count] of GET_OBJECT_ENTRY_LIST(v)) {
    total += count * (PRICE_BY_ID[id] ?? 0)
  }

  return total
}

/**
 * Why the cart can't be paid for: it's empty, a line can't be bought, or the Coins are short.
 * @param _ - The same input as CHECKOUT
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.cart - Counts by Seed or Setup id
 * @returns The reason shown to the player, or '' when CHECKOUT can go ahead
 * @example
 * ```typescript
 * CHECKOUT_BLOCKER({ state: NEW_GAME(), now, cart: { still: 1 } }) // returns 'Still: Needs Alchemy Knowledge 24'
 * ```
 */
export function CHECKOUT_BLOCKER (_: { state: GameState, now: number, cart: Record<string, number> }): string {
  const total = GET_CART_TOTAL(_.cart)
  const lineList = GET_OBJECT_ENTRY_LIST(_.cart)
  let reason = lineList.length === 0 ? 'The cart is empty' : ''
  for (const [id, count] of lineList) {
    const buyReason = GET_BUY_REASON({ state: _.state, cart: {}, id })
    const lineReason = !Number.isInteger(count) || count < 1
      ? 'Buy 1 or more'
      : buyReason !== '' ? buyReason : count > 1 && !IS_SET(PLANT_BY_ID[id]) ? 'One of each Setup' : ''
    if (reason === '' && lineReason !== '') {
      reason = `${GET_STOCK_NAME(id)}: ${lineReason}`
    }
  }

  return reason === '' && total > _.state.coins ? `Needs ${total} Coins, ${_.state.coins} in hand` : reason
}

/**
 * Pays for the cart in full and sends it as one Order, arriving DELIVERY_MS later. There is no cancelling and no returns.
 * @param _ - The state, the time and the cart
 * @param _.state - The current state, never mutated
 * @param _.now - The game time of the checkout, in game milliseconds
 * @param _.cart - Counts by Seed or Setup id
 * @returns A new state, or the same state when CHECKOUT_BLOCKER gives a reason
 * @example
 * ```typescript
 * CHECKOUT({ state: NEW_GAME(), now, cart: { chamomile: 2 } }).coins // returns 10
 * ```
 */
export function CHECKOUT (_: { state: GameState, now: number, cart: Record<string, number> }): GameState {
  return CHECKOUT_BLOCKER(_) === ''
    ? {
        ..._.state,
        coins: _.state.coins - GET_CART_TOTAL(_.cart),
        orderList: [..._.state.orderList, { contents: { ..._.cart }, arrivesAt: _.now + DELIVERY_MS }],
      }
    : _.state
}

/**
 * Why there's nothing to unpack.
 * @param _ - The same input as UNPACK_PARCEL
 * @param _.state - The current state
 * @returns The reason shown to the player, or '' when UNPACK_PARCEL can go ahead
 * @example
 * ```typescript
 * UNPACK_PARCEL_BLOCKER({ state: NEW_GAME() }) // returns 'No Parcel at the door'
 * ```
 */
export function UNPACK_PARCEL_BLOCKER (_: { state: GameState }): string {
  return _.state.parcelList.length === 0 ? 'No Parcel at the door' : ''
}

/**
 * Unpacks the oldest Parcel at the front door: its contents go into Stock.
 * @param _ - The state
 * @param _.state - The current state, never mutated
 * @returns A new state, or the same state when UNPACK_PARCEL_BLOCKER gives a reason
 * @example
 * ```typescript
 * UNPACK_PARCEL({ state }).stock.chamomile // returns 2 after a Parcel of 2 Chamomile seeds
 * ```
 */
export function UNPACK_PARCEL (_: { state: GameState }): GameState {
  const [parcel, ...restList] = _.state.parcelList
  const stock = { ..._.state.stock }
  for (const [id, count] of GET_OBJECT_ENTRY_LIST(parcel?.contents ?? {})) {
    stock[id] = (stock[id] ?? 0) + count
  }

  return IS_SET(parcel) ? { ..._.state, stock, parcelList: restList } : _.state
}
