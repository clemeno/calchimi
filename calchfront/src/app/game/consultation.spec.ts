import { IS_SET } from 'cme-utils'
import { ADVANCE } from './advance'
import { AILMENT_BY_ID } from './ailment'
import { DIAGNOSE, DIAGNOSE_BLOCKER, GET_SHOWN_MOVE_ID_LIST, GO_TO_CONSULTATION_STEP, GO_TO_CONSULTATION_STEP_BLOCKER, GET_TRANSCRIPT, MAKE_MOVE, MAKE_MOVE_BLOCKER } from './consultation'
import { DEEP_FREEZE } from './deep-freeze'
import type { Consultation, GameState, Patient } from './game-state'
import { NEW_GAME } from './game-state'
import { MOVE_BY_ID } from './move'

const START = NEW_GAME()
const ADA: Patient = { id: 'patient-1', sex: 'female', firstName: 'Ada', age: 34, bPregnant: false, bDaisyAllergy: false, modelId: 'knight', tintHue: 200, ailmentId: 'sore-throat' }
const BEN: Patient = { id: 'patient-2', sex: 'male', firstName: 'Ben', age: 40, bPregnant: false, bDaisyAllergy: true, modelId: 'rogue', tintHue: 20, ailmentId: 'mild-stress' }
// Ada and Ben, their Appointments both at START.now
const ARRIVING = DEEP_FREEZE<GameState>({
  ...START,
  seed: 1,
  patientList: [ADA, BEN],
  appointmentList: [{ patientId: 'patient-1', at: START.now, bArrived: false }, { patientId: 'patient-2', at: START.now, bArrived: false }],
})
// Ada on the Talk step, having said she coughs and been asked about sneezing; Ben on the Diagnose step
const ADA_TALKING: Consultation = { patientId: 'patient-1', complaintIdList: ['cough'], moveIdList: ['sneezing'], diagnosisId: null, step: 'talk' }
const BEN_DIAGNOSING: Consultation = { patientId: 'patient-2', complaintIdList: ['headache'], moveIdList: [], diagnosisId: null, step: 'diagnose' }
const WAITING = DEEP_FREEZE<GameState>({ ...START, patientList: [ADA, BEN], consultationList: [ADA_TALKING, BEN_DIAGNOSING] })

describe('ADVANCE: Consultations', () => {
  it('opens each arriving Patient\'s Consultation on the Talk step, no Move used, nothing named', () => {
    const { consultationList } = ADVANCE({ state: ARRIVING, now: START.now })

    expect(consultationList.map(({ complaintIdList, ...rest }) => rest)).toEqual([
      { patientId: 'patient-1', moveIdList: [], diagnosisId: null, step: 'talk' },
      { patientId: 'patient-2', moveIdList: [], diagnosisId: null, step: 'talk' },
    ])
  })

  it('opens with 1 or 2 different Ask or Examine Symptoms of the Ailment, at random: Examine ones before Examine unlocks, never a Talk one', () => {
    const complaintListList = Array.from(Array(40).keys(), seed => ADVANCE({ state: DEEP_FREEZE<GameState>({ ...ARRIVING, seed }), now: START.now }).consultationList.map(each => each.complaintIdList))

    expect({
      lengthSet: new Set(complaintListList.flat().map(each => each.length)),
      bDifferent: complaintListList.flat().every(each => new Set(each).size === each.length),
      adaSet: new Set(complaintListList.flatMap(each => each[0])),
      benSet: new Set(complaintListList.flatMap(each => each[1])),
    }).toEqual({
      lengthSet: new Set([1, 2]),
      bDifferent: true,
      adaSet: new Set(['pain-when-swallowing', 'scratchy-throat', 'cough', 'red-throat', 'swollen-neck-glands']),
      benSet: new Set(['headache', 'muscle-pain', 'tummy-ache', 'hard-to-concentrate']),
    })
  })
})

