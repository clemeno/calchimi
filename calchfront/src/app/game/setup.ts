import { IS_SET } from 'cme-utils'
import type { GameState } from './game-state'
import { SETUP_BY_ID } from './process'

/**
 * Why a Setup can't be installed at its spot.
 * @param _ - The same input as INSTALL_SETUP
 * @param _.state - The current state
 * @param _.setupId - The Setup's id, its spot's
 * @returns The reason shown to the player, or '' when INSTALL_SETUP can go ahead
 * @example
 * ```typescript
 * INSTALL_SETUP_BLOCKER({ state: NEW_GAME(), setupId: 'still' }) // returns 'Not in Stock: buy it in the Shop'
 * ```
 */
export function INSTALL_SETUP_BLOCKER (_: { state: GameState, setupId: string }): string {
  let reason = ''
  if (!IS_SET(SETUP_BY_ID[_.setupId])) {
    reason = 'No such Setup'
  } else if (_.state.setupList.some(setup => setup.id === _.setupId)) {
    reason = 'Already installed'
  } else if ((_.state.stock[_.setupId] ?? 0) < 1) {
    reason = 'Not in Stock: buy it in the Shop'
  }

  return reason
}

/**
 * Installs a Setup from Stock at its spot in the Laboratory, free to run its Process.
 * @param _ - The state and the Setup
 * @param _.state - The current state, never mutated
 * @param _.setupId - The Setup's id, its spot's
 * @returns A new state, or the same state when INSTALL_SETUP_BLOCKER gives a reason
 * @example
 * ```typescript
 * INSTALL_SETUP({ state, setupId: 'still' }).setupList.at(-1) // returns { id: 'still', batch: null }
 * ```
 */
export function INSTALL_SETUP (_: { state: GameState, setupId: string }): GameState {
  return INSTALL_SETUP_BLOCKER(_) === ''
    ? {
        ..._.state,
        setupList: [..._.state.setupList, { id: _.setupId, batch: null }],
        stock: { ..._.state.stock, [_.setupId]: (_.state.stock[_.setupId] ?? 0) - 1 },
      }
    : _.state
}
