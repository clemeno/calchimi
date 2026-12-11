import { DEEP_FREEZE } from './deep-freeze'
import type { GameState, Patient } from './game-state'
import { NEW_GAME } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import { GENERATE_PATIENT, GET_RIGHT_TREATMENT_ID_LIST } from './patient'
import { SEEDED_RANDOM } from './seeded-random'

const SEED_COUNT = 2000
const START = DEEP_FREEZE(NEW_GAME())
// past the first Rank title in every Speciality
const MIDWAY = DEEP_FREEZE<GameState>({ ...NEW_GAME(), knowledge: { alchemy: 12, pharmacy: 11, medicine: 14, psychology: 8 } })
const ALL_UNLOCKED = DEEP_FREEZE<GameState>({ ...NEW_GAME(), knowledge: { alchemy: 24, pharmacy: 20, medicine: 30, psychology: 17 } })
const ADULT = { age: 30, bPregnant: false, bDaisyAllergy: false }

// a share rounded to the tenth, as loose as 2000 draws allow
function TO_TENTH (v: number): number {
  return Math.round(v * 10) / 10
}

// one Patient from each seed
function GENERATE_MANY (_: { state: GameState }): Patient[] {
  return Array.from(Array(SEED_COUNT).keys(), seed => GENERATE_PATIENT({ state: _.state, id: `patient-${seed}`, getRandomValues: SEEDED_RANDOM({ seed }).getRandomValues }))
}

describe('GET_RIGHT_TREATMENT_ID_LIST', () => {
  it('lists the Remedies used for the Ailment with no Caution applying for the Patient (age, pregnancy, daisy allergy), then the known Techniques', () => {
    const caseList: Array<Parameters<typeof GET_RIGHT_TREATMENT_ID_LIST>[0]> = [
      { state: START, patient: { ...ADULT, ailmentId: 'indigestion' } },
      { state: START, patient: { ...ADULT, age: 8, ailmentId: 'indigestion' } },
      { state: START, patient: { ...ADULT, bDaisyAllergy: true, ailmentId: 'common-cold' } },
      { state: START, patient: { ...ADULT, ailmentId: 'mild-stress' } },
      { state: ALL_UNLOCKED, patient: { ...ADULT, bPregnant: true, ailmentId: 'indigestion' } },
      { state: ALL_UNLOCKED, patient: { ...ADULT, age: 17, ailmentId: 'tension-headache' } },
      { state: ALL_UNLOCKED, patient: { ...ADULT, ailmentId: 'worry' } },
    ]

    expect(caseList.map(GET_RIGHT_TREATMENT_ID_LIST)).toEqual([
      ['peppermint-infusion', 'chamomile-infusion', 'lemon-balm-infusion'],
      ['peppermint-infusion'],
      [],
      ['lemon-balm-infusion', 'breathing-exercise'],
      ['peppermint-infusion', 'chamomile-infusion', 'lemon-balm-infusion'],
      [],
      ['breathing-exercise', 'worry-time'],
    ])
  })

  it('takes only the Remedies whose Seed and every Process of their chain are unlocked, and the Techniques Knowledge unlocks', () => {
    const caseList = [
      // Fennel's Seed, but not yet Crushing: Thyme only
      { knowledge: { alchemy: 0, pharmacy: 15, medicine: 14, psychology: 0 }, ailmentId: 'chesty-cough' },
      { knowledge: { alchemy: 4, pharmacy: 15, medicine: 14, psychology: 0 }, ailmentId: 'chesty-cough' },
      // Steam distillation at 24 alone makes Peppermint oil, from fresh peppermint
      { knowledge: { alchemy: 23, pharmacy: 20, medicine: 30, psychology: 17 }, ailmentId: 'tension-headache' },
      { knowledge: { alchemy: 24, pharmacy: 0, medicine: 30, psychology: 17 }, ailmentId: 'tension-headache' },
      // Worry time at 17
      { knowledge: { alchemy: 0, pharmacy: 0, medicine: 0, psychology: 16 }, ailmentId: 'worry' },
    ]

    expect(caseList.map(({ knowledge, ailmentId }) => GET_RIGHT_TREATMENT_ID_LIST({ state: DEEP_FREEZE<GameState>({ ...START, knowledge }), patient: { ...ADULT, ailmentId } }))).toEqual([
      ['thyme-infusion'],
      ['thyme-infusion', 'fennel-infusion'],
      [],
      ['peppermint-oil'],
      ['breathing-exercise'],
    ])
  })
})