describe('GET_SHOWN_MOVE_ID_LIST', () => {
  it('shows a Move once its kind is unlocked and a named Ailment has its Symptom, and the trait Moves always', () => {
    const knowledgeList = [
      START.knowledge,
      { ...START.knowledge, medicine: 6 },
      { alchemy: 30, pharmacy: 30, medicine: 30, psychology: 30 },
    ]

    expect(knowledgeList.map(knowledge => new Set(GET_SHOWN_MOVE_ID_LIST({ state: DEEP_FREEZE<GameState>({ ...START, knowledge }) })))).toEqual([
      // Indigestion, Common cold, Sore throat and Mild stress, Ask only
      new Set([
        'heartburn', 'bloating', 'feeling-sick', 'burping', 'tummy-ache', 'blocked-or-runny-nose', 'sneezing', 'hoarse-voice', 'pain-when-swallowing', 'cough',
        'tired', 'muscle-pain', 'scratchy-throat', 'headache', 'hard-to-concentrate', 'pregnant', 'daisy-allergy',
      ]),
      // Minor cuts and grazes at 3, Examine at 6
      new Set([
        'heartburn', 'bloating', 'feeling-sick', 'burping', 'tummy-ache', 'blocked-or-runny-nose', 'sneezing', 'hoarse-voice', 'pain-when-swallowing', 'cough',
        'tired', 'muscle-pain', 'scratchy-throat', 'headache', 'hard-to-concentrate', 'pregnant', 'daisy-allergy', 'sore-skin', 'red-throat', 'swollen-neck-glands', 'small-wound',
      ]),
      // all 12 Ailments and the three kinds: 21 Ask, 7 Examine and 5 Talk Symptoms, and the 2 trait Moves
      new Set([
        'heartburn', 'bloating', 'feeling-sick', 'burping', 'tummy-ache', 'headache', 'tight-band-around-the-head', 'cough', 'cough-with-phlegm', 'blocked-or-runny-nose',
        'dry-tickly-cough', 'scratchy-throat', 'pain-when-swallowing', 'sneezing', 'hoarse-voice', 'tired', 'muscle-pain', 'sore-skin', 'hard-to-concentrate',
        'hard-to-fall-asleep', 'waking-in-the-night', 'pregnant', 'daisy-allergy',
        'tender-neck', 'red-throat', 'swollen-neck-glands', 'hot-red-skin', 'peeling-skin', 'small-wound', 'stiff-to-move',
        'feeling-overwhelmed', 'constant-worry', 'irritable', 'restless', 'feeling-tense',
      ]),
    ])
  })
})

describe('MAKE_MOVE', () => {
  it('adds the Move to that Patient\'s Consultation, after the ones used', () => {
    expect(MAKE_MOVE({ state: WAITING, patientId: 'patient-1', moveId: 'pregnant' }).consultationList).toEqual([{ ...ADA_TALKING, moveIdList: ['sneezing', 'pregnant'] }, BEN_DIAGNOSING])
  })

  it('is blocked for a Patient not waiting, off the Talk step, a Move not shown or one already used, with the reason, changing nothing', () => {
    const inputList = [
      { state: WAITING, patientId: 'patient-3', moveId: 'cough' },
      { state: WAITING, patientId: 'patient-2', moveId: 'cough' },
      { state: WAITING, patientId: 'patient-1', moveId: 'red-throat' },
      { state: WAITING, patientId: 'patient-1', moveId: 'sneezing' },
    ]

    expect(inputList.map(input => [MAKE_MOVE_BLOCKER(input), MAKE_MOVE(input) === WAITING])).toEqual([
      ['No such waiting Patient', true],
      ['Not on the Talk step', true],
      ['Not available', true],
      ['Already used', true],
    ])
  })
})

describe('GET_TRANSCRIPT', () => {
  it('opens with the complaint, then each Move and the answer: the Symptom\'s line if the Ailment has it, else its "no" line; then the Diagnosis', () => {
    const state = DEEP_FREEZE<GameState>({ ...WAITING, consultationList: [{ ...ADA_TALKING, moveIdList: ['sneezing', 'red-throat'], diagnosisId: 'common-cold', step: 'treat' }] })

    expect(GET_TRANSCRIPT({ state, patientId: 'patient-1' })).toEqual([
      { who: 'patient', kind: null, text: 'I\'ve got a cough.' },
      { who: 'pc', kind: 'ask', text: 'Sneezing' },
      { who: 'patient', kind: null, text: 'No, I\'m not sneezing.' },
      { who: 'pc', kind: 'examine', text: 'Red throat' },
      { who: 'patient', kind: null, text: 'The back of my throat looks red.' },
      { who: 'note', kind: null, text: 'Diagnosis: Common cold' },
    ])
  })

  it('answers the trait Moves from the Patient\'s traits', () => {
    const state = DEEP_FREEZE<GameState>({ ...WAITING, consultationList: [{ ...ADA_TALKING, moveIdList: ['pregnant', 'daisy-allergy'] }, { ...BEN_DIAGNOSING, moveIdList: ['pregnant', 'daisy-allergy'] }] })

    expect(['patient-1', 'patient-2'].map(patientId => GET_TRANSCRIPT({ state, patientId }).filter(line => line.who === 'patient').slice(1).map(line => line.text))).toEqual([
      ['No, I\'m not pregnant.', 'No, I\'m not allergic to daisies.'],
      ['No, I\'m not pregnant.', 'Yes, I\'m allergic to daisies.'],
    ])
  })
})

