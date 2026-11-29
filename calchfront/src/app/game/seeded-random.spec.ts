import { GET_RANDOM_INT_BETWEEN } from 'cme-utils'
import type { SeededRandom } from './seeded-random'
import { SEEDED_RANDOM } from './seeded-random'

function DRAW_LIST (_: { random: SeededRandom, count: number }): number[] {
  return Array.from({ length: _.count }, () => GET_RANDOM_INT_BETWEEN({ a: 1, b: 1000, getRandomValues: _.random.getRandomValues }))
}

describe('SEEDED_RANDOM', () => {
  it('draws the same numbers from the same seed', () => {
    expect(DRAW_LIST({ random: SEEDED_RANDOM({ seed: 42 }), count: 20 })).toEqual(DRAW_LIST({ random: SEEDED_RANDOM({ seed: 42 }), count: 20 }))
  })

  it('draws other numbers from another seed', () => {
    expect(DRAW_LIST({ random: SEEDED_RANDOM({ seed: 42 }), count: 20 })).not.toEqual(DRAW_LIST({ random: SEEDED_RANDOM({ seed: 43 }), count: 20 }))
  })

  it('goes on from its advanced seed, as a rule stores it in the new state', () => {
    const random = SEEDED_RANDOM({ seed: 42 })
    const firstList = DRAW_LIST({ random, count: 10 })
    const nextList = DRAW_LIST({ random: SEEDED_RANDOM({ seed: random.getSeed() }), count: 10 })

    expect([...firstList, ...nextList]).toEqual(DRAW_LIST({ random: SEEDED_RANDOM({ seed: 42 }), count: 20 }))
  })

  it('gives a 32-bit unsigned seed', () => {
    const random = SEEDED_RANDOM({ seed: 2 ** 32 - 1 })
    DRAW_LIST({ random, count: 5 })
    const seed = random.getSeed()

    expect(Number.isInteger(seed) && 0 <= seed && seed < 2 ** 32).toBe(true)
  })
})