describe('GENERATE_PATIENT', () => {
  it('gives every Patient an Ailment the PC can name and treat right, at the start, midway and with everything unlocked', () => {
    const stateList = [START, MIDWAY, ALL_UNLOCKED]

    expect(stateList.map(state => GENERATE_MANY({ state }).every(patient =>
      GET_LOCK_REASON({ state, kind: 'ailment', id: patient.ailmentId }) === '' && GET_RIGHT_TREATMENT_ID_LIST({ state, patient }).length > 0
    ))).toEqual([true, true, true])
  })

  it('gives under-12s only Indigestion or Mild stress at the start: every other Remedy then is Not under 12', () => {
    const ailmentIdSet = new Set(GENERATE_MANY({ state: START }).filter(patient => patient.age < 12).map(patient => patient.ailmentId))

    expect([...ailmentIdSet].sort()).toEqual(['indigestion', 'mild-stress'])
  })

  // Breathing exercise, known from the start, can help with Worry, and no Remedy can: Worry comes once the PC can name it
  it('brings Worry only once a Technique for it is known and the PC can name it', () => {
    const knowledgeList = [{ alchemy: 24, pharmacy: 20, medicine: 30, psychology: 13 }, { alchemy: 0, pharmacy: 0, medicine: 0, psychology: 14 }]

    expect(knowledgeList.map(knowledge => GENERATE_MANY({ state: DEEP_FREEZE<GameState>({ ...START, knowledge }) }).some(patient => patient.ailmentId === 'worry'))).toEqual([false, true])
  })

  // at the start: Indigestion, Common cold, Sore throat and Mild stress for most, only Indigestion and Mild stress for under-12s and daisy-allergic
  // Patients (17.2%); so Mild stress takes w / (30 + w) or w / (10 + w) of the Patients, w its weight
  it.each([{ psychology: 0, share: 0.29 }, { psychology: 100, share: 0.81 }])("weights each Ailment by its Speciality's Reputation + 10: at Psychology Reputation $psychology, $share of the Patients are Psychology Patients", ({ psychology, share }) => {
    const patientList = GENERATE_MANY({ state: DEEP_FREEZE<GameState>({ ...START, reputation: { ...START.reputation, psychology } }) })
    const psychologyShare = patientList.filter(patient => patient.ailmentId === 'mild-stress').length / patientList.length

    expect(Math.abs(psychologyShare - share)).toBeLessThan(0.03)
  })

  it('draws the traits: a first name by sex, an age from 6 to 80 with even odds, a daisy allergy 1 time in 10, pregnancy for 1 woman in 5 aged 18–45, a tint, a model', () => {
    const patientList = GENERATE_MANY({ state: START })
    const ageSet = new Set(patientList.map(patient => patient.age))
    const pregnantList = patientList.filter(patient => patient.bPregnant)
    const womanCount = patientList.filter(patient => patient.sex === 'female' && patient.age >= 18 && patient.age <= 45).length

    expect({
      femaleShare: TO_TENTH(patientList.filter(patient => patient.sex === 'female').length / patientList.length),
      // each first name belongs to one sex
      bNameBySex: new Set(patientList.map(patient => `${patient.firstName} ${patient.sex}`)).size === new Set(patientList.map(patient => patient.firstName)).size,
      ages: [Math.min(...ageSet), Math.max(...ageSet), ageSet.size],
      daisyAllergyShare: TO_TENTH(patientList.filter(patient => patient.bDaisyAllergy).length / patientList.length),
      bPregnantWomen1845: pregnantList.every(patient => patient.sex === 'female' && patient.age >= 18 && patient.age <= 45),
      pregnantShare: TO_TENTH(pregnantList.length / womanCount),
      bTint: patientList.every(patient => Number.isInteger(patient.tintHue) && patient.tintHue >= 0 && patient.tintHue <= 359),
      // the KayKit Adventurers models other than the PC's Mage
      modelIdList: [...new Set(patientList.map(patient => patient.modelId))].sort(),
    }).toEqual({ femaleShare: 0.5, bNameBySex: true, ages: [6, 80, 75], daisyAllergyShare: 0.1, bPregnantWomen1845: true, pregnantShare: 0.2, bTint: true, modelIdList: ['barbarian', 'knight', 'rogue', 'rogue-hooded'] })
  })

  it('starts a Psychology Patient\'s Strain at 1, 2 or 3 with even odds, a Medicine Patient\'s at 0, and nobody with a past Consultation', () => {
    const patientList = GENERATE_MANY({ state: START })
    const psychologyList = patientList.filter(patient => patient.ailmentId === 'mild-stress')

    expect({
      // about 580 Psychology Patients
      bEvenOdds: [1, 2, 3].every(strain => Math.abs(psychologyList.filter(patient => patient.strain === strain).length / psychologyList.length - 1 / 3) < 0.05),
      strainList: [...new Set(psychologyList.map(patient => patient.strain))].sort(),
      medicineStrainList: [...new Set(patientList.filter(patient => patient.ailmentId !== 'mild-stress').map(patient => patient.strain))],
      bNoPast: patientList.every(patient => patient.pastConsultationList.length === 0),
    }).toEqual({ bEvenOdds: true, strainList: [1, 2, 3], medicineStrainList: [0], bNoPast: true })
  })
})
