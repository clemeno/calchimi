import type { getRandomValuesFnType } from 'cme-utils'
import { GET_RANDOM_INT_BETWEEN, IS_SET } from 'cme-utils'
import type { Ailment } from './ailment'
import { AILMENT_BY_ID } from './ailment'
import { BOOK_RETURN } from './booking'
import type { Consultation, ConsultationStep, GameState, Patient } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import type { MoveKind } from './move'
import { MOVE_BY_ID } from './move'
import { DOES_A_CAUTION_APPLY, REMEDY_BY_ID } from './treatment'

// the Consultation's rules (spec #19, Consultation rules): the opening complaint, the Moves, the Diagnosis, the Treatment and its Outcome

// one line of the Consultation's chat
export interface TranscriptLine {
  // who says it: the Patient, the PC making a Move, or neither, for the Diagnosis
  who: 'patient' | 'pc' | 'note'
  // the kind of the PC's Move; null on the other lines
  kind: MoveKind | null
  text: string
}

/**
 * Opens a Patient's Consultation as they arrive: the Talk step, no Move used, nothing named, and the opening complaint,
 * 1 or 2 different Ask or Examine Symptoms of their Ailment drawn at random, Examine ones included before Examine unlocks.
 * @param _ - The Patient and the generator to draw with
 * @param _.patientId - The arriving Patient's id
 * @param _.ailmentId - Their true Ailment; an unknown one gives an empty complaint
 * @param _.getRandomValues - A seeded generator's `getRandomValues` (SEEDED_RANDOM), whose seed the caller stores
 * @returns The new Consultation
 * @example
 * ```typescript
 * OPEN_CONSULTATION({ patientId: 'patient-1', ailmentId: 'sunburn', getRandomValues }).complaintIdList // returns, for example, ['peeling-skin']
 * ```
 */
export function OPEN_CONSULTATION (_: { patientId: string, ailmentId: string, getRandomValues: getRandomValuesFnType }): Consultation {
  const { getRandomValues } = _
  // the Symptoms still to draw from: each drawn one leaves it, so the two differ
  const poolList = (AILMENT_BY_ID[_.ailmentId]?.symptomIdList ?? []).filter(id => MOVE_BY_ID[id]?.kind !== 'talk')
  const count = Math.min(poolList.length, GET_RANDOM_INT_BETWEEN({ a: 1, b: 2, getRandomValues }))
  const complaintIdList = Array.from(Array(count).keys(), () => poolList.splice(GET_RANDOM_INT_BETWEEN({ a: 0, b: poolList.length - 1, getRandomValues }), 1)[0])

  return { patientId: _.patientId, complaintIdList, moveIdList: [], diagnosisId: null, treatmentId: null, step: 'talk' }
}

/**
 * The Ailments the PC can name, in content order: those their Knowledge unlocks. The Diagnose step offers them all, ruling none out.
 * @param _ - The state
 * @param _.state - The current state: its Knowledge
 * @returns Ailment ids
 * @example
 * ```typescript
 * GET_NAMEABLE_AILMENT_ID_LIST({ state: NEW_GAME() }) // returns ['indigestion', 'sore-throat', 'common-cold', 'mild-stress']
 * ```
 */
export function GET_NAMEABLE_AILMENT_ID_LIST (_: { state: GameState }): string[] {
  return Object.keys(AILMENT_BY_ID).filter(id => GET_LOCK_REASON({ state: _.state, kind: 'ailment', id }) === '')
}

/**
 * The Moves the PC can use, in content order: a Move shows once its kind is unlocked (Ask from the start, Examine at Medicine 6,
 * Talk at Psychology 2) and an Ailment the PC can name has its Symptom; the trait Moves always show.
 * @param _ - The state
 * @param _.state - The current state: its Knowledge
 * @returns Move ids
 * @example
 * ```typescript
 * GET_SHOWN_MOVE_ID_LIST({ state: NEW_GAME() }).includes('red-throat') // returns false: Examine unlocks at Medicine 6
 * ```
 */
