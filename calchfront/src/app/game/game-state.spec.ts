import { NEW_GAME } from './game-state'

describe('NEW_GAME', () => {
  it('starts on 2027-01-01 at 08:00 UTC with 30 Coins', () => {
    const { seed, ...rest } = NEW_GAME()

    expect(rest).toEqual({ now: Date.parse('2027-01-01T08:00:00Z'), coins: 30 })
  })

  it('draws a 32-bit unsigned seed', () => {
    const { seed } = NEW_GAME()

    expect(Number.isInteger(seed) && 0 <= seed && seed < 2 ** 32).toBe(true)
  })
})
