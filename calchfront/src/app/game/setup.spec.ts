import { DEEP_FREEZE } from './deep-freeze'
import { NEW_GAME } from './game-state'
import { INSTALL_SETUP, INSTALL_SETUP_BLOCKER } from './setup'

describe('INSTALL_SETUP', () => {
  it('installs a Setup from Stock at its spot, free', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), stock: { still: 1 } })
    const { stock, setupList } = INSTALL_SETUP({ state, setupId: 'still' })

    expect({ stock, setupList }).toEqual({ stock: { still: 0 }, setupList: [...state.setupList, { id: 'still', batch: null }] })
  })

  it('is blocked when the Setup isn’t in Stock, is already installed or is unknown, and changes nothing', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), stock: { teapot: 1 } })

    expect([...['still', 'teapot', 'oven'].map(setupId => INSTALL_SETUP_BLOCKER({ state, setupId })), INSTALL_SETUP({ state, setupId: 'still' }) === state])
      .toEqual(['Not in Stock: buy it in the Shop', 'Already installed', 'No such Setup', true])
  })
})
