import { ADVANCE } from './advance'
import { DEEP_FREEZE } from './deep-freeze'
import { NEW_GAME } from './game-state'

describe('ADVANCE', () => {
  it('returns the same object when nothing is due', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(ADVANCE({ state, now: state.now + 60_000 })).toBe(state)
  })
})
