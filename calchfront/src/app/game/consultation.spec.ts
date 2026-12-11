import { IS_SET } from 'cme-utils'
import { ADVANCE } from './advance'
import { AILMENT_BY_ID } from './ailment'
import { COME_BACK_LATER, COME_BACK_LATER_BLOCKER, DIAGNOSE, DIAGNOSE_BLOCKER, END_CONSULTATION, END_CONSULTATION_BLOCKER, GET_RESULT_CARD, GET_SHOWN_MOVE_ID_LIST, GET_TRANSCRIPT, GET_TREAT_REMEDY_ID_LIST, GO_TO_CONSULTATION_STEP, GO_TO_CONSULTATION_STEP_BLOCKER, MAKE_MOVE, MAKE_MOVE_BLOCKER, TREAT, TREAT_BLOCKER } from './consultation'
import { DEEP_FREEZE } from './deep-freeze'
import type { Consultation, GameState, Patient } from './game-state'
import { NEW_GAME } from './game-state'
import { MOVE_BY_ID } from './move'
import { FIND_RETURN_HOUR } from './booking'

const START = NEW_GAME()
const ADA: Patient = { id: 'patient-1', sex: 'female', firstName: 'Ada', age: 34, bPregnant: false, bDaisyAllergy: false, modelId: 'knight', tintHue: 200, ailmentId: 'sore-throat' }
const BEN: Patient = { id: 'patient-2', sex: 'male', firstName: 'Ben', age: 40, bPregnant: false, bDaisyAllergy: true, modelId: 'rogue', tintHue: 20, ailmentId: 'mild-stress' }
// Ada and Ben, their Appointments both at START.now
const ARRIVING = DEEP_FREEZE<GameState>({
  ...START,
  seed: 1,
  patientList: [ADA, BEN],
  appointmentList: [{ patientId: 'patient-1', at: START.now, bArrived: false, bEmergency: false }, { patientId: 'patient-2', at: START.now, bArrived: false, bEmergency: false }],
})
// Ada on the Talk step, having said she coughs and been asked about sneezing; Ben on the Diagnose step
const ADA_TALKING: Consultation = { patientId: 'patient-1', complaintIdList: ['cough'], moveIdList: ['sneezing'], diagnosisId: null, treatmentId: null, step: 'talk' }
const BEN_DIAGNOSING: Consultation = { patientId: 'patient-2', complaintIdList: ['headache'], moveIdList: [], diagnosisId: null, treatmentId: null, step: 'diagnose' }
const WAITING = DEEP_FREEZE<GameState>({ ...START, patientList: [ADA, BEN], consultationList: [ADA_TALKING, BEN_DIAGNOSING] })