export function GET_SHOWN_MOVE_ID_LIST (_: { state: GameState }): string[] {
  const namedSymptomIdSet = new Set(GET_NAMEABLE_AILMENT_ID_LIST(_).flatMap(id => AILMENT_BY_ID[id]?.symptomIdList ?? []))

  return Object.values(MOVE_BY_ID).filter(IS_SET)
    .filter(move => GET_LOCK_REASON({ state: _.state, kind: 'move', id: move.kind }) === '' && (IS_SET(move.trait) || namedSymptomIdSet.has(move.id)))
    .map(move => move.id)
}

const MAX_REPUTATION = 100

// where each step's button goes: on to Diagnose, back to the Moves, back to change the Diagnosis; naming one goes on to Treat (DIAGNOSE)
const STEP_BUTTON_TARGET: Partial<Record<ConsultationStep, ConsultationStep>> = { talk: 'diagnose', diagnose: 'talk', treat: 'diagnose' }

// that Patient's Consultation, if they wait
function FIND_CONSULTATION (_: { state: GameState, patientId: string }): Consultation | undefined {
  return _.state.consultationList.find(each => each.patientId === _.patientId)
}

// the state with that Patient's Consultation changed
function CHANGE_CONSULTATION (_: { state: GameState, patientId: string, change: Partial<Consultation> }): GameState {
  return { ..._.state, consultationList: _.state.consultationList.map(each => each.patientId === _.patientId ? { ...each, ..._.change } : each) }
}

/**
 * Why the PC can't make this Move with this Patient.
 * @param _ - The state, the Patient and the Move
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @param _.moveId - The Move's id
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * MAKE_MOVE_BLOCKER({ state, patientId: 'patient-1', moveId: 'cough' }) // returns 'Already used' the second time
 * ```
 */
export function MAKE_MOVE_BLOCKER (_: { state: GameState, patientId: string, moveId: string }): string {
  const consultation = FIND_CONSULTATION(_)
  return !IS_SET(consultation)
    ? 'No such waiting Patient'
    : consultation.step !== 'talk'
      ? 'Not on the Talk step'
      : !GET_SHOWN_MOVE_ID_LIST(_).includes(_.moveId) ? 'Not available' : consultation.moveIdList.includes(_.moveId) ? 'Already used' : ''
}

/**
 * Makes a Move with a waiting Patient, on the Talk step: they show its Symptom or say no (GET_TRANSCRIPT). Each Move is used once.
 * @param _ - The state, the Patient and the Move
 * @param _.state - The current state, never mutated
 * @param _.patientId - The waiting Patient's id
 * @param _.moveId - The Move's id, among GET_SHOWN_MOVE_ID_LIST's
 * @returns A new state, or the same state when MAKE_MOVE_BLOCKER gives a reason
 * @example
 * ```typescript
 * MAKE_MOVE({ state, patientId: 'patient-1', moveId: 'cough' }).consultationList[0].moveIdList // returns ['cough'] for the first Move
 * ```
 */
export function MAKE_MOVE (_: { state: GameState, patientId: string, moveId: string }): GameState {
  const moveIdList = FIND_CONSULTATION(_)?.moveIdList ?? []
  return MAKE_MOVE_BLOCKER(_) === '' ? CHANGE_CONSULTATION({ ..._, change: { moveIdList: [...moveIdList, _.moveId] } }) : _.state
}

/**
 * A waiting Patient's Consultation as a chat: the opening complaint in their words, then each Move with their answer, the Symptom's line
 * if their Ailment has it and its "no" line otherwise (a trait Move answers from their traits), then the Diagnosis and the Treatment.
 * @param _ - The state and the Patient
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @returns The lines, oldest first; empty for a Patient not waiting
 * @example
 * ```typescript
 * GET_TRANSCRIPT({ state, patientId: 'patient-1' })[0] // returns, for example, { who: 'patient', kind: null, text: 'It hurts when I swallow.' }
 * ```
 */
