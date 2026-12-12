import { DEEP_FREEZE } from './deep-freeze'
import { NEW_GAME } from './game-state'
import { READ_SAVE, SAVE_VERSION, WRITE_SAVE } from './save'

describe('WRITE_SAVE and READ_SAVE', () => {
  it('give back an equal state, with the live time written into it', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(READ_SAVE(WRITE_SAVE({ state, now: state.now + 60_000 }))).toEqual({ ...state, now: state.now + 60_000 })
  })
})

describe('READ_SAVE', () => {
  it('refuses JSON without the calchimi-save format as not a calchimi save', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(['{"format":"other-game","version":1,"state":{}}', JSON.stringify({ version: SAVE_VERSION, state }), '[1,2]', 'null', '"calchimi-save"'].map(READ_SAVE)).toEqual(Array(5).fill('not a calchimi save'))
  })

  it('refuses a calchimi save of any version but the current one as from another version', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect([SAVE_VERSION - 1, SAVE_VERSION + 1, String(SAVE_VERSION), undefined].map(version => READ_SAVE(JSON.stringify({ format: 'calchimi-save', version, state })))).toEqual(Array(4).fill('from another version'))
  })

  it('refuses text that is not JSON, and a current version save whose state lacks a field or has one of the wrong kind, as damaged', () => {
    const state = DEEP_FREEZE(NEW_GAME())
    const { coins: _coins, ...stateWithoutCoins } = state
    const text = WRITE_SAVE({ state, now: state.now })

    expect([
      text.slice(0, -10),
      '',
      JSON.stringify({ format: 'calchimi-save', version: SAVE_VERSION, state: stateWithoutCoins }),
      JSON.stringify({ format: 'calchimi-save', version: SAVE_VERSION, state: { ...state, coins: '30' } }),
      JSON.stringify({ format: 'calchimi-save', version: SAVE_VERSION, state: { ...state, bedList: {} } }),
      JSON.stringify({ format: 'calchimi-save', version: SAVE_VERSION, state: { ...state, stock: [] } }),
      JSON.stringify({ format: 'calchimi-save', version: SAVE_VERSION, state: null }),
    ].map(READ_SAVE)).toEqual(Array(7).fill('damaged'))
  })

  it('reads a field that may be null with a value, and one that may hold a value with null', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), nextRequestAt: Date.UTC(2027, 0, 1, 10) })

    expect(READ_SAVE(WRITE_SAVE({ state, now: state.now }))).toEqual(state)
  })
})
