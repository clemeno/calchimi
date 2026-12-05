import { GET_BED_GROWTH, HARVEST, HARVEST_BLOCKER, PLANT, PLANT_BLOCKER } from './bed'
import { DEEP_FREEZE } from './deep-freeze'
import type { GameState } from './game-state'
import { NEW_GAME } from './game-state'

const HOUR_MS = 3_600_000

// a state with peppermint (leaf: 8 h, then 4 h) planted in Bed 1 at `plantedAt`
function PEPPERMINT_STATE (_: { plantedAt: number, harvestedAt?: number }): GameState {
  const state = NEW_GAME()

  return DEEP_FREEZE({
    ...state,
    bedList: state.bedList.map(bed => bed.id === 'bed-1' ? { ...bed, plant: { plantId: 'peppermint', plantedAt: _.plantedAt, harvestedAt: _.harvestedAt ?? null } } : bed),
  })
}

describe('GET_BED_GROWTH', () => {
  it('has the starting plants ready to harvest', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(['bed-1', 'bed-2', 'bed-3'].map(bedId => GET_BED_GROWTH({ state, now: state.now, bedId })?.readyInMs)).toEqual([0, 0, 0])
  })

  it('goes from sprout to growing to ready, with the time until ready', () => {
    const state = PEPPERMINT_STATE({ plantedAt: 0 })

    expect([0, 3, 5, 8, 30].map(hour => GET_BED_GROWTH({ state, now: hour * HOUR_MS, bedId: 'bed-1' }))).toEqual([
      { plantId: 'peppermint', stage: 'sprout', readyInMs: 8 * HOUR_MS },
      { plantId: 'peppermint', stage: 'sprout', readyInMs: 5 * HOUR_MS },
      { plantId: 'peppermint', stage: 'growing', readyInMs: 3 * HOUR_MS },
      { plantId: 'peppermint', stage: 'ready', readyInMs: 0 },
      { plantId: 'peppermint', stage: 'ready', readyInMs: 0 },
    ])
  })

  it('regrows after a harvest in two stages, growing then ready', () => {
    const state = PEPPERMINT_STATE({ plantedAt: 0, harvestedAt: 10 * HOUR_MS })

    expect([10, 13, 14].map(hour => GET_BED_GROWTH({ state, now: hour * HOUR_MS, bedId: 'bed-1' })?.stage)).toEqual(['growing', 'growing', 'ready'])
  })

  it('gives null for an empty Bed', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(GET_BED_GROWTH({ state, now: state.now, bedId: 'bed-4' })).toBeNull()
  })
})

describe('HARVEST', () => {
  it('puts 1 unit of the fresh part into Stock and starts the plant regrowing', () => {
    const state = DEEP_FREEZE(NEW_GAME())
    const harvested = HARVEST({ state, now: state.now, bedId: 'bed-2' })

    expect(harvested.stock).toEqual({ 'fresh-chamomile': 1 })
    expect(GET_BED_GROWTH({ state: harvested, now: state.now, bedId: 'bed-2' })).toEqual({ plantId: 'chamomile', stage: 'growing', readyInMs: 5 * HOUR_MS })
  })

  it('adds to what Stock already holds', () => {
    const start = NEW_GAME()
    const state = DEEP_FREEZE({ ...start, stock: { 'fresh-peppermint': 2 } })

    expect(HARVEST({ state, now: state.now, bedId: 'bed-1' }).stock).toEqual({ 'fresh-peppermint': 3 })
  })

  it('is blocked, returning the same state, while the plant is not ready', () => {
    const state = PEPPERMINT_STATE({ plantedAt: 0 })
    const now = 7 * HOUR_MS

    expect(HARVEST_BLOCKER({ state, now, bedId: 'bed-1' })).toBe('Not ready yet')
    expect(HARVEST({ state, now, bedId: 'bed-1' })).toBe(state)
  })

  it('is blocked on an empty or unknown Bed', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(HARVEST_BLOCKER({ state, now: state.now, bedId: 'bed-5' })).toBe('Nothing grows here')
    expect(HARVEST_BLOCKER({ state, now: state.now, bedId: 'bed-9' })).toBe('No such Bed')
    expect(HARVEST({ state, now: state.now, bedId: 'bed-5' })).toBe(state)
  })

  it('is not blocked on a ready plant', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(HARVEST_BLOCKER({ state, now: state.now, bedId: 'bed-3' })).toBe('')
  })
})

describe('PLANT', () => {
  it('plants a Seed from Stock in an empty Bed, which sprouts from now', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), stock: { sage: 2 } })
    const planted = PLANT({ state, now: state.now, bedId: 'bed-4', seedId: 'sage' })

    expect({ stock: planted.stock, bed: planted.bedList[3], stage: GET_BED_GROWTH({ state: planted, now: state.now, bedId: 'bed-4' })?.stage }).toEqual({
      stock: { sage: 1 },
      bed: { id: 'bed-4', plant: { plantId: 'sage', plantedAt: state.now, harvestedAt: null } },
      stage: 'sprout',
    })
  })

  it('replaces a plant with a Seed from Stock, and the old plant is lost', () => {
    const state = PEPPERMINT_STATE({ plantedAt: 0, harvestedAt: HOUR_MS })
    const replaced = PLANT({ state: DEEP_FREEZE({ ...state, stock: { chamomile: 1 } }), now: 2 * HOUR_MS, bedId: 'bed-1', seedId: 'chamomile' })

    expect({ stock: replaced.stock, bed: replaced.bedList[0] }).toEqual({
      stock: { chamomile: 0 },
      bed: { id: 'bed-1', plant: { plantId: 'chamomile', plantedAt: 2 * HOUR_MS, harvestedAt: null } },
    })
  })

  it('is blocked without the Seed in Stock or on an unknown Bed, and changes nothing', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), stock: { sage: 1 } })
    const input = { state, now: state.now, bedId: 'bed-4', seedId: 'thyme' }

    expect([PLANT_BLOCKER(input), PLANT_BLOCKER({ ...input, seedId: 'sage', bedId: 'bed-9' }), PLANT_BLOCKER({ ...input, seedId: 'oak' }), PLANT(input) === state])
      .toEqual(['No Thyme seed in Stock', 'No such Bed', 'No such Seed', true])
  })
})