describe('ADVANCE: Consultations', () => {
  it('opens each arriving Patient\'s Consultation on the Talk step, no Move used, nothing named', () => {
    const { consultationList } = ADVANCE({ state: ARRIVING, now: START.now })

    expect(consultationList.map(({ complaintIdList, ...rest }) => rest)).toEqual([
      { patientId: 'patient-1', moveIdList: [], diagnosisId: null, treatmentId: null, step: 'talk' },
      { patientId: 'patient-2', moveIdList: [], diagnosisId: null, treatmentId: null, step: 'talk' },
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

// Cleo, 30, with Mild stress, diagnosed with Trouble sleeping, on the Treat step; 2 Lemon balm and 1 Peppermint infusions in Stock
const CLEO: Patient = { id: 'patient-3', sex: 'female', firstName: 'Cleo', age: 30, bPregnant: false, bDaisyAllergy: false, modelId: 'rogue', tintHue: 90, ailmentId: 'mild-stress' }
const CLEO_TREATING: Consultation = { patientId: 'patient-3', complaintIdList: ['headache'], moveIdList: [], diagnosisId: 'trouble-sleeping', treatmentId: null, step: 'treat' }
const TREATING = DEEP_FREEZE<GameState>({
  ...START,
  stock: { 'lemon-balm-infusion': 2, 'peppermint-infusion': 1 },
  patientList: [ADA, BEN, CLEO],
  appointmentList: [{ patientId: 'patient-3', at: START.now, bArrived: true, bEmergency: false }],
  consultationList: [CLEO_TREATING],
})

describe('TREAT', () => {
  it('gives one unit of the Remedy and moves on to the Outcome', () => {
    const state = DEEP_FREEZE<GameState>(TREAT({ state: TREATING, patientId: 'patient-3', treatmentId: 'lemon-balm-infusion' }))

    expect([state.stock, state.consultationList]).toEqual([
      { 'lemon-balm-infusion': 1, 'peppermint-infusion': 1 },
      [{ ...CLEO_TREATING, treatmentId: 'lemon-balm-infusion', step: 'outcome' }],
    ])
  })

  it('uses up the unit whatever the Outcome', () => {
    // used for Chesty cough only: wrong for Mild stress
    const state = DEEP_FREEZE<GameState>({ ...TREATING, stock: { 'thyme-infusion': 1 } })

    expect(TREAT({ state, patientId: 'patient-3', treatmentId: 'thyme-infusion' }).stock).toEqual({ 'thyme-infusion': 0 })
  })

  it('is blocked for a Patient not waiting, off the Treat step, an unknown Remedy or one not in Stock, with the reason, changing nothing', () => {
    const inputList = [
      { state: TREATING, patientId: 'patient-1', treatmentId: 'lemon-balm-infusion' },
      { state: WAITING, patientId: 'patient-2', treatmentId: 'lemon-balm-infusion' },
      { state: TREATING, patientId: 'patient-3', treatmentId: 'breathing-exercise' },
      { state: TREATING, patientId: 'patient-3', treatmentId: 'sage-infusion' },
    ]

    expect(inputList.map(input => [TREAT_BLOCKER(input), TREAT(input) === input.state])).toEqual([
      ['No such waiting Patient', true],
      ['Not on the Treat step', true],
      ['Unknown', true],
      ['None in Stock', true],
    ])
  })
})

describe('GET_RESULT_CARD', () => {
  it('gives the spec\'s example: Mild stress, diagnosed as Trouble sleeping, given Lemon balm infusion, is right, Pharmacy +2 and Psychology −4', () => {
    const state = DEEP_FREEZE<GameState>(TREAT({ state: TREATING, patientId: 'patient-3', treatmentId: 'lemon-balm-infusion' }))

    expect(GET_RESULT_CARD({ state, patientId: 'patient-3' })).toEqual({
      outcome: 'right',
      coins: 8,
      ailmentId: 'mild-stress',
      diagnosisId: 'trouble-sleeping',
      bRightDiagnosis: false,
      treatmentId: 'lemon-balm-infusion',
      changeList: [{ speciality: 'pharmacy', knowledge: 1, reputation: 2 }, { speciality: 'psychology', knowledge: 1, reputation: -4 }],
    })
  })

  it('is null before the Outcome', () => {
    expect(GET_RESULT_CARD({ state: TREATING, patientId: 'patient-3' })).toBeNull()
  })
})

// the Outcome of giving this Remedy to Cleo, changed by these traits or Ailment
function OUTCOME_OF (_: { change: Partial<Patient>, treatmentId: string }): string | undefined {
  const state = DEEP_FREEZE<GameState>({ ...TREATING, stock: { [_.treatmentId]: 1 }, patientList: [{ ...CLEO, ..._.change }] })
  return GET_RESULT_CARD({ state: DEEP_FREEZE<GameState>(TREAT({ state, patientId: 'patient-3', treatmentId: _.treatmentId })), patientId: 'patient-3' })?.outcome
}

describe('the Outcome', () => {
  it('is right for a Remedy used for the true Ailment, partial for one used for another sharing a Symptom with it, wrong otherwise', () => {
    expect([
      OUTCOME_OF({ change: {}, treatmentId: 'lemon-balm-infusion' }),
      // Indigestion shares Tummy ache with Mild stress
      OUTCOME_OF({ change: {}, treatmentId: 'peppermint-infusion' }),
      // Chesty cough shares none
      OUTCOME_OF({ change: {}, treatmentId: 'thyme-infusion' }),
    ]).toEqual(['right', 'partial', 'wrong'])
  })

  it('is wrong when a Caution applies: under the Remedy\'s age, pregnant against a pregnancy Caution, allergic to daisies against a daisy-family one', () => {
    expect([
      OUTCOME_OF({ change: { age: 11 }, treatmentId: 'lemon-balm-infusion' }),
      OUTCOME_OF({ change: { age: 12 }, treatmentId: 'lemon-balm-infusion' }),
      OUTCOME_OF({ change: { bPregnant: true }, treatmentId: 'valerian-infusion' }),
      OUTCOME_OF({ change: { bPregnant: true }, treatmentId: 'lemon-balm-infusion' }),
      OUTCOME_OF({ change: { ailmentId: 'sore-throat', bDaisyAllergy: true }, treatmentId: 'chamomile-infusion' }),
      OUTCOME_OF({ change: { ailmentId: 'sore-throat' }, treatmentId: 'chamomile-infusion' }),
      // partial without the Caution
      OUTCOME_OF({ change: { bPregnant: true }, treatmentId: 'fennel-infusion' }),
    ]).toEqual(['wrong', 'right', 'wrong', 'right', 'wrong', 'right', 'wrong'])
  })
})

describe('TREAT: Knowledge and Reputation', () => {
  it('moves them at once, Reputation clamped to 0–100, and pays nothing yet', () => {
    const state = DEEP_FREEZE<GameState>({ ...TREATING, knowledge: { ...START.knowledge, pharmacy: 3, psychology: 1 }, reputation: { pharmacy: 99, medicine: 50, psychology: 2 } })
    const treated = TREAT({ state, patientId: 'patient-3', treatmentId: 'lemon-balm-infusion' })

    expect([treated.knowledge, treated.reputation, treated.coins]).toEqual([
      { alchemy: 0, pharmacy: 4, medicine: 0, psychology: 2 },
      { pharmacy: 100, medicine: 50, psychology: 0 },
      30,
    ])
  })

  it('moves the true Ailment\'s Speciality: Knowledge +2 and Reputation +2 for a right Diagnosis; a partial Remedy leaves Pharmacy\'s Reputation', () => {
    const state = DEEP_FREEZE<GameState>({
      ...TREATING,
      stock: { 'lavender-infusion': 1 },
      reputation: { pharmacy: 20, medicine: 20, psychology: 20 },
      patientList: [{ ...CLEO, ailmentId: 'indigestion' }],
      consultationList: [{ ...CLEO_TREATING, diagnosisId: 'indigestion' }],
    })
    // used for Mild stress, which shares Tummy ache with Indigestion: partial
    const treated = TREAT({ state, patientId: 'patient-3', treatmentId: 'lavender-infusion' })

    expect([treated.knowledge, treated.reputation]).toEqual([{ alchemy: 0, pharmacy: 1, medicine: 2, psychology: 0 }, { pharmacy: 20, medicine: 22, psychology: 20 }])
  })
})

// the Coins Cleo, changed by this Ailment, pays on leaving after this Remedy, at an Emergency or not
function PAY_OF (_: { ailmentId: string, treatmentId: string, bEmergency: boolean }): number {
  const state = DEEP_FREEZE<GameState>({
    ...TREATING,
    stock: { [_.treatmentId]: 1 },
    patientList: [{ ...CLEO, ailmentId: _.ailmentId }],
    appointmentList: [{ patientId: 'patient-3', at: START.now, bArrived: true, bEmergency: _.bEmergency }],
  })
  return END_CONSULTATION({ state: DEEP_FREEZE<GameState>(TREAT({ state, patientId: 'patient-3', treatmentId: _.treatmentId })), patientId: 'patient-3', now: START.now }).coins - START.coins
}

describe('END_CONSULTATION', () => {
  it('lets the Patient leave, "Done" on the result card: they stop waiting', () => {
    const state = DEEP_FREEZE<GameState>(TREAT({ state: DEEP_FREEZE<GameState>({ ...TREATING, consultationList: [ADA_TALKING, CLEO_TREATING] }), patientId: 'patient-3', treatmentId: 'lemon-balm-infusion' }))

    expect(END_CONSULTATION({ state, patientId: 'patient-3', now: START.now }).consultationList).toEqual([ADA_TALKING])
  })

  it('pays the true Ailment\'s price, Medicine 10 and Psychology 8, in full, half or nothing by Outcome, and double for an Emergency', () => {
    expect([
      PAY_OF({ ailmentId: 'mild-stress', treatmentId: 'lemon-balm-infusion', bEmergency: false }),
      PAY_OF({ ailmentId: 'mild-stress', treatmentId: 'peppermint-infusion', bEmergency: false }),
      PAY_OF({ ailmentId: 'mild-stress', treatmentId: 'thyme-infusion', bEmergency: false }),
      PAY_OF({ ailmentId: 'sore-throat', treatmentId: 'chamomile-infusion', bEmergency: false }),
      // used for Common cold, which shares Cough with Sore throat
      PAY_OF({ ailmentId: 'sore-throat', treatmentId: 'elderflower-infusion', bEmergency: false }),
      PAY_OF({ ailmentId: 'minor-cuts-and-grazes', treatmentId: 'calendula-infusion', bEmergency: true }),
      PAY_OF({ ailmentId: 'mild-stress', treatmentId: 'peppermint-infusion', bEmergency: true }),
    ]).toEqual([8, 4, 0, 10, 5, 20, 8])
  })

  it('is blocked for a Patient not waiting or not on the Outcome step, with the reason, changing nothing', () => {
    const inputList = [
      { state: TREATING, patientId: 'patient-1', now: START.now },
      { state: TREATING, patientId: 'patient-3', now: START.now },
    ]

    expect(inputList.map(input => [END_CONSULTATION_BLOCKER(input), END_CONSULTATION(input) === TREATING])).toEqual([
      ['No such waiting Patient', true],
      ['Not on the Outcome step', true],
    ])
  })
})

// Cleo on the Treat step on Friday 2027-01-01 08:00, Ada booked on Monday at 09:00
const OPEN_HOURS = { ...START.openingHours, fri: [9, 10], mon: [9, 10] }
const BEFORE_RETURN = DEEP_FREEZE<GameState>({
  ...TREATING,
  openingHours: OPEN_HOURS,
  appointmentList: [...TREATING.appointmentList, { patientId: 'patient-1', at: Date.UTC(2027, 0, 4, 9), bArrived: false, bEmergency: false }],
})

// when Cleo comes back with these Opening hours, if she does: told to come back later, then Done
function RETURN_AT (v: GameState['openingHours']): number | undefined {
  const later = DEEP_FREEZE<GameState>(COME_BACK_LATER({ state: DEEP_FREEZE<GameState>({ ...BEFORE_RETURN, openingHours: v }), patientId: 'patient-3' }))
  const state = END_CONSULTATION({ state: later, patientId: 'patient-3', now: START.now })
  return state.appointmentList.find(appointment => appointment.patientId === 'patient-3' && !appointment.bArrived)?.at
}

describe('COME_BACK_LATER', () => {
  it('moves on to its card, using nothing, moving no Coins, Knowledge or Reputation, with no Outcome', () => {
    const state = COME_BACK_LATER({ state: BEFORE_RETURN, patientId: 'patient-3' })

    expect([state, GET_RESULT_CARD({ state, patientId: 'patient-3' })]).toEqual([{ ...BEFORE_RETURN, consultationList: [{ ...CLEO_TREATING, step: 'outcome' }] }, null])
  })

  it('then on Done lets the Patient leave, keeping their Ailment, and books their return, the hour its card shows', () => {
    const later = DEEP_FREEZE<GameState>(COME_BACK_LATER({ state: BEFORE_RETURN, patientId: 'patient-3' }))
    const returnAt = Date.UTC(2027, 0, 4, 10)

    expect([FIND_RETURN_HOUR({ state: later, now: START.now }), END_CONSULTATION({ state: later, patientId: 'patient-3', now: START.now })]).toEqual([
      returnAt,
      { ...BEFORE_RETURN, appointmentList: [...BEFORE_RETURN.appointmentList, { patientId: 'patient-3', at: returnAt, bArrived: false, bEmergency: false }], consultationList: [] },
    ])
  })

  it('books the return at the first free open hour from the next game day, within 7 days; with none, there is no return', () => {
    expect([
      RETURN_AT(OPEN_HOURS),
      RETURN_AT({ ...OPEN_HOURS, sun: [23] }),
      // Friday 2027-01-08 at 07:00 is within 7 days, at 09:00 it is not
      RETURN_AT({ ...START.openingHours, fri: [7, 9] }),
      RETURN_AT({ ...START.openingHours, fri: [9] }),
    ]).toEqual([Date.UTC(2027, 0, 4, 10), Date.UTC(2027, 0, 3, 23), Date.UTC(2027, 0, 8, 7), undefined])
  })

  it('is blocked for a Patient not waiting or not on the Treat step, with the reason, changing nothing', () => {
    const inputList = [
      { state: WAITING, patientId: 'patient-3' },
      { state: WAITING, patientId: 'patient-2' },
    ]

    expect(inputList.map(input => [COME_BACK_LATER_BLOCKER(input), COME_BACK_LATER(input) === WAITING])).toEqual([
      ['No such waiting Patient', true],
      ['Not on the Treat step', true],
    ])
  })
})

describe('GET_TREAT_REMEDY_ID_LIST', () => {
  it('lists the Remedies in Stock, those used for the Diagnosis first, each group in content order', () => {
    const state = DEEP_FREEZE<GameState>({ ...TREATING, stock: { 'peppermint-infusion': 1, 'lavender-infusion': 1, 'thyme-infusion': 0, chamomile: 2, 'lemon-balm-infusion': 2 } })

    expect(GET_TREAT_REMEDY_ID_LIST({ state, patientId: 'patient-3' })).toEqual(['lemon-balm-infusion', 'lavender-infusion', 'peppermint-infusion'])
  })
})

describe('GET_TRANSCRIPT: the Treatment', () => {
  it('ends with the Treatment as a note, after the Diagnosis', () => {
    const state = DEEP_FREEZE<GameState>(TREAT({ state: TREATING, patientId: 'patient-3', treatmentId: 'lemon-balm-infusion' }))

    expect(GET_TRANSCRIPT({ state, patientId: 'patient-3' }).slice(-2)).toEqual([
      { who: 'note', kind: null, text: 'Diagnosis: Trouble sleeping' },
      { who: 'note', kind: null, text: 'Treatment: Lemon balm infusion' },
    ])
  })
})
