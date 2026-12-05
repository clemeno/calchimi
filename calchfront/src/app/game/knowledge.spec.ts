import { AILMENT_BY_ID } from './ailment'
import { DEEP_FREEZE } from './deep-freeze'
import { NEW_GAME } from './game-state'
import type { UnlockKind } from './knowledge'
import { GET_LOCK_REASON, RANK_TITLE_NAME, UNLOCK_LIST } from './knowledge'
import { PLANT_BY_ID } from './plant'
import { PROCESS_BY_ID } from './process'
import { TECHNIQUE_BY_ID } from './treatment'

const ITEM_LIST: Array<[UnlockKind | 'setup', string]> = [
  ['process', 'drying'], ['process', 'cold-maceration'], ['setup', 'teapot'], ['setup', 'maceration-jar'], ['setup', 'still'],
  ['seed', 'peppermint'], ['seed', 'lavender'], ['seed', 'rosemary'], ['ailment', 'common-cold'], ['move', 'ask'], ['move', 'examine'],
  ['technique', 'worry-time'], ['rank', 'apprentice'], ['rank', 'chemist'],
]

describe('GET_LOCK_REASON', () => {
  it('unlocks the starting items, and gives the reason for the others', () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(ITEM_LIST.map(([kind, id]) => GET_LOCK_REASON({ state, kind, id }))).toEqual([
      '', 'Needs Alchemy Knowledge 12', '', 'Needs Alchemy Knowledge 12', 'Needs Alchemy Knowledge 24',
      '', 'Needs Pharmacy Knowledge 11', 'Needs Pharmacy Knowledge 13', '', '', 'Needs Medicine Knowledge 6',
      'Needs Psychology Knowledge 17', '', 'Needs Alchemy Knowledge 12',
    ])
  })

  it('unlocks what the Knowledge reached', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), knowledge: { alchemy: 12, pharmacy: 11, medicine: 5, psychology: 0 } })

    expect(ITEM_LIST.map(([kind, id]) => GET_LOCK_REASON({ state, kind, id }))).toEqual([
      '', '', '', '', 'Needs Alchemy Knowledge 24',
      '', '', 'Needs Pharmacy Knowledge 13', '', '', 'Needs Medicine Knowledge 6',
      'Needs Psychology Knowledge 17', '', '',
    ])
  })

  it('has every Process, Seed, Ailment, Technique and Rank title in the unlock table once', () => {
    function idListOf (kind: UnlockKind): string[] {
      return UNLOCK_LIST.filter(unlock => unlock.kind === kind).map(unlock => unlock.id).sort()
    }

    expect([idListOf('process'), idListOf('seed'), idListOf('ailment'), idListOf('technique'), idListOf('rank'), idListOf('move')]).toEqual([
      Object.keys(PROCESS_BY_ID).sort(),
      Object.keys(PLANT_BY_ID).sort(),
      Object.keys(AILMENT_BY_ID).sort(),
      Object.keys(TECHNIQUE_BY_ID).sort(),
      Object.keys(RANK_TITLE_NAME).sort(),
      ['ask', 'examine', 'talk'],
    ])
  })
})