export function GET_TRANSCRIPT (_: { state: GameState, patientId: string }): TranscriptLine[] {
  const consultation = FIND_CONSULTATION(_)
  const patient = _.state.patientList.find(each => each.id === _.patientId)
  const symptomIdList = AILMENT_BY_ID[patient?.ailmentId ?? '']?.symptomIdList ?? []
  const complaintList = (consultation?.complaintIdList ?? []).map(id => MOVE_BY_ID[id]).filter(IS_SET)
    .map((move): TranscriptLine => ({ who: 'patient', kind: null, text: move.line }))
  const moveLineList = (consultation?.moveIdList ?? []).map(id => MOVE_BY_ID[id]).filter(IS_SET).flatMap((move): TranscriptLine[] => {
    const bShown = IS_SET(move.trait) ? patient?.[move.trait] === true : symptomIdList.includes(move.id)
    return [{ who: 'pc', kind: move.kind, text: move.name }, { who: 'patient', kind: null, text: bShown ? move.line : move.noLine }]
  })
  const diagnosisName = AILMENT_BY_ID[consultation?.diagnosisId ?? '']?.name
  const treatmentName = REMEDY_BY_ID[consultation?.treatmentId ?? '']?.name
  const noteList: TranscriptLine[] = [
    ...IS_SET(diagnosisName) ? [{ who: 'note' as const, kind: null, text: `Diagnosis: ${diagnosisName}` }] : [],
    ...IS_SET(treatmentName) ? [{ who: 'note' as const, kind: null, text: `Treatment: ${treatmentName}` }] : [],
  ]

  return [...complaintList, ...moveLineList, ...noteList]
}

/**
 * Why the PC can't name this Ailment for this Patient.
 * @param _ - The state, the Patient and the Ailment
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @param _.ailmentId - The Ailment's id
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * DIAGNOSE_BLOCKER({ state, patientId: 'patient-1', ailmentId: 'chesty-cough' }) // returns 'Needs Medicine Knowledge 14' at the start
 * ```
 */
export function DIAGNOSE_BLOCKER (_: { state: GameState, patientId: string, ailmentId: string }): string {
  const consultation = FIND_CONSULTATION(_)
  return !IS_SET(consultation)
    ? 'No such waiting Patient'
    : consultation.step !== 'diagnose' ? 'Not on the Diagnose step' : GET_LOCK_REASON({ state: _.state, kind: 'ailment', id: _.ailmentId })
}

/**
 * Names one Ailment the PC can name as the Patient's Diagnosis, on the Diagnose step, and moves on to the Treat step.
 * The game never rules an Ailment out nor hints at the true one; going back from the Treat step and naming again replaces the Diagnosis.
 * @param _ - The state, the Patient and the Ailment
 * @param _.state - The current state, never mutated
 * @param _.patientId - The waiting Patient's id
 * @param _.ailmentId - The Ailment's id
 * @returns A new state, or the same state when DIAGNOSE_BLOCKER gives a reason
 * @example
 * ```typescript
 * DIAGNOSE({ state, patientId: 'patient-1', ailmentId: 'indigestion' }).consultationList[0].step // returns 'treat'
 * ```
 */
export function DIAGNOSE (_: { state: GameState, patientId: string, ailmentId: string }): GameState {
  return DIAGNOSE_BLOCKER(_) === '' ? CHANGE_CONSULTATION({ ..._, change: { diagnosisId: _.ailmentId, step: 'treat' } }) : _.state
}

/**
 * Why the Consultation can't go to this step from its own.
 * @param _ - The state, the Patient and the step
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @param _.step - The step to go to
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * GO_TO_CONSULTATION_STEP_BLOCKER({ state, patientId: 'patient-1', step: 'treat' }) // returns 'Not from this step' on the Talk step
 * ```
 */
export function GO_TO_CONSULTATION_STEP_BLOCKER (_: { state: GameState, patientId: string, step: ConsultationStep }): string {
  const consultation = FIND_CONSULTATION(_)
  return !IS_SET(consultation) ? 'No such waiting Patient' : STEP_BUTTON_TARGET[consultation.step] === _.step ? '' : 'Not from this step'
}

/**
 * Moves a Consultation between its steps: "Diagnose" from Talk, "Back to Moves" from Diagnose, "Change Diagnosis" from Treat.
 * The Moves used stay; back on Talk, the Diagnosis is withdrawn, so the chat never shows a Move after it.
 * @param _ - The state, the Patient and the step
 * @param _.state - The current state, never mutated
 * @param _.patientId - The waiting Patient's id
 * @param _.step - The step to go to
 * @returns A new state, or the same state when GO_TO_CONSULTATION_STEP_BLOCKER gives a reason
 * @example
 * ```typescript
 * GO_TO_CONSULTATION_STEP({ state, patientId: 'patient-1', step: 'diagnose' }).consultationList[0].step // returns 'diagnose'
 * ```
 */