describe('DIAGNOSE', () => {
  it('names the Ailment for that Patient, and moves on to the Treat step', () => {
    expect(DIAGNOSE({ state: WAITING, patientId: 'patient-2', ailmentId: 'indigestion' }).consultationList).toEqual([ADA_TALKING, { ...BEN_DIAGNOSING, diagnosisId: 'indigestion', step: 'treat' }])
  })

  it('is blocked for a Patient not waiting, off the Diagnose step, or an Ailment the PC cannot name, with the reason, changing nothing', () => {
    const inputList = [
      { state: WAITING, patientId: 'patient-3', ailmentId: 'indigestion' },
      { state: WAITING, patientId: 'patient-1', ailmentId: 'indigestion' },
      { state: WAITING, patientId: 'patient-2', ailmentId: 'chesty-cough' },
      { state: WAITING, patientId: 'patient-2', ailmentId: 'flu' },
    ]

    expect(inputList.map(input => [DIAGNOSE_BLOCKER(input), DIAGNOSE(input) === WAITING])).toEqual([
      ['No such waiting Patient', true],
      ['Not on the Diagnose step', true],
      ['Needs Medicine Knowledge 14', true],
      ['Unknown', true],
    ])
  })
})

describe('GO_TO_CONSULTATION_STEP', () => {
  it('goes from Talk to Diagnose, back to Talk, and from Treat back to Diagnose, keeping the Moves and the Diagnosis', () => {
    const treating = DEEP_FREEZE<GameState>({ ...WAITING, consultationList: [{ ...ADA_TALKING, diagnosisId: 'indigestion', step: 'treat' }] })
    const inputList = [
      { state: WAITING, patientId: 'patient-1', step: 'diagnose' as const },
      { state: WAITING, patientId: 'patient-2', step: 'talk' as const },
      { state: treating, patientId: 'patient-1', step: 'diagnose' as const },
    ]

    expect(inputList.map(input => GO_TO_CONSULTATION_STEP(input).consultationList.find(each => each.patientId === input.patientId))).toEqual([
      { ...ADA_TALKING, step: 'diagnose' },
      { ...BEN_DIAGNOSING, step: 'talk' },
      { ...ADA_TALKING, diagnosisId: 'indigestion', step: 'diagnose' },
    ])
  })

  it('withdraws the Diagnosis back on the Talk step, so no Move comes after it in the chat', () => {
    const state = DEEP_FREEZE<GameState>({ ...WAITING, consultationList: [{ ...ADA_TALKING, diagnosisId: 'indigestion', step: 'diagnose' }] })

    expect(GO_TO_CONSULTATION_STEP({ state, patientId: 'patient-1', step: 'talk' }).consultationList).toEqual([{ ...ADA_TALKING, diagnosisId: null, step: 'talk' }])
  })

  it('is blocked for a Patient not waiting, or a step not reachable from this one, with the reason, changing nothing', () => {
    const inputList = [
      { state: WAITING, patientId: 'patient-3', step: 'diagnose' as const },
      { state: WAITING, patientId: 'patient-1', step: 'treat' as const },
      { state: WAITING, patientId: 'patient-2', step: 'treat' as const },
    ]

    expect(inputList.map(input => [GO_TO_CONSULTATION_STEP_BLOCKER(input), GO_TO_CONSULTATION_STEP(input) === WAITING])).toEqual([
      ['No such waiting Patient', true],
      ['Not from this step', true],
      ['Not from this step', true],
    ])
  })
})

describe('content: Ailments and their Symptoms', () => {
  it('names 33 Symptoms, each an existing Symptom Move, and gives every Ailment one no other Ailment has', () => {
    const ailmentList = Object.values(AILMENT_BY_ID).filter(IS_SET)
    const idList = ailmentList.flatMap(ailment => ailment.symptomIdList)

    expect({
      count: new Set(idList).size,
      // missing, or a trait Move
      notSymptomList: idList.filter(id => { const move = MOVE_BY_ID[id]; return !IS_SET(move) || IS_SET(move.trait) }),
      withoutOwnList: ailmentList.filter(ailment => ailment.symptomIdList.every(id => idList.filter(each => each === id).length > 1)).map(ailment => ailment.id),
    }).toEqual({ count: 33, notSymptomList: [], withoutOwnList: [] })
  })
})
