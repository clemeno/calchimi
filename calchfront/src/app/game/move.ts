import type { Patient } from './game-state'

// the Moves (spec #19, Ailments, Symptoms and Moves): one per Symptom, of its kind, plus the two trait Moves

// a kind is a Move's id in the unlock table: Ask from the start, Examine at Medicine 6, Talk at Psychology 2
export type MoveKind = 'ask' | 'examine' | 'talk'

export interface Move {
  // a Symptom Move's id is its Symptom's
  id: string
  kind: MoveKind
  // on its chip and in the PC's bubble
  name: string
  // the Patient's answer when they have it, in their own words, NHS wording; the opening complaint uses it too
  line: string
  // the Patient's answer when they don't
  noLine: string
  // a trait Move answers from this trait; null for a Symptom Move, which answers from the Ailment
  trait: Extract<keyof Patient, 'bPregnant' | 'bDaisyAllergy'> | null
}

export const MOVE_KIND_LIST: readonly MoveKind[] = ['ask', 'examine', 'talk']

// by first appearance in the spec's Symptom table, the trait Moves after the Ask ones
const MOVE_LIST: Move[] = [
  { id: 'heartburn', kind: 'ask', name: 'Heartburn', line: 'I get a painful burning feeling in my chest, often after eating.', noLine: 'No, no burning in my chest.', trait: null },
  { id: 'bloating', kind: 'ask', name: 'Bloating', line: 'My tummy feels full and bloated.', noLine: 'No, I don\'t feel bloated.', trait: null },
  { id: 'feeling-sick', kind: 'ask', name: 'Feeling sick', line: 'I keep feeling sick.', noLine: 'No, I don\'t feel sick.', trait: null },
  { id: 'burping', kind: 'ask', name: 'Burping', line: 'I keep burping.', noLine: 'No, not more than usual.', trait: null },
  { id: 'tummy-ache', kind: 'ask', name: 'Tummy ache', line: 'My tummy hurts.', noLine: 'No, my tummy\'s fine.', trait: null },
  { id: 'headache', kind: 'ask', name: 'Headache', line: 'I keep getting headaches.', noLine: 'No, no headaches.', trait: null },
  { id: 'tight-band-around-the-head', kind: 'ask', name: 'Tight band around the head', line: 'It feels like a tight band around my head.', noLine: 'No, nothing like that.', trait: null },
  { id: 'cough', kind: 'ask', name: 'Cough', line: 'I\'ve got a cough.', noLine: 'No, I haven\'t been coughing.', trait: null },
  { id: 'cough-with-phlegm', kind: 'ask', name: 'Cough with phlegm', line: 'I\'m coughing up phlegm.', noLine: 'No, I\'m not coughing anything up.', trait: null },
  { id: 'blocked-or-runny-nose', kind: 'ask', name: 'Blocked or runny nose', line: 'My nose is blocked or runny.', noLine: 'No, my nose is clear.', trait: null },
  { id: 'dry-tickly-cough', kind: 'ask', name: 'Dry tickly cough', line: 'It\'s a dry, tickly cough. Nothing comes up.', noLine: 'No, nothing dry or tickly.', trait: null },
  { id: 'scratchy-throat', kind: 'ask', name: 'Scratchy throat', line: 'My throat feels dry and scratchy.', noLine: 'No, my throat feels fine.', trait: null },
  { id: 'pain-when-swallowing', kind: 'ask', name: 'Pain when swallowing', line: 'It hurts when I swallow.', noLine: 'No, swallowing is fine.', trait: null },
  { id: 'sneezing', kind: 'ask', name: 'Sneezing', line: 'I keep sneezing.', noLine: 'No, I\'m not sneezing.', trait: null },
  { id: 'hoarse-voice', kind: 'ask', name: 'Hoarse voice', line: 'My voice has gone hoarse.', noLine: 'No, my voice is fine.', trait: null },
  { id: 'tired', kind: 'ask', name: 'Tired', line: 'I feel tired all the time.', noLine: 'No, I\'m not tired.', trait: null },
  { id: 'muscle-pain', kind: 'ask', name: 'Muscle pain', line: 'My muscles ache.', noLine: 'No, my muscles are fine.', trait: null },
  { id: 'sore-skin', kind: 'ask', name: 'Sore skin', line: 'My skin is sore.', noLine: 'No, my skin isn\'t sore.', trait: null },
  { id: 'hard-to-concentrate', kind: 'ask', name: 'Hard to concentrate', line: 'I find it hard to concentrate.', noLine: 'No, I can concentrate fine.', trait: null },
  { id: 'hard-to-fall-asleep', kind: 'ask', name: 'Hard to fall asleep', line: 'I find it hard to get to sleep.', noLine: 'No, I fall asleep fine.', trait: null },
  { id: 'waking-in-the-night', kind: 'ask', name: 'Waking in the night', line: 'I wake up several times in the night.', noLine: 'No, I sleep through.', trait: null },
  { id: 'pregnant', kind: 'ask', name: 'Pregnant?', line: 'Yes, I\'m pregnant.', noLine: 'No, I\'m not pregnant.', trait: 'bPregnant' },
  { id: 'daisy-allergy', kind: 'ask', name: 'Allergic to daisies?', line: 'Yes, I\'m allergic to daisies.', noLine: 'No, I\'m not allergic to daisies.', trait: 'bDaisyAllergy' },
  { id: 'tender-neck', kind: 'examine', name: 'Tender neck', line: 'My neck feels tender.', noLine: 'My neck doesn\'t feel tender.', trait: null },
  { id: 'red-throat', kind: 'examine', name: 'Red throat', line: 'The back of my throat looks red.', noLine: 'My throat doesn\'t look red.', trait: null },
  { id: 'swollen-neck-glands', kind: 'examine', name: 'Swollen neck glands', line: 'The glands in my neck are swollen.', noLine: 'My neck glands aren\'t swollen.', trait: null },
  { id: 'hot-red-skin', kind: 'examine', name: 'Hot, red skin', line: 'My skin is red and hot to touch.', noLine: 'My skin isn\'t red or hot.', trait: null },
  { id: 'peeling-skin', kind: 'examine', name: 'Peeling skin', line: 'My skin is peeling.', noLine: 'My skin isn\'t peeling.', trait: null },
  { id: 'small-wound', kind: 'examine', name: 'Small wound', line: 'I\'ve got a small cut, just here.', noLine: 'No cuts or grazes on me.', trait: null },
  { id: 'stiff-to-move', kind: 'examine', name: 'Stiff to move', line: 'I\'m stiff, it\'s hard to move.', noLine: 'No, I can move fine.', trait: null },
  { id: 'feeling-overwhelmed', kind: 'talk', name: 'Feeling overwhelmed', line: 'Honestly, I feel overwhelmed.', noLine: 'No, I\'m coping.', trait: null },
  { id: 'constant-worry', kind: 'talk', name: 'Constant worry', line: 'I can\'t stop worrying.', noLine: 'No, I\'m not worrying much.', trait: null },
  { id: 'irritable', kind: 'talk', name: 'Irritable', line: 'I\'ve been irritable and snappy.', noLine: 'No, I\'ve been calm enough.', trait: null },
  { id: 'restless', kind: 'talk', name: 'Restless', line: 'I feel restless. I can\'t settle.', noLine: 'No, I feel settled.', trait: null },
  { id: 'feeling-tense', kind: 'talk', name: 'Feeling tense', line: 'I feel tense, on edge.', noLine: 'No, I feel relaxed enough.', trait: null },
]

export const MOVE_BY_ID: Readonly<Partial<Record<string, Move>>> = Object.fromEntries(MOVE_LIST.map(v => [v.id, v]))
