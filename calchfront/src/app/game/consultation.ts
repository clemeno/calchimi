import type { getRandomValuesFnType } from 'cme-utils'
import { GET_RANDOM_INT_BETWEEN, IS_SET } from 'cme-utils'
import { AILMENT_BY_ID } from './ailment'
import type { Consultation, ConsultationStep, GameState } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import type { MoveKind } from './move'
import { MOVE_BY_ID } from './move'

// the Consultation's rules, steps 1 and 2 (spec #19, Consultation rules): the opening complaint, the Moves and the Diagnosis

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

  return { patientId: _.patientId, complaintIdList, moveIdList: [], diagnosisId: null, step: 'talk' }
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

// where each step's button goes: on to Diagnose, back to the Moves, back to change the Diagnosis; naming one goes on to Treat (DIAGNOSE)
const STEP_BUTTON_TARGET: Record<ConsultationStep, ConsultationStep> = { talk: 'diagnose', diagnose: 'talk', treat: 'diagnose' }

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
 * if their Ailment has it and its "no" line otherwise (a trait Move answers from their traits), then the Diagnosis.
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
  const noteList: TranscriptLine[] = IS_SET(diagnosisName) ? [{ who: 'note', kind: null, text: `Diagnosis: ${diagnosisName}` }] : []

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
