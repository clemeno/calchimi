import type { getRandomValuesFnType } from 'cme-utils'
import { GET_RANDOM_INT_BETWEEN, IS_SET } from 'cme-utils'
import { AILMENT_BY_ID } from './ailment'
import type { GameState, Patient, PatientModelId, Sex } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import { RECIPE_LIST } from './process'
import { DOES_A_CAUTION_APPLY, REMEDY_BY_ID, TECHNIQUE_BY_ID } from './treatment'

// the Patient generator (spec #19, The Patient generator; Reputation and who comes)

// the traits Cautions read
type PatientTraits = Pick<Patient, 'age' | 'bPregnant' | 'bDaisyAllergy'>

const PATIENT_MODEL_ID_LIST: PatientModelId[] = ['barbarian', 'knight', 'rogue', 'rogue-hooded']

const FIRST_NAME_LIST_BY_SEX: Record<Sex, string[]> = {
  female: ['Ada', 'Alice', 'Chloé', 'Elena', 'Grace', 'Inès', 'Lena', 'Nora', 'Priya', 'Rosa', 'Una', 'Yasmin'],
  male: ['Amir', 'Ben', 'Daniel', 'Farid', 'Hugo', 'Jonas', 'Kenji', 'Malik', 'Oscar', 'Samuel', 'Tomás', 'Victor'],
}
const MIN_AGE = 6
const MAX_AGE = 80
// the ages pregnancy can apply to, for women only, and its odds: 1 in 5
const MIN_PREGNANCY_AGE = 18
const MAX_PREGNANCY_AGE = 45
const PREGNANCY_ODDS = 5
// a daisy-family allergy for 1 Patient in 10
const DAISY_ALLERGY_ODDS = 10
// an Ailment's weight is its Speciality's Reputation plus this, so every allowed Ailment can come at Reputation 0
const BASE_AILMENT_WEIGHT = 10
// a Psychology Patient's Strain starts at 1 to this, and never goes above it
export const MAX_STRAIN = 3

// the Processes from the fresh Resource to this Resource or Remedy, in chain order
function GET_CHAIN_PROCESS_ID_LIST (_: { outputId: string }): string[] {
  const recipe = RECIPE_LIST.find(each => each.outputId === _.outputId)
  return IS_SET(recipe) ? [...GET_CHAIN_PROCESS_ID_LIST({ outputId: recipe.inputId }), recipe.processId] : []
}

/**
 * The right Treatments the PC can give this Patient for their Ailment: the Remedies used for it whose Seed and every Process of their chain
 * are unlocked, with no Caution applying (age, pregnancy, daisy allergy), then the known Techniques used for it.
 * @param _ - The state and the Patient
 * @param _.state - The current state
 * @param _.patient - The Patient's Ailment and the traits Cautions read
 * @returns Remedy and Technique ids, in content order; empty when the PC can't treat them right
 * @example
 * ```typescript
 * GET_RIGHT_TREATMENT_ID_LIST({ state: NEW_GAME(), patient: { ailmentId: 'indigestion', age: 8, bPregnant: false, bDaisyAllergy: false } }) // returns ['peppermint-infusion']
 * ```
 */
export function GET_RIGHT_TREATMENT_ID_LIST (_: { state: GameState, patient: PatientTraits & Pick<Patient, 'ailmentId'> }): string[] {
  const { state, patient } = _
  const remedyIdList = Object.values(REMEDY_BY_ID).filter(IS_SET).filter(remedy =>
    remedy.useList.some(use => use.ailmentIdList.includes(patient.ailmentId)) &&
    GET_LOCK_REASON({ state, kind: 'seed', id: remedy.plantId }) === '' &&
    GET_CHAIN_PROCESS_ID_LIST({ outputId: remedy.id }).every(id => GET_LOCK_REASON({ state, kind: 'process', id }) === '') &&
    !DOES_A_CAUTION_APPLY({ remedy, patient })
  ).map(remedy => remedy.id)
  const techniqueIdList = Object.values(TECHNIQUE_BY_ID).filter(IS_SET)
    .filter(technique => technique.ailmentIdList.includes(patient.ailmentId) && GET_LOCK_REASON({ state, kind: 'technique', id: technique.id }) === '')
    .map(technique => technique.id)

  return [...remedyIdList, ...techniqueIdList]
}

// the Ailments the PC can name and, given these traits, treat right
function GET_ALLOWED_AILMENT_ID_LIST (_: { state: GameState, patient: PatientTraits }): string[] {
  return Object.keys(AILMENT_BY_ID).filter(ailmentId =>
    GET_LOCK_REASON({ state: _.state, kind: 'ailment', id: ailmentId }) === '' && GET_RIGHT_TREATMENT_ID_LIST({ state: _.state, patient: { ..._.patient, ailmentId } }).length > 0
  )
}

/**
 * Re-picks a returning Psychology Patient's Ailment, before each return: one of the Psychology Ailments the PC can name and, given their traits,
 * treat right, with even odds, their weights being equal; never none, Mild stress and Breathing exercise being known from the start.
 * @param _ - The state, the Patient and the generator to draw with
 * @param _.state - The current state: Knowledge for what is allowed
 * @param _.patient - The traits Cautions read
 * @param _.getRandomValues - A seeded generator's `getRandomValues` (SEEDED_RANDOM), whose seed the caller stores
 * @returns An Ailment id
 * @example
 * ```typescript
 * PICK_RETURN_AILMENT_ID({ state: NEW_GAME(), patient, getRandomValues }) // returns 'mild-stress', the only one at the start
 * ```
 */
