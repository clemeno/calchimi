import { AILMENT_BY_ID } from './ailment'
import { DEEP_FREEZE } from './deep-freeze'
import { NEW_GAME } from './game-state'
import type { UnlockKind } from './knowledge'
import { GET_KNOWLEDGE_NEWS_LIST, GET_KNOWLEDGE_STANDING, GET_LOCK_REASON, RANK_TITLE_NAME, UNLOCK_LIST } from './knowledge'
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

describe('GET_KNOWLEDGE_NEWS_LIST', () => {
  it('brings each Rank title at its step of the table, once, from Knowledge 0 to 30', () => {
    const specialityList = ['alchemy', 'pharmacy', 'medicine', 'psychology'] as const
    const rankListList = specialityList.map(speciality => GET_KNOWLEDGE_NEWS_LIST({ speciality, from: 0, to: 30, at: 0 })
      .flatMap(news => news.kind === 'rank-title' ? [news.knowledge] : []))

    expect(rankListList).toEqual([[12, 24], [11, 20], [14, 30], [8, 17]])
  })

  it('tells each step reached once, listing its unlocks, then its Rank title, at the given time', () => {
    expect(GET_KNOWLEDGE_NEWS_LIST({ speciality: 'pharmacy', from: 9, to: 13, at: 5 })).toEqual([
      { kind: 'knowledge-step', speciality: 'pharmacy', knowledge: 11, at: 5 },
      { kind: 'rank-title', speciality: 'pharmacy', knowledge: 11, at: 5 },
      { kind: 'knowledge-step', speciality: 'pharmacy', knowledge: 13, at: 5 },
    ])
  })

  it('tells nothing for a gain reaching no step, or for none', () => {
    expect([[3, 4], [5, 5]].map(([from, to]) => GET_KNOWLEDGE_NEWS_LIST({ speciality: 'pharmacy', from, to, at: 0 }))).toEqual([[], []])
  })
})

describe('GET_KNOWLEDGE_STANDING', () => {
  it('gives the Rank title reached and the steps around the Knowledge, none next past the last', () => {
    const inputList = [{ speciality: 'psychology', knowledge: 0 }, { speciality: 'pharmacy', knowledge: 12 }, { speciality: 'alchemy', knowledge: 30 }] as const

    expect(inputList.map(GET_KNOWLEDGE_STANDING)).toEqual([
      { rankTitle: 'Listener', lastStep: 0, nextStep: 2 },
      { rankTitle: 'Apothecary', lastStep: 11, nextStep: 13 },
      { rankTitle: 'Alchemist', lastStep: 24, nextStep: null },
    ])
  })
})
