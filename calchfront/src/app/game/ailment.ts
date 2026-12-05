import type { Speciality } from './knowledge'

// the 12 Ailments (spec #19, Ailments, Symptoms and Moves)
export interface Ailment {
  id: string
  name: string
  // physical Ailments go to Medicine, mental and emotional ones to Psychology
  speciality: Extract<Speciality, 'medicine' | 'psychology'>
  // an acute Ailment can come as an Emergency
  bAcute: boolean
  // Coins a right Treatment pays
  price: number
  // its Symptoms, by their Move's id (MOVE_BY_ID): every Patient with it has all of them
  symptomIdList: string[]
}

const MEDICINE = { speciality: 'medicine', price: 10 } as const
const PSYCHOLOGY = { speciality: 'psychology', price: 8 } as const

export const AILMENT_BY_ID: Readonly<Partial<Record<string, Ailment>>> = Object.fromEntries(([
  { id: 'indigestion', name: 'Indigestion', ...MEDICINE, bAcute: false, symptomIdList: ['heartburn', 'bloating', 'feeling-sick', 'burping', 'tummy-ache'] },
  { id: 'tension-headache', name: 'Tension headache', ...MEDICINE, bAcute: false, symptomIdList: ['headache', 'tight-band-around-the-head', 'tender-neck'] },
  { id: 'chesty-cough', name: 'Chesty cough', ...MEDICINE, bAcute: false, symptomIdList: ['cough', 'cough-with-phlegm', 'blocked-or-runny-nose'] },
  { id: 'dry-cough', name: 'Dry cough', ...MEDICINE, bAcute: false, symptomIdList: ['cough', 'dry-tickly-cough', 'scratchy-throat'] },
  { id: 'sore-throat', name: 'Sore throat', ...MEDICINE, bAcute: false, symptomIdList: ['pain-when-swallowing', 'scratchy-throat', 'cough', 'red-throat', 'swollen-neck-glands'] },
  { id: 'common-cold', name: 'Common cold', ...MEDICINE, bAcute: false, symptomIdList: ['blocked-or-runny-nose', 'sneezing', 'hoarse-voice', 'pain-when-swallowing', 'cough', 'tired', 'muscle-pain'] },
  { id: 'sunburn', name: 'Sunburn', ...MEDICINE, bAcute: true, symptomIdList: ['hot-red-skin', 'peeling-skin', 'sore-skin'] },
  { id: 'minor-cuts-and-grazes', name: 'Minor cuts and grazes', ...MEDICINE, bAcute: true, symptomIdList: ['small-wound', 'sore-skin'] },
  { id: 'aching-muscles', name: 'Aching muscles', ...MEDICINE, bAcute: false, symptomIdList: ['muscle-pain', 'stiff-to-move'] },
  { id: 'mild-stress', name: 'Mild stress', ...PSYCHOLOGY, bAcute: false, symptomIdList: ['headache', 'muscle-pain', 'tummy-ache', 'hard-to-concentrate', 'feeling-overwhelmed', 'constant-worry', 'irritable'] },
  { id: 'trouble-sleeping', name: 'Trouble sleeping', ...PSYCHOLOGY, bAcute: false, symptomIdList: ['hard-to-fall-asleep', 'waking-in-the-night', 'tired', 'hard-to-concentrate', 'irritable'] },
  { id: 'worry', name: 'Worry', ...PSYCHOLOGY, bAcute: false, symptomIdList: ['constant-worry', 'restless', 'feeling-tense', 'irritable', 'hard-to-fall-asleep', 'hard-to-concentrate', 'tired', 'tummy-ache'] },
] satisfies Ailment[]).map(v => [v.id, v]))
