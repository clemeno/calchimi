import { ADVANCE } from './advance'
import { DEEP_FREEZE } from './deep-freeze'
import type { Parcel } from './game-state'
import { NEW_GAME } from './game-state'
import { CHECKOUT, CHECKOUT_BLOCKER, GET_BUY_REASON, UNPACK_PARCEL, UNPACK_PARCEL_BLOCKER } from './shop'

const HOUR_MS = 3_600_000

describe('CHECKOUT', () => {
  it('takes the Coins for every line and sends one Order, arriving 2 game hours later', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), coins: 60, knowledge: { ...NEW_GAME().knowledge, alchemy: 4 } })
    const { coins, orderList } = CHECKOUT({ state, now: state.now, cart: { peppermint: 2, 'mortar-and-pestle': 1 } })

    expect({ coins, orderList }).toEqual({ coins: 15, orderList: [{ contents: { peppermint: 2, 'mortar-and-pestle': 1 }, arrivesAt: state.now + 2 * HOUR_MS }] })
  })

  it('is blocked when the Coins are short, with the reason, and changes nothing', () => {
    const state = DEEP_FREEZE(NEW_GAME())
    const input = { state, now: state.now, cart: { peppermint: 1, chamomile: 3 } }

    expect([CHECKOUT_BLOCKER(input), CHECKOUT(input) === state]).toEqual(['Needs 40 Coins, 30 in hand', true])
  })

  it('blocks an empty cart, an item not sold, a count below 1 or not whole, and a second Setup of a kind, naming the line', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), coins: 500, knowledge: { ...NEW_GAME().knowledge, alchemy: 24 } })

    expect(([{}, { peppermint: 1, calendula: 1 }, { peppermint: 0 }, { peppermint: 1.5 }, { still: 2 }] as Array<Record<string, number>>).map(cart => CHECKOUT_BLOCKER({ state, now: state.now, cart }))).toEqual([
      'The cart is empty',
      'Calendula seed: Needs Pharmacy Knowledge 3',
      'Peppermint seed: Buy 1 or more',
      'Peppermint seed: Buy 1 or more',
      'Still: One of each Setup',
    ])
  })
})

describe('GET_BUY_REASON', () => {
  it('sells one Setup of each kind: one installed, in Stock, on order, at the door or in the cart is grayed out with its reason', () => {
    const start = NEW_GAME()
    const state = DEEP_FREEZE({
      ...start,
      knowledge: { ...start.knowledge, alchemy: 24 },
      setupList: [...start.setupList, { id: 'mortar-and-pestle', batch: null }],
      stock: { 'maceration-jar': 1 },
      orderList: [{ contents: { still: 1 }, arrivesAt: start.now + HOUR_MS }],
    })
    const delivered = DEEP_FREEZE({ ...state, orderList: [], parcelList: [{ contents: { still: 1 } }] })
    const inCart = DEEP_FREEZE({ ...state, orderList: [] })

    expect([
      ...['mortar-and-pestle', 'maceration-jar', 'still'].map(id => GET_BUY_REASON({ state, cart: {}, id })),
      GET_BUY_REASON({ state: delivered, cart: {}, id: 'still' }),
      GET_BUY_REASON({ state: inCart, cart: { still: 1 }, id: 'still' }),
    ]).toEqual(['Installed', 'In Stock', 'On order', 'At the front door', 'In the cart'])
  })

  it('grays out a locked item with its unlock reason, and never limits Seeds', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), stock: { peppermint: 3 }, orderList: [{ contents: { peppermint: 1 }, arrivesAt: NEW_GAME().now }] })

    expect(['peppermint', 'calendula', 'still', 'fresh-peppermint'].map(id => GET_BUY_REASON({ state, cart: { peppermint: 4 }, id })))
      .toEqual(['', 'Needs Pharmacy Knowledge 3', 'Needs Alchemy Knowledge 24', 'Not sold'])
  })
})

describe('delivery', () => {
  it('turns each Order into one Parcel at the front door 2 game hours after checkout, not before', () => {
    const start = DEEP_FREEZE(NEW_GAME())
    const first = DEEP_FREEZE(CHECKOUT({ state: start, now: start.now, cart: { peppermint: 1 } }))
    const both = DEEP_FREEZE(CHECKOUT({ state: first, now: start.now + HOUR_MS, cart: { chamomile: 2 } }))
    const early = ADVANCE({ state: both, now: start.now + 2 * HOUR_MS - 1 })
    const one = DEEP_FREEZE(ADVANCE({ state: both, now: start.now + 2 * HOUR_MS }))
    const two = ADVANCE({ state: one, now: start.now + 3 * HOUR_MS })

    expect([early === both, ...[one, two].map(each => ({ orderCount: each.orderList.length, parcelList: each.parcelList }))]).toEqual([
      true,
      { orderCount: 1, parcelList: [{ contents: { peppermint: 1 } }] },
      { orderCount: 0, parcelList: [{ contents: { peppermint: 1 } }, { contents: { chamomile: 2 } }] },
    ])
  })
})

describe('UNPACK_PARCEL', () => {
  it('puts the oldest Parcel contents into Stock and takes it from the door', () => {
    const atDoorList: Parcel[] = [{ contents: { peppermint: 2, still: 1 } }, { contents: { sage: 1 } }]
    const state = DEEP_FREEZE({ ...NEW_GAME(), stock: { peppermint: 1 }, parcelList: atDoorList })
    const { stock, parcelList } = UNPACK_PARCEL({ state })

    expect({ stock, parcelList }).toEqual({ stock: { peppermint: 3, still: 1 }, parcelList: [{ contents: { sage: 1 } }] })
  })

  it('is blocked with no Parcel at the door, and changes nothing', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect([UNPACK_PARCEL_BLOCKER({ state }), UNPACK_PARCEL({ state }) === state]).toEqual(['No Parcel at the door', true])
  })
})
