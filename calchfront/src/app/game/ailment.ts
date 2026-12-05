import type { Speciality } from './knowledge'

// the 12 Ailments and their Speciality (spec #19, Ailments, Symptoms and Moves); their Symptoms come with the Patient generator (#29)
export interface Ailment {
  id: string
  name: string
  speciality: Speciality
}

export const AILMENT_BY_ID: Readonly<Partial<Record<string, Ailment>>> = Object.fromEntries(([
  { id: 'indigestion', name: 'Indigestion', speciality: 'medicine' },
  { id: 'tension-headache', name: 'Tension headache', speciality: 'medicine' },
  { id: 'chesty-cough', name: 'Chesty cough', speciality: 'medicine' },
  { id: 'dry-cough', name: 'Dry cough', speciality: 'medicine' },
  { id: 'sore-throat', name: 'Sore throat', speciality: 'medicine' },
  { id: 'common-cold', name: 'Common cold', speciality: 'medicine' },
  { id: 'sunburn', name: 'Sunburn', speciality: 'medicine' },
  { id: 'minor-cuts-and-grazes', name: 'Minor cuts and grazes', speciality: 'medicine' },
  { id: 'aching-muscles', name: 'Aching muscles', speciality: 'medicine' },
  { id: 'mild-stress', name: 'Mild stress', speciality: 'psychology' },
  { id: 'trouble-sleeping', name: 'Trouble sleeping', speciality: 'psychology' },
  { id: 'worry', name: 'Worry', speciality: 'psychology' },
] satisfies Ailment[]).map(v => [v.id, v]))
