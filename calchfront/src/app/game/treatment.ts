import type { Patient } from './game-state'

// the 13 Remedies and the 4 Techniques (spec #19, Remedies, Techniques and Cautions), as typed constants by stable id

export interface Remedy {
  id: string
  name: string
  // the last step of its chain: this Process on this plant's Resource (RECIPE_LIST)
  plantId: string
  processId: string
  // "Traditionally used for…": the Ailments of each way it is taken
  useList: Array<{ how: string, ailmentIdList: string[] }>
  // given against a Caution, the Remedy is wrong: the youngest age it suits, and the traits it must avoid
  caution: { minAge: number, bPregnancy: boolean, bDaisyAllergy: boolean }
}

export interface Technique {
  id: string
  name: string
  // "Can help with…"
  ailmentIdList: string[]
}

const REMEDY_LIST: Remedy[] = [
  {
    id: 'peppermint-infusion',
    name: 'Peppermint infusion',
    plantId: 'peppermint',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['indigestion'] }],
    caution: { minAge: 4, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'peppermint-oil',
    name: 'Peppermint oil',
    plantId: 'peppermint',
    processId: 'steam-distillation',
    useList: [{ how: 'rubbed on', ailmentIdList: ['tension-headache', 'aching-muscles'] }, { how: 'steam inhalation', ailmentIdList: ['common-cold'] }],
    caution: { minAge: 18, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'chamomile-infusion',
    name: 'Chamomile infusion',
    plantId: 'chamomile',
    processId: 'infusion',
    useList: [
      { how: 'drunk', ailmentIdList: ['indigestion'] },
      { how: 'steam inhalation', ailmentIdList: ['common-cold'] },
      { how: 'rinse', ailmentIdList: ['sore-throat'] },
      { how: 'compress', ailmentIdList: ['sunburn', 'minor-cuts-and-grazes'] },
    ],
    caution: { minAge: 12, bPregnancy: false, bDaisyAllergy: true },
  },
  {
    id: 'lemon-balm-infusion',
    name: 'Lemon balm infusion',
    plantId: 'lemon-balm',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['mild-stress', 'trouble-sleeping', 'indigestion'] }],
    caution: { minAge: 12, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'lavender-infusion',
    name: 'Lavender infusion',
    plantId: 'lavender',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['mild-stress', 'trouble-sleeping'] }],
    caution: { minAge: 12, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'thyme-infusion',
    name: 'Thyme infusion',
    plantId: 'thyme',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['chesty-cough'] }],
    caution: { minAge: 12, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'sage-infusion',
    name: 'Sage infusion',
    plantId: 'sage',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['indigestion'] }, { how: 'gargle', ailmentIdList: ['sore-throat'] }, { how: 'compress', ailmentIdList: ['sunburn'] }],
    caution: { minAge: 18, bPregnancy: true, bDaisyAllergy: false },
  },
  {
    id: 'calendula-infusion',
    name: 'Calendula infusion',
    plantId: 'calendula',
    processId: 'infusion',
    useList: [{ how: 'compress', ailmentIdList: ['sunburn', 'minor-cuts-and-grazes'] }],
    caution: { minAge: 6, bPregnancy: false, bDaisyAllergy: true },
  },
  {
    id: 'fennel-infusion',
    name: 'Fennel infusion',
    plantId: 'fennel',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['indigestion', 'chesty-cough'] }],
    caution: { minAge: 4, bPregnancy: true, bDaisyAllergy: false },
  },
  {
    id: 'valerian-infusion',
    name: 'Valerian infusion',
    plantId: 'valerian',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['mild-stress', 'trouble-sleeping'] }],
    caution: { minAge: 12, bPregnancy: true, bDaisyAllergy: false },
  },
  {
    id: 'marshmallow-macerate',
    name: 'Marshmallow macerate',
    plantId: 'marshmallow',
    processId: 'cold-maceration',
    useList: [{ how: 'held in the mouth', ailmentIdList: ['dry-cough'] }],
    caution: { minAge: 3, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'elderflower-infusion',
    name: 'Elderflower infusion',
    plantId: 'elder',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['common-cold'] }],
    caution: { minAge: 12, bPregnancy: false, bDaisyAllergy: false },
  },
  {
    id: 'rosemary-infusion',
    name: 'Rosemary infusion',
    plantId: 'rosemary',
    processId: 'infusion',
    useList: [{ how: 'drunk', ailmentIdList: ['indigestion'] }, { how: 'bath', ailmentIdList: ['aching-muscles'] }],
    caution: { minAge: 12, bPregnancy: true, bDaisyAllergy: false },
  },
]

export const REMEDY_BY_ID: Readonly<Partial<Record<string, Remedy>>> = Object.fromEntries(REMEDY_LIST.map(v => [v.id, v]))

export const TECHNIQUE_BY_ID: Readonly<Partial<Record<string, Technique>>> = Object.fromEntries(([
  { id: 'breathing-exercise', name: 'Breathing exercise', ailmentIdList: ['mild-stress', 'worry'] },
  { id: 'breaking-tasks-into-chunks', name: 'Breaking tasks into chunks', ailmentIdList: ['mild-stress'] },
  { id: 'worry-time', name: 'Worry time', ailmentIdList: ['worry'] },
  { id: 'sleep-routine', name: 'Sleep routine', ailmentIdList: ['trouble-sleeping'] },
] satisfies Technique[]).map(v => [v.id, v]))

/**
 * Whether one of the Remedy's Cautions applies to the Patient: under its age, pregnant against a pregnancy Caution,
 * or allergic to daisies against a daisy-family one. Given against a Caution, a Remedy is wrong.
 * @param _ - The Remedy and the Patient's traits
 * @param _.remedy - The Remedy
 * @param _.patient - The Patient's age, pregnancy and daisy-family allergy
 * @returns true when one applies
 * @example
 * ```typescript
 * DOES_A_CAUTION_APPLY({ remedy: REMEDY_BY_ID['sage-infusion'], patient: { age: 30, bPregnant: true, bDaisyAllergy: false } }) // returns true
 * ```
 */
export function DOES_A_CAUTION_APPLY (_: { remedy: Remedy, patient: Pick<Patient, 'age' | 'bPregnant' | 'bDaisyAllergy'> }): boolean {
  const { caution } = _.remedy
  return _.patient.age < caution.minAge || (caution.bPregnancy && _.patient.bPregnant) || (caution.bDaisyAllergy && _.patient.bDaisyAllergy)
}

/**
 * A Treatment's name: a Remedy's or a Technique's.
 * @param v - Its id
 * @returns Its name, or the id itself when unknown
 * @example
 * ```typescript
 * GET_TREATMENT_NAME('breathing-exercise') // returns 'Breathing exercise'
 * ```
 */
export function GET_TREATMENT_NAME (v: string): string {
  return REMEDY_BY_ID[v]?.name ?? TECHNIQUE_BY_ID[v]?.name ?? v
}