export function GO_TO_CONSULTATION_STEP (_: { state: GameState, patientId: string, step: ConsultationStep }): GameState {
  const change = _.step === 'talk' ? { step: _.step, diagnosisId: null } : { step: _.step }
  return GO_TO_CONSULTATION_STEP_BLOCKER(_) === '' ? CHANGE_CONSULTATION({ ..._, change }) : _.state
}

// the Ailments a Remedy is traditionally used for, all ways taken
function GET_USED_FOR_ID_LIST (v: string): string[] {
  return REMEDY_BY_ID[v]?.useList.flatMap(use => use.ailmentIdList) ?? []
}

/**
 * The Remedies the Treat step offers: those in Stock, the ones used for the Diagnosis first, each group in content order.
 * The game never cross-checks Cautions for the player.
 * @param _ - The state and the Patient
 * @param _.state - The current state: its Stock
 * @param _.patientId - The waiting Patient's id, for their Diagnosis
 * @returns Remedy ids
 * @example
 * ```typescript
 * GET_TREAT_REMEDY_ID_LIST({ state, patientId: 'patient-1' }) // returns ['lemon-balm-infusion', 'peppermint-infusion'] for Trouble sleeping
 * ```
 */
export function GET_TREAT_REMEDY_ID_LIST (_: { state: GameState, patientId: string }): string[] {
  const diagnosisId = FIND_CONSULTATION(_)?.diagnosisId ?? ''
  const inStockIdList = Object.keys(REMEDY_BY_ID).filter(id => (_.state.stock[id] ?? 0) > 0)
  const usedForList = inStockIdList.filter(id => GET_USED_FOR_ID_LIST(id).includes(diagnosisId))

  return [...usedForList, ...inStockIdList.filter(id => !usedForList.includes(id))]
}

/**
 * Why the PC can't give this Remedy to this Patient.
 * @param _ - The state, the Patient and the Remedy
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @param _.treatmentId - The Remedy's id
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * TREAT_BLOCKER({ state, patientId: 'patient-1', treatmentId: 'sage-infusion' }) // returns 'None in Stock' with no Sage infusion
 * ```
 */
export function TREAT_BLOCKER (_: { state: GameState, patientId: string, treatmentId: string }): string {
  const consultation = FIND_CONSULTATION(_)
  return !IS_SET(consultation)
    ? 'No such waiting Patient'
    : consultation.step !== 'treat'
      ? 'Not on the Treat step'
      : !IS_SET(REMEDY_BY_ID[_.treatmentId]) ? 'Unknown' : (_.state.stock[_.treatmentId] ?? 0) < 1 ? 'None in Stock' : ''
}

/**
 * Gives a waiting Patient one Remedy unit from Stock, on the Treat step, used up whatever the Outcome, and moves on to the result card:
 * Knowledge and Reputation move at once (GET_RESULT_CARD), Reputation clamped to 0–100; the Patient pays on leaving (END_CONSULTATION).
 * @param _ - The state, the Patient and the Remedy
 * @param _.state - The current state, never mutated
 * @param _.patientId - The waiting Patient's id
 * @param _.treatmentId - The Remedy's id
 * @returns A new state, or the same state when TREAT_BLOCKER gives a reason
 * @example
 * ```typescript
 * TREAT({ state, patientId: 'patient-1', treatmentId: 'lemon-balm-infusion' }).consultationList[0].step // returns 'outcome'
 * ```
 */
export function TREAT (_: { state: GameState, patientId: string, treatmentId: string }): GameState {
  const treated = CHANGE_CONSULTATION({ ..._, change: { treatmentId: _.treatmentId, step: 'outcome' } })
  const knowledge = { ...treated.knowledge }
  const reputation = { ...treated.reputation }
  for (const change of GET_RESULT_CARD({ state: treated, patientId: _.patientId })?.changeList ?? []) {
    knowledge[change.speciality] += change.knowledge
    reputation[change.speciality] = Math.min(MAX_REPUTATION, Math.max(0, reputation[change.speciality] + change.reputation))
  }

  return TREAT_BLOCKER(_) === '' ? { ...treated, stock: { ...treated.stock, [_.treatmentId]: (treated.stock[_.treatmentId] ?? 0) - 1 }, knowledge, reputation } : _.state
}

