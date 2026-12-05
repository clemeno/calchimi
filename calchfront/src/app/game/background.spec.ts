import { BACKGROUND_LIST, SET_BACKGROUND, SET_BACKGROUND_BLOCKER } from './background'
import { DEEP_FREEZE } from './deep-freeze'
import { NEW_GAME } from './game-state'

describe('SET_BACKGROUND', () => {
  it('starts on the first background, and sets another', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect([state.backgroundId, SET_BACKGROUND({ state, backgroundId: 'forest' }).backgroundId]).toEqual([BACKGROUND_LIST[0]?.id, 'forest'])
  })

  it('returns the same state for an unknown background, with the reason', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect([SET_BACKGROUND({ state, backgroundId: 'neon' }) === state, SET_BACKGROUND_BLOCKER({ state, backgroundId: 'neon' })]).toEqual([true, 'No such background'])
  })
})
