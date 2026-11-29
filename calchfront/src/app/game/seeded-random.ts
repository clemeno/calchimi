import type { getRandomValuesFnType } from 'cme-utils'

export interface SeededRandom {
  // fills its array with mulberry32 bytes: pass it as `getRandomValues` to GET_RANDOM_INT_BETWEEN
  getRandomValues: getRandomValuesFnType
  // the advanced seed, a 32-bit unsigned integer, for the new state to store
  getSeed: () => number
}

const MULBERRY32_INCREMENT = 0x6D2B79F5

/**
 * A mulberry32 generator started from `seed`: a rule needing randomness builds one from `state.seed`, draws, then stores `getSeed()` in the new state.
 * @param _ - The seed
 * @param _.seed - A 32-bit integer, usually `state.seed`
 * @returns The generator's `getRandomValues` and its advanced seed
 * @example
 * ```typescript
 * const random = SEEDED_RANDOM({ seed: state.seed })
 * const roll = GET_RANDOM_INT_BETWEEN({ a: 1, b: 6, getRandomValues: random.getRandomValues })
 * const next = { ...state, seed: random.getSeed() }
 * ```
 */
export function SEEDED_RANDOM (_: { seed: number }): SeededRandom {
  let seed = _.seed | 0

  function getRandomValues (array: Uint8Array): Uint8Array {
    for (const index of array.keys()) {
      seed = (seed + MULBERRY32_INCREMENT) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      // the top byte of the 32-bit output
      array[index] = (t ^ (t >>> 14)) >>> 24
    }

    return array
  }

  return { getRandomValues, getSeed: () => seed >>> 0 }
}