// how the given Treatment works for the Patient (spec #19, Consultation rules)
export type Outcome = 'right' | 'partial' | 'wrong'

// the Specialities with a Reputation
type ReputationSpeciality = keyof GameState['reputation']

// what the result card shows once the Remedy is given
export interface ResultCard {
  outcome: Outcome
  // paid on leaving (END_CONSULTATION): the true Ailment's price in full, half or nothing, doubled for an Emergency
  coins: number
  // the true Ailment
  ailmentId: string
  diagnosisId: string
  // whether the Diagnosis names the true Ailment
  bRightDiagnosis: boolean
  treatmentId: string
  // the Knowledge and Reputation moves, one per Speciality: Pharmacy's for the Remedy, then the true Ailment's for the Diagnosis
  changeList: Array<{ speciality: ReputationSpeciality, knowledge: number, reputation: number }>
}

// by Outcome, a Remedy's Reputation move, and the share of the price paid
const REMEDY_REPUTATION: Record<Outcome, number> = { right: 2, partial: 0, wrong: -4 }
const PAY_SHARE: Record<Outcome, number> = { right: 1, partial: 0.5, wrong: 0 }
const EMERGENCY_PAY_FACTOR = 2

// the Outcome of a Remedy against the Patient's true Ailment: wrong if a Caution applies, else right if used for it,
// partial if used for another sharing a Symptom with it
function GET_OUTCOME (_: { treatmentId: string, patient: Patient }): Outcome {
  const remedy = REMEDY_BY_ID[_.treatmentId]
  const usedForIdList = GET_USED_FOR_ID_LIST(_.treatmentId)
  const symptomIdList = AILMENT_BY_ID[_.patient.ailmentId]?.symptomIdList ?? []
  const bShared = usedForIdList.some(id => AILMENT_BY_ID[id]?.symptomIdList.some(symptomId => symptomIdList.includes(symptomId)) === true)

  return !IS_SET(remedy) || DOES_A_CAUTION_APPLY({ remedy, patient: _.patient }) ? 'wrong' : usedForIdList.includes(_.patient.ailmentId) ? 'right' : bShared ? 'partial' : 'wrong'
}

/**
 * A Patient's result card, once the Remedy is given: the Outcome, the Coins they pay on leaving, the true Ailment, the Diagnosis and the Remedy,
 * and the Knowledge and Reputation moves: Pharmacy +1, and +2, 0 or −4 by Outcome; the true Ailment's Speciality +1, or +2 if the Diagnosis
 * is right, and +2 or −4.
 * @param _ - The state and the Patient
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @returns The card, or null before the Outcome
 * @example
 * ```typescript
 * GET_RESULT_CARD({ state, patientId: 'patient-1' })?.outcome // returns 'right' for Lemon balm infusion against Mild stress
 * ```
 */
export function GET_RESULT_CARD (_: { state: GameState, patientId: string }): ResultCard | null {
  const consultation = FIND_CONSULTATION(_)
  const patient = _.state.patientList.find(each => each.id === _.patientId)
  const ailment = AILMENT_BY_ID[patient?.ailmentId ?? '']
  // this visit's: their last Appointment begun
  const bEmergency = _.state.appointmentList.filter(appointment => appointment.patientId === _.patientId && appointment.bArrived).at(-1)?.bEmergency === true

  return consultation?.step === 'outcome' && IS_SET(patient) && IS_SET(ailment) && IS_SET(consultation.diagnosisId) && IS_SET(consultation.treatmentId)
    ? BUILD_RESULT_CARD({ patient, ailment, diagnosisId: consultation.diagnosisId, treatmentId: consultation.treatmentId, bEmergency })
    : null
}