export function PICK_RETURN_AILMENT_ID (_: { state: GameState, patient: PatientTraits, getRandomValues: getRandomValuesFnType }): string {
  const idList = GET_ALLOWED_AILMENT_ID_LIST(_).filter(id => AILMENT_BY_ID[id]?.speciality === 'psychology')
  return idList[GET_RANDOM_INT_BETWEEN({ a: 0, b: idList.length - 1, getRandomValues: _.getRandomValues })]
}

/**
 * Draws a new Patient: a sex (never shown) picking the first name, an age from 6 to 80 with even odds, a daisy-family allergy 1 time in 10,
 * pregnancy for 1 woman in 5 aged 18–45, a tint, an Ailment among those the PC can name and treat right given these traits,
 * each weighted by its Speciality's Reputation + 10, one of the 4 Patient models, and a Psychology Patient's Strain, 1 to 3 with even odds.
 * @param _ - The state, the new Patient's id and the generator to draw with
 * @param _.state - The current state: Knowledge for what is allowed, Reputation for the weights
 * @param _.id - The new Patient's id
 * @param _.getRandomValues - A seeded generator's `getRandomValues` (SEEDED_RANDOM), whose seed the caller stores
 * @returns The new Patient
 * @example
 * ```typescript
 * GENERATE_PATIENT({ state: NEW_GAME(), id: 'patient-1', getRandomValues: SEEDED_RANDOM({ seed: 1 }).getRandomValues }).ailmentId // returns one of the 4 Ailments named at the start
 * ```
 */
export function GENERATE_PATIENT (_: { state: GameState, id: string, getRandomValues: getRandomValuesFnType }): Patient {
  const { state, getRandomValues } = _
  const sex: Sex = GET_RANDOM_INT_BETWEEN({ a: 0, b: 1, getRandomValues }) === 0 ? 'female' : 'male'
  const firstNameList = FIRST_NAME_LIST_BY_SEX[sex]
  const firstName = firstNameList[GET_RANDOM_INT_BETWEEN({ a: 0, b: firstNameList.length - 1, getRandomValues })]
  const age = GET_RANDOM_INT_BETWEEN({ a: MIN_AGE, b: MAX_AGE, getRandomValues })
  const bPregnant = sex === 'female' && age >= MIN_PREGNANCY_AGE && age <= MAX_PREGNANCY_AGE && GET_RANDOM_INT_BETWEEN({ a: 1, b: PREGNANCY_ODDS, getRandomValues }) === 1
  const bDaisyAllergy = GET_RANDOM_INT_BETWEEN({ a: 1, b: DAISY_ALLERGY_ODDS, getRandomValues }) === 1
  const tintHue = GET_RANDOM_INT_BETWEEN({ a: 0, b: 359, getRandomValues })
  // a raffle, each Ailment holding as many tickets as its weight; never empty, Mild stress and Breathing exercise being known from the start
  const ticketList = GET_ALLOWED_AILMENT_ID_LIST({ state, patient: { age, bPregnant, bDaisyAllergy } }).flatMap(ailmentId => {
    const ailment = AILMENT_BY_ID[ailmentId]
    return IS_SET(ailment) ? Array<string>(state.reputation[ailment.speciality] + BASE_AILMENT_WEIGHT).fill(ailmentId) : []
  })
  const ailmentId = ticketList[GET_RANDOM_INT_BETWEEN({ a: 0, b: ticketList.length - 1, getRandomValues })]
  // drawn last, so each seed still gives the Patient it gave before models came
  const modelId = PATIENT_MODEL_ID_LIST[GET_RANDOM_INT_BETWEEN({ a: 0, b: PATIENT_MODEL_ID_LIST.length - 1, getRandomValues })]
  // after the model, and for Psychology Patients only, so each seed still gives a Medicine Patient the traits it gave before
  const strain = AILMENT_BY_ID[ailmentId]?.speciality === 'psychology' ? GET_RANDOM_INT_BETWEEN({ a: 1, b: MAX_STRAIN, getRandomValues }) : 0

  return { id: _.id, sex, firstName, age, bPregnant, bDaisyAllergy, modelId, tintHue, ailmentId, strain, pastConsultationList: [] }
}

/**
 * Draws an Emergency's Patient: GENERATE_PATIENT's, but with an acute Ailment among those the PC can name and, given their traits, treat right,
 * with even odds; null when none is allowed, and the Emergency doesn't come.
 * @param _ - The state, the new Patient's id and the generator to draw with
 * @param _.state - The current state: Knowledge for what is allowed
 * @param _.id - The new Patient's id
 * @param _.getRandomValues - A seeded generator's `getRandomValues` (SEEDED_RANDOM), whose seed the caller stores
 * @returns The new Patient, or null
 * @example
 * ```typescript
 * GENERATE_EMERGENCY_PATIENT({ state: NEW_GAME(), id: 'patient-1', getRandomValues }) // returns null: no acute Ailment is named at the start
 * ```
 */
export function GENERATE_EMERGENCY_PATIENT (_: { state: GameState, id: string, getRandomValues: getRandomValuesFnType }): Patient | null {
  const patient = GENERATE_PATIENT(_)
  const idList = GET_ALLOWED_AILMENT_ID_LIST({ state: _.state, patient }).filter(id => AILMENT_BY_ID[id]?.bAcute === true)
  // the acute Ailments are all Medicine ones, so no Strain
  return idList.length > 0 ? { ...patient, ailmentId: idList[GET_RANDOM_INT_BETWEEN({ a: 0, b: idList.length - 1, getRandomValues: _.getRandomValues })], strain: 0 } : null
}
