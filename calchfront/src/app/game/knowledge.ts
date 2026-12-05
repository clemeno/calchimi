import { GET_OBJECT_ENTRY_LIST, IS_SET } from 'cme-utils'
import type { GameState } from './game-state'
import { PROCESS_BY_ID } from './process'

export type Speciality = 'alchemy' | 'pharmacy' | 'medicine' | 'psychology'

// what Knowledge unlocks; a Seed's id is its plant's, a Move's is its kind ('ask', 'examine', 'talk')
export type UnlockKind = 'process' | 'seed' | 'ailment' | 'move' | 'technique' | 'rank'

export interface Unlock {
  kind: UnlockKind
  id: string
  speciality: Speciality
  // the Knowledge of that Speciality it needs
  knowledge: number
}

export const SPECIALITY_NAME: Record<Speciality, string> = { alchemy: 'Alchemy', pharmacy: 'Pharmacy', medicine: 'Medicine', psychology: 'Psychology' }

export const RANK_TITLE_NAME: Readonly<Partial<Record<string, string>>> = {
  apprentice: 'Apprentice',
  chemist: 'Chemist',
  alchemist: 'Alchemist',
  herbalist: 'Herbalist',
  apothecary: 'Apothecary',
  pharmacist: 'Pharmacist',
  'medical-student': 'Medical student',
  'trainee-doctor': 'Trainee doctor',
  'general-practitioner': 'General practitioner',
  listener: 'Listener',
  confidant: 'Confidant',
  psychologist: 'Psychologist',
}

// spec #19's unlock table, column by column: [Knowledge, kind, id]
const UNLOCK_TABLE: Record<Speciality, Array<[number, UnlockKind, string]>> = {
  alchemy: [
    [0, 'process', 'drying'], [0, 'process', 'infusion'], [0, 'rank', 'apprentice'],
    [4, 'process', 'crushing'],
    [12, 'process', 'cold-maceration'], [12, 'rank', 'chemist'],
    [24, 'process', 'steam-distillation'], [24, 'rank', 'alchemist'],
  ],
  pharmacy: [
    [0, 'seed', 'peppermint'], [0, 'seed', 'chamomile'], [0, 'seed', 'lemon-balm'], [0, 'rank', 'herbalist'],
    [3, 'seed', 'calendula'],
    [5, 'seed', 'thyme'],
    [7, 'seed', 'sage'],
    [9, 'seed', 'elder'],
    [11, 'seed', 'lavender'], [11, 'rank', 'apothecary'],
    [13, 'seed', 'rosemary'],
    [15, 'seed', 'fennel'],
    [17, 'seed', 'valerian'],
    [20, 'seed', 'marshmallow'], [20, 'rank', 'pharmacist'],
  ],
  medicine: [
    [0, 'ailment', 'indigestion'], [0, 'ailment', 'common-cold'], [0, 'ailment', 'sore-throat'], [0, 'move', 'ask'], [0, 'rank', 'medical-student'],
    [3, 'ailment', 'minor-cuts-and-grazes'],
    [6, 'move', 'examine'],
    [9, 'ailment', 'sunburn'],
    [14, 'ailment', 'chesty-cough'], [14, 'rank', 'trainee-doctor'],
    [19, 'ailment', 'aching-muscles'],
    [24, 'ailment', 'dry-cough'],
    [30, 'ailment', 'tension-headache'], [30, 'rank', 'general-practitioner'],
  ],
  psychology: [
    [0, 'ailment', 'mild-stress'], [0, 'technique', 'breathing-exercise'], [0, 'rank', 'listener'],
    [2, 'move', 'talk'],
    [5, 'ailment', 'trouble-sleeping'],
    [8, 'technique', 'breaking-tasks-into-chunks'], [8, 'rank', 'confidant'],
    [11, 'technique', 'sleep-routine'],
    [14, 'ailment', 'worry'],
    [17, 'technique', 'worry-time'], [17, 'rank', 'psychologist'],
  ],
}

export const UNLOCK_LIST: readonly Unlock[] = GET_OBJECT_ENTRY_LIST(UNLOCK_TABLE).flatMap(([speciality, rowList]) => rowList.map(([knowledge, kind, id]) => ({ kind, id, speciality, knowledge })))

/**
 * Whether the current Knowledge unlocks an item, and if not, why. A Setup unlocks with its first Process.
 * @param _ - The state and the item
 * @param _.state - The current state
 * @param _.kind - The item's kind, or 'setup'
 * @param _.id - The item's id: a Seed's is its plant's, a Move's is its kind
 * @returns '' when unlocked, else the reason shown to the player, for example 'Needs Pharmacy Knowledge 12'
 * @example
 * ```typescript
 * GET_LOCK_REASON({ state: NEW_GAME(), kind: 'setup', id: 'mortar-and-pestle' }) // returns 'Needs Alchemy Knowledge 4'
 * ```
 */
export function GET_LOCK_REASON (_: { state: GameState, kind: UnlockKind | 'setup', id: string }): string {
  const processId = Object.values(PROCESS_BY_ID).find(process => process?.setupId === _.id)?.id
  const [kind, id] = _.kind === 'setup' ? ['process', processId] : [_.kind, _.id]
  const unlock = UNLOCK_LIST.find(each => each.kind === kind && each.id === id)
  const bUnlocked = IS_SET(unlock) && _.state.knowledge[unlock.speciality] >= unlock.knowledge

  return !IS_SET(unlock) ? 'Unknown' : bUnlocked ? '' : `Needs ${SPECIALITY_NAME[unlock.speciality]} Knowledge ${unlock.knowledge}`
}
