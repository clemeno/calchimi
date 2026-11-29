import { GET_RANDOM_INT_BETWEEN } from 'cme-utils'

// everything the game keeps, and nothing else: one plain JSON-serializable object (ADR 0002)
export interface GameState {
  // game milliseconds since the Unix epoch, read in UTC (ADR 0003)
  now: number
  // the next seed of the mulberry32 generator, a 32-bit unsigned integer (SEEDED_RANDOM)
  seed: number
  coins: number
}

const START_NOW = Date.UTC(2027, 0, 1, 8)
const START_COINS = 30

/**
 * The starting state of a new game, with a fresh random seed.
 * @returns The starting `GameState`
 * @example
 * ```typescript
 * NEW_GAME().coins // returns 30
 * ```
 */
export function NEW_GAME (): GameState {
  return { now: START_NOW, seed: GET_RANDOM_INT_BETWEEN({ a: 0, b: 2 ** 32 - 1 }), coins: START_COINS }
}
