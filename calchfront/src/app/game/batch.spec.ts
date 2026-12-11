import { ADVANCE } from './advance'
import { START_BATCH, START_BATCH_BLOCKER } from './batch'
import { HARVEST } from './bed'
import { DEEP_FREEZE } from './deep-freeze'
import type { GameState } from './game-state'
import { NEW_GAME } from './game-state'
import { RESOURCE_BY_ID } from './plant'
import { RECIPE_LIST } from './process'
import { REMEDY_BY_ID } from './treatment'

const HOUR_MS = 3_600_000

// a new game with this Stock and Alchemy Knowledge, and the Still installed beside the Drying rack and the Teapot
function LAB_STATE (_: { stock: Record<string, number>, alchemy?: number }): GameState {
  const state = NEW_GAME()

  return DEEP_FREEZE({ ...state, stock: _.stock, setupList: [...state.setupList, { id: 'still', batch: null }], knowledge: { ...state.knowledge, alchemy: _.alchemy ?? 0 } })
}

describe('START_BATCH', () => {
  it('dries harvested peppermint, then infuses it into Peppermint infusion, never mutating its input', () => {
    const start = DEEP_FREEZE(NEW_GAME())
    const { now } = start
    const state = DEEP_FREEZE(HARVEST({ state: start, now, bedId: 'bed-1' }))
    const drying = DEEP_FREEZE(START_BATCH({ state, now, setupId: 'drying-rack', processId: 'drying', inputId: 'fresh-peppermint', quantity: 1 }))
    const dried = DEEP_FREEZE(ADVANCE({ state: drying, now: now + 2 * HOUR_MS }))
    const infusing = DEEP_FREEZE(START_BATCH({ state: dried, now: now + 2 * HOUR_MS, setupId: 'teapot', processId: 'infusion', inputId: 'dried-peppermint', quantity: 1 }))
    const done = ADVANCE({ state: infusing, now: now + 2.5 * HOUR_MS })

    expect([drying, dried, infusing, done].map(each => ({ stock: each.stock, batchList: each.setupList.map(setup => setup.batch), alchemy: each.knowledge.alchemy }))).toEqual([
      { stock: { 'fresh-peppermint': 0 }, batchList: [{ processId: 'drying', outputId: 'dried-peppermint', quantity: 1, endsAt: now + 2 * HOUR_MS }, null], alchemy: 0 },
      { stock: { 'fresh-peppermint': 0, 'dried-peppermint': 1 }, batchList: [null, null], alchemy: 1 },
      { stock: { 'fresh-peppermint': 0, 'dried-peppermint': 0 }, batchList: [null, { processId: 'infusion', outputId: 'peppermint-infusion', quantity: 1, endsAt: now + 2.5 * HOUR_MS }], alchemy: 1 },
      { stock: { 'fresh-peppermint': 0, 'dried-peppermint': 0, 'peppermint-infusion': 1 }, batchList: [null, null], alchemy: 2 },
    ])
  })

  it('makes 1 to 6 output units, and Steam distillation takes 2 fresh peppermint for each', () => {
    const state = LAB_STATE({ stock: { 'fresh-peppermint': 12 }, alchemy: 24 })
    const input = { state, now: state.now, setupId: 'still', processId: 'steam-distillation', inputId: 'fresh-peppermint', quantity: 6 }

    expect([...[0, 6, 7, 1.5].map(quantity => START_BATCH_BLOCKER({ ...input, quantity })), START_BATCH(input).stock]).toEqual([
      'From 1 to 6 at a time', '', 'From 1 to 6 at a time', 'From 1 to 6 at a time', { 'fresh-peppermint': 0 },
    ])
  })

  it('is blocked when the inputs are short, with the reason', () => {
    const state = LAB_STATE({ stock: { 'fresh-peppermint': 3 }, alchemy: 24 })

    expect(START_BATCH_BLOCKER({ state, now: state.now, setupId: 'still', processId: 'steam-distillation', inputId: 'fresh-peppermint', quantity: 2 })).toBe('Needs 4 Fresh peppermint leaf, 3 in Stock')
  })

  it('is blocked on a busy Setup, and returns the same state', () => {
    const state = LAB_STATE({ stock: { 'fresh-peppermint': 2 } })
    const input = { now: state.now, setupId: 'drying-rack', processId: 'drying', inputId: 'fresh-peppermint', quantity: 1 }
    const busy = DEEP_FREEZE(START_BATCH({ ...input, state }))

    expect([START_BATCH_BLOCKER({ ...input, state: busy }), START_BATCH({ ...input, state: busy }) === busy]).toEqual(['Busy with a Batch', true])
  })

  it('runs only an unlocked Process of an installed Setup', () => {
    const state = LAB_STATE({ stock: { 'fresh-peppermint': 2, 'dried-fennel': 1 } })
    const input = { state, now: state.now, inputId: 'fresh-peppermint', quantity: 1 }

    expect([
      START_BATCH_BLOCKER({ ...input, setupId: 'still', processId: 'steam-distillation' }),
      START_BATCH_BLOCKER({ ...input, setupId: 'teapot', processId: 'drying' }),
      START_BATCH_BLOCKER({ ...input, setupId: 'mortar-and-pestle', processId: 'crushing', inputId: 'dried-fennel' }),
    ]).toEqual(['Needs Alchemy Knowledge 24', 'Not a Process of this Setup', 'Not installed'])
  })

  it('can make every Remedy, from known Resources', () => {
    const knownIdSet = new Set([...Object.keys(RESOURCE_BY_ID), ...Object.keys(REMEDY_BY_ID)])

    expect([
      Object.keys(REMEDY_BY_ID).filter(id => !RECIPE_LIST.some(recipe => recipe.outputId === id)),
      RECIPE_LIST.flatMap(recipe => [recipe.inputId, recipe.outputId]).filter(id => !knownIdSet.has(id)),
    ]).toEqual([[], []])
  })
})

