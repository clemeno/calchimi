import type { GameState } from './game-state'

// the Smartphone's built-in backgrounds: dark enough for its white text
export const BACKGROUND_LIST = [
  { id: 'night', name: 'Night', gradient: 'linear-gradient(160deg, #1e3c72, #2a5298)' },
  { id: 'forest', name: 'Forest', gradient: 'linear-gradient(160deg, #134e5e, #71b280)' },
  { id: 'plum', name: 'Plum', gradient: 'linear-gradient(160deg, #42275a, #734b6d)' },
  { id: 'ember', name: 'Ember', gradient: 'linear-gradient(160deg, #cb356b, #bd3f32)' },
  { id: 'slate', name: 'Slate', gradient: 'linear-gradient(160deg, #232526, #414345)' },
  { id: 'violet', name: 'Violet', gradient: 'linear-gradient(160deg, #4a00e0, #8e2de2)' },
]

/**
 * Why the Smartphone can't take this background.
 * @param _ - The state and the background
 * @param _.state - The current state
 * @param _.backgroundId - One of BACKGROUND_LIST's ids
 * @returns The reason shown to the player, or '' when it can
 * @example
 * ```typescript
 * SET_BACKGROUND_BLOCKER({ state: NEW_GAME(), backgroundId: 'neon' }) // returns 'No such background'
 * ```
 */
export function SET_BACKGROUND_BLOCKER (_: { state: GameState, backgroundId: string }): string {
  return BACKGROUND_LIST.some(background => background.id === _.backgroundId) ? '' : 'No such background'
}

/**
 * Sets the Smartphone's background.
 * @param _ - The state and the background
 * @param _.state - The current state, never mutated
 * @param _.backgroundId - One of BACKGROUND_LIST's ids
 * @returns A new state, or the same state when SET_BACKGROUND_BLOCKER gives a reason
 * @example
 * ```typescript
 * SET_BACKGROUND({ state: NEW_GAME(), backgroundId: 'forest' }).backgroundId // returns 'forest'
 * ```
 */
export function SET_BACKGROUND (_: { state: GameState, backgroundId: string }): GameState {
  return SET_BACKGROUND_BLOCKER(_) === '' ? { ..._.state, backgroundId: _.backgroundId } : _.state
}
