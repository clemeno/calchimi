import { GET_RANDOM_INT_BETWEEN, IS_SET } from 'cme-utils'
import { PLANT_BY_ID } from './plant'

// a fixed patch in the Garden, `bed-1` to `bed-6` like its mesh; plant is null while it is empty
export interface Bed {
  id: string
  plant: BedPlant | null
}

export interface BedPlant {
  plantId: string
  // game milliseconds: when it was planted, and its last harvest, null before the first
  plantedAt: number
  harvestedAt: number | null
}

// everything the game keeps, and nothing else: one plain JSON-serializable object (ADR 0002)
export interface GameState {
  // game milliseconds since the Unix epoch, read in UTC (ADR 0003)
  now: number
  // the next seed of the mulberry32 generator, a 32-bit unsigned integer (SEEDED_RANDOM)
  seed: number
  coins: number
  bedList: Bed[]
  // counts by Resource, Remedy, Seed or Setup id; an id at 0 may be missing
  stock: Record<string, number>
  // the Smartphone's background, one of BACKGROUND_LIST's ids
  backgroundId: string
}

const START_NOW = Date.UTC(2027, 0, 1, 8)
const START_COINS = 30
const BED_COUNT = 6
// Beds 1 to 3, ready to harvest at the start
const START_PLANT_ID_LIST = ['peppermint', 'chamomile', 'lemon-balm']

/**
 * The starting state of a new game, with a fresh random seed.
 * @returns The starting `GameState`
 * @example
 * ```typescript
 * NEW_GAME().coins // returns 30
 * ```
 */
export function NEW_GAME (): GameState {
  const bedList = Array.from(Array(BED_COUNT).keys(), (index): Bed => {
    const plant = PLANT_BY_ID[START_PLANT_ID_LIST[index] ?? '']
    return { id: `bed-${index + 1}`, plant: IS_SET(plant) ? { plantId: plant.id, plantedAt: START_NOW - plant.firstHarvestMs, harvestedAt: null } : null }
  })

  return { now: START_NOW, seed: GET_RANDOM_INT_BETWEEN({ a: 0, b: 2 ** 32 - 1 }), coins: START_COINS, bedList, stock: {}, backgroundId: 'night' }
}
