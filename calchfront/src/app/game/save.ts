import { GET_OBJECT_ENTRY_LIST, IS_AN_ARRAY, IS_AN_OBJECT, IS_SET } from 'cme-utils'
import type { GameState } from './game-state'
import { NEW_GAME } from './game-state'

// the localStorage key; the format marker, the same text, rejects a random JSON file at once (spec #19, Save)
export const SAVE_KEY = 'calchimi-save'
export const SAVE_FORMAT = 'calchimi-save'
// goes up by one when GameState changes in a way an older Save can't be read as is: a field renamed, removed, or added without a default
export const SAVE_VERSION = 1

/**
 * The Save of a state, as localStorage keeps it and Export downloads it.
 * @param _ - The state and the time
 * @param _.state - The current state
 * @param _.now - The `Game` service's live time, which `state.now` lags behind
 * @returns `{ "format": "calchimi-save", "version": 1, "state": … }` as JSON text, the state's `now` set to `now`
 * @example
 * ```typescript
 * WRITE_SAVE({ state: NEW_GAME(), now: Date.UTC(2027, 0, 1, 9) }) // returns '{"format":"calchimi-save","version":1,"state":{"now":1798794000000,…}}'
 * ```
 */
export function WRITE_SAVE (_: { state: GameState, now: number }): string {
  return JSON.stringify({ format: SAVE_FORMAT, version: SAVE_VERSION, state: { ..._.state, now: _.now } })
}

/**
 * The state a Save holds, or why it can't be read: loading and Import share this check.
 * @param v - The Save's JSON text
 * @returns The `GameState`, or the reason: 'not a calchimi save', 'from another version' or 'damaged'
 * @example
 * ```typescript
 * READ_SAVE(WRITE_SAVE({ state, now })) // returns the state, at now
 * READ_SAVE('{"format":"calchimi-save","version":2,"state":{}}') // returns 'from another version'
 * ```
 */
export function READ_SAVE (v: string): GameState | string {
  let save: unknown = null
  let bParsed = true
  try {
    save = JSON.parse(v)
  } catch {
    bParsed = false
  }
  let result: GameState | string = ''
  if (!bParsed) {
    result = 'damaged'
  } else if (!IS_AN_OBJECT(save) || save['format'] !== SAVE_FORMAT) {
    result = 'not a calchimi save'
  } else if (save['version'] !== SAVE_VERSION) {
    result = 'from another version'
  } else if (!IS_GAME_STATE(save['state'])) {
    result = 'damaged'
  } else {
    result = save['state']
  }

  return result
}

// every field of a new game's state, of the same kind; a field that starts null may hold anything
// shortcut: checks the top-level fields only, so a hand-edited Save with a broken Patient inside can still break the game; check deeper if players edit Saves
function IS_GAME_STATE (v: unknown): v is GameState {
  return IS_AN_OBJECT(v) && GET_OBJECT_ENTRY_LIST(NEW_GAME()).every(([key, value]) => !IS_SET(value) || (IS_SET(v[key]) && typeof v[key] === typeof value && IS_AN_ARRAY(v[key]) === IS_AN_ARRAY(value)))
}