describe('ADVANCE', () => {
  it('finishes each Batch at its endsAt, not before, with Alchemy +1 whatever its quantity', () => {
    const state = LAB_STATE({ stock: { 'fresh-peppermint': 6, 'dried-chamomile': 1 } })
    const { now } = state
    const drying = DEEP_FREEZE(START_BATCH({ state, now, setupId: 'drying-rack', processId: 'drying', inputId: 'fresh-peppermint', quantity: 6 }))
    const busy = DEEP_FREEZE(START_BATCH({ state: drying, now, setupId: 'teapot', processId: 'infusion', inputId: 'dried-chamomile', quantity: 1 }))
    const infused = DEEP_FREEZE(ADVANCE({ state: busy, now: now + 0.5 * HOUR_MS }))
    const dried = ADVANCE({ state: infused, now: now + 2 * HOUR_MS })

    expect([
      ADVANCE({ state: busy, now: now + 0.5 * HOUR_MS - 1 }) === busy,
      infused.knowledge.alchemy,
      ADVANCE({ state: infused, now: now + 2 * HOUR_MS - 1 }) === infused,
      dried.knowledge.alchemy,
      dried.stock,
    ]).toEqual([true, 1, true, 2, { 'fresh-peppermint': 0, 'dried-chamomile': 0, 'chamomile-infusion': 1, 'dried-peppermint': 6 }])
  })

  it('notifies the Alchemy step a Batch reaches, and its Rank title, at its endsAt, in time order with the other news', () => {
    const state = LAB_STATE({ stock: { 'fresh-peppermint': 1, 'dried-chamomile': 1 }, alchemy: 11 })
    const { now } = state
    const drying = START_BATCH({ state, now, setupId: 'drying-rack', processId: 'drying', inputId: 'fresh-peppermint', quantity: 1 })
    const busy = START_BATCH({ state: drying, now, setupId: 'teapot', processId: 'infusion', inputId: 'dried-chamomile', quantity: 1 })
    const ordered = DEEP_FREEZE<GameState>({ ...busy, orderList: [{ contents: { thyme: 1 }, arrivesAt: now + HOUR_MS }] })
    const { knowledge, notificationList, notificationCount } = ADVANCE({ state: ordered, now: now + 2 * HOUR_MS })

    expect([knowledge.alchemy, notificationCount, notificationList]).toEqual([13, 3, [
      { id: 'notification-1', kind: 'knowledge-step', speciality: 'alchemy', knowledge: 12, at: now + 0.5 * HOUR_MS, bRead: false },
      { id: 'notification-2', kind: 'rank-title', speciality: 'alchemy', knowledge: 12, at: now + 0.5 * HOUR_MS, bRead: false },
      { id: 'notification-3', kind: 'parcel-delivered', patientId: null, at: now + HOUR_MS, bRead: false },
    ]])
  })
})
