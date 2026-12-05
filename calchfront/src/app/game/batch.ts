import { IS_SET } from 'cme-utils'
import type { GameState } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import { RESOURCE_BY_ID } from './plant'
import { BATCH_MAX, PROCESS_BY_ID, RECIPE_LIST } from './process'

/**
 * Why a Batch can't start at a Setup.
 * @param _ - The same input as START_BATCH
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.setupId - The installed Setup's id
 * @param _.processId - One of its Processes
 * @param _.inputId - The Resource it takes
 * @param _.quantity - Output units, 1 to BATCH_MAX
 * @returns The reason shown to the player, or '' when START_BATCH can go ahead
 * @example
 * ```typescript
 * START_BATCH_BLOCKER({ state: NEW_GAME(), now: NEW_GAME().now, setupId: 'drying-rack', processId: 'drying', inputId: 'fresh-peppermint', quantity: 1 })
 * // returns 'Needs 1 Fresh peppermint leaf, 0 in Stock'
 * ```
 */
export function START_BATCH_BLOCKER (_: { state: GameState, now: number, setupId: string, processId: string, inputId: string, quantity: number }): string {
  const setup = _.state.setupList.find(each => each.id === _.setupId)
  const process = PROCESS_BY_ID[_.processId]
  const bRecipe = process?.setupId === _.setupId && RECIPE_LIST.some(recipe => recipe.processId === _.processId && recipe.inputId === _.inputId)
  const needCount = _.quantity * (process?.inputPerOutput ?? 1)
  const haveCount = _.state.stock[_.inputId] ?? 0
  const lockReason = GET_LOCK_REASON({ state: _.state, kind: 'process', id: _.processId })
  let reason = ''
  if (!IS_SET(setup)) {
    reason = 'Not installed'
  } else if (IS_SET(setup.batch)) {
    reason = 'Busy with a Batch'
  } else if (!bRecipe) {
    reason = 'Not a Process of this Setup'
  } else if (lockReason !== '') {
    reason = lockReason
  } else if (!Number.isInteger(_.quantity) || _.quantity < 1 || _.quantity > BATCH_MAX) {
    reason = `From 1 to ${BATCH_MAX} at a time`
  } else if (haveCount < needCount) {
    reason = `Needs ${needCount} ${RESOURCE_BY_ID[_.inputId]?.name ?? _.inputId}, ${haveCount} in Stock`
  }

  return reason
}

/**
 * Starts a Batch: its inputs leave Stock now, and the Setup stays busy for the Process's fixed time, whatever the quantity. It can't fail.
 * @param _ - The state, the time, the Setup, and what to make
 * @param _.state - The current state, never mutated
 * @param _.now - The game time of the start, in game milliseconds
 * @param _.setupId - The installed Setup's id
 * @param _.processId - One of its unlocked Processes
 * @param _.inputId - The Resource it takes: 1 per output unit, 2 for Steam distillation
 * @param _.quantity - Output units, 1 to BATCH_MAX
 * @returns A new state, or the same state when START_BATCH_BLOCKER gives a reason
 * @example
 * ```typescript
 * START_BATCH({ state, now, setupId: 'drying-rack', processId: 'drying', inputId: 'fresh-peppermint', quantity: 1 }).setupList[0].batch
 * // returns { processId: 'drying', outputId: 'dried-peppermint', quantity: 1, endsAt: now + 2 h }
 * ```
 */
export function START_BATCH (_: { state: GameState, now: number, setupId: string, processId: string, inputId: string, quantity: number }): GameState {
  const process = PROCESS_BY_ID[_.processId]
  const recipe = RECIPE_LIST.find(each => each.processId === _.processId && each.inputId === _.inputId)
  const bStart = START_BATCH_BLOCKER(_) === '' && IS_SET(process) && IS_SET(recipe)

  return bStart
    ? {
        ..._.state,
        setupList: _.state.setupList.map(setup => setup.id === _.setupId
          ? { ...setup, batch: { processId: process.id, outputId: recipe.outputId, quantity: _.quantity, endsAt: _.now + process.durationMs } }
          : setup),
        stock: { ..._.state.stock, [_.inputId]: (_.state.stock[_.inputId] ?? 0) - _.quantity * process.inputPerOutput },
      }
    : _.state
}