// the result card of a given Remedy
function BUILD_RESULT_CARD (_: { patient: Patient, ailment: Ailment, diagnosisId: string, treatmentId: string, bEmergency: boolean }): ResultCard {
  const outcome = GET_OUTCOME(_)
  const bRightDiagnosis = _.diagnosisId === _.ailment.id

  return {
    outcome,
    coins: _.ailment.price * PAY_SHARE[outcome] * (_.bEmergency ? EMERGENCY_PAY_FACTOR : 1),
    ailmentId: _.ailment.id,
    diagnosisId: _.diagnosisId,
    bRightDiagnosis,
    treatmentId: _.treatmentId,
    changeList: [
      { speciality: 'pharmacy', knowledge: 1, reputation: REMEDY_REPUTATION[outcome] },
      { speciality: _.ailment.speciality, knowledge: bRightDiagnosis ? 2 : 1, reputation: bRightDiagnosis ? 2 : -4 },
    ],
  }
}

/**
 * Why the Patient can't leave yet.
 * @param _ - The state, the Patient and the time
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @param _.now - The game time, in game milliseconds
 * @returns The reason, or '' when they can
 * @example
 * ```typescript
 * END_CONSULTATION_BLOCKER({ state, patientId: 'patient-1' }) // returns 'Not on the Outcome step' before the Remedy is given
 * ```
 */
export function END_CONSULTATION_BLOCKER (_: { state: GameState, patientId: string, now: number }): string {
  const consultation = FIND_CONSULTATION(_)
  return !IS_SET(consultation) ? 'No such waiting Patient' : consultation.step !== 'outcome' ? 'Not on the Outcome step' : ''
}

/**
 * "Done" on the card: the Patient leaves, no longer waiting. Given a Remedy, they pay the result card's Coins;
 * told to come back later, they book their return (BOOK_RETURN), keeping their Ailment.
 * @param _ - The state, the Patient and the time
 * @param _.state - The current state, never mutated
 * @param _.patientId - The waiting Patient's id
 * @param _.now - The game time, in game milliseconds
 * @returns A new state, or the same state when END_CONSULTATION_BLOCKER gives a reason
 * @example
 * ```typescript
 * END_CONSULTATION({ state, patientId: 'patient-1', now }).coins // returns 38 from 30, after a right Outcome for Mild stress
 * ```
 */
export function END_CONSULTATION (_: { state: GameState, patientId: string, now: number }): GameState {
  // told to come back later: no Remedy given
  const left = IS_SET(FIND_CONSULTATION(_)?.treatmentId) ? _.state : BOOK_RETURN(_)
  const coins = left.coins + (GET_RESULT_CARD(_)?.coins ?? 0)

  return END_CONSULTATION_BLOCKER(_) === '' ? { ...left, coins, consultationList: left.consultationList.filter(each => each.patientId !== _.patientId) } : _.state
}

/**
 * Why the PC can't tell this Patient to come back later.
 * @param _ - The state and the Patient
 * @param _.state - The current state
 * @param _.patientId - The waiting Patient's id
 * @returns The reason, or '' when they can
 * @example
 * ```typescript
 * COME_BACK_LATER_BLOCKER({ state, patientId: 'patient-1' }) // returns 'Not on the Treat step' before the Diagnosis
 * ```
 */
export function COME_BACK_LATER_BLOCKER (_: { state: GameState, patientId: string }): string {
  const consultation = FIND_CONSULTATION(_)
  return !IS_SET(consultation) ? 'No such waiting Patient' : consultation.step !== 'treat' ? 'Not on the Treat step' : ''
}

/**
 * "Come back later" on the Treat step: on to its card, with no Remedy given, so no Outcome (GET_RESULT_CARD is null), and the Ailment
 * not given away, a Medicine Patient keeping theirs. It uses nothing and moves no Coins, Knowledge or Reputation;
 * the return is booked on Done (END_CONSULTATION), so it can't come while the card is open; the card shows its hour (FIND_RETURN_HOUR).
 * @param _ - The state and the Patient
 * @param _.state - The current state, never mutated
 * @param _.patientId - The waiting Patient's id
 * @returns A new state, or the same state when COME_BACK_LATER_BLOCKER gives a reason
 * @example
 * ```typescript
 * COME_BACK_LATER({ state, patientId: 'patient-1' }).consultationList[0].step // returns 'outcome'
 * ```
 */
export function COME_BACK_LATER (_: { state: GameState, patientId: string }): GameState {
  return COME_BACK_LATER_BLOCKER(_) === '' ? CHANGE_CONSULTATION({ ..._, change: { step: 'outcome' } }) : _.state
}
