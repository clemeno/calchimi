import type { Speciality } from './knowledge'

// the 12 Ailments (spec #19, Ailments, Symptoms and Moves); their Symptoms come with the Consultation (#32)
export interface Ailment {
  id: string
  name: string
  // physical Ailments go to Medicine, mental and emotional ones to Psychology
  speciality: Extract<Speciality, 'medicine' | 'psychology'>
  // an acute Ailment can come as an Emergency
  bAcute: boolean
  // Coins a right Treatment pays
  price: number
}

const MEDICINE = { speciality: 'medicine', price: 10 } as const
const PSYCHOLOGY = { speciality: 'psychology', price: 8 } as const

export const AILMENT_BY_ID: Readonly<Partial<Record<string, Ailment>>> = Object.fromEntries(([
  { id: 'indigestion', name: 'Indigestion', ...MEDICINE, bAcute: false },
  { id: 'tension-headache', name: 'Tension headache', ...MEDICINE, bAcute: false },
  { id: 'chesty-cough', name: 'Chesty cough', ...MEDICINE, bAcute: false },
  { id: 'dry-cough', name: 'Dry cough', ...MEDICINE, bAcute: false },
  { id: 'sore-throat', name: 'Sore throat', ...MEDICINE, bAcute: false },
  { id: 'common-cold', name: 'Common cold', ...MEDICINE, bAcute: false },
  { id: 'sunburn', name: 'Sunburn', ...MEDICINE, bAcute: true },
  { id: 'minor-cuts-and-grazes', name: 'Minor cuts and grazes', ...MEDICINE, bAcute: true },
  { id: 'aching-muscles', name: 'Aching muscles', ...MEDICINE, bAcute: false },
  { id: 'mild-stress', name: 'Mild stress', ...PSYCHOLOGY, bAcute: false },
  { id: 'trouble-sleeping', name: 'Trouble sleeping', ...PSYCHOLOGY, bAcute: false },
  { id: 'worry', name: 'Worry', ...PSYCHOLOGY, bAcute: false },
] satisfies Ailment[]).map(v => [v.id, v]))
