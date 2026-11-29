// PROTOTYPE, throwaway (#17): late-game sample content, so every list is at its longest (35 Moves, 12 Ailments)

export type MoveKind = 'Ask' | 'Examine' | 'Talk'
export type SpecialityName = 'Alchemy' | 'Pharmacy' | 'Medicine' | 'Psychology'

export interface Symptom { id: string, name: string, kind: MoveKind, line: string }
export interface Ailment { id: string, name: string, speciality: SpecialityName, symptomIdList: string[] }
export interface Use { ailmentIdList: string[], how: string }
export interface Remedy { id: string, name: string, useList: Use[], minAge: number, cautionList: string[] }
export interface Technique { id: string, name: string, ailmentIdList: string[] }

export const SYMPTOM_LIST: Symptom[] = [
  { id: 'heartburn', name: 'Heartburn', kind: 'Ask', line: 'I get a burning feeling in my chest after eating.' },
  { id: 'bloating', name: 'Bloating', kind: 'Ask', line: 'My tummy feels full and swollen.' },
  { id: 'feeling-sick', name: 'Feeling sick', kind: 'Ask', line: 'I feel sick, like I might throw up.' },
  { id: 'burping', name: 'Burping', kind: 'Ask', line: 'I keep burping.' },
  { id: 'tummy-ache', name: 'Tummy ache', kind: 'Ask', line: 'My tummy hurts.' },
  { id: 'headache', name: 'Headache', kind: 'Ask', line: 'I keep getting headaches.' },
  { id: 'tight-band', name: 'Tight band around the head', kind: 'Ask', line: 'It feels like a tight band around my head.' },
  { id: 'cough', name: 'Cough', kind: 'Ask', line: 'I\'ve got a cough.' },
  { id: 'cough-phlegm', name: 'Cough with phlegm', kind: 'Ask', line: 'I\'m coughing up phlegm.' },
  { id: 'blocked-nose', name: 'Blocked or runny nose', kind: 'Ask', line: 'My nose is blocked, then runny.' },
  { id: 'dry-cough', name: 'Dry tickly cough', kind: 'Ask', line: 'It\'s a dry, tickly cough.' },
  { id: 'scratchy-throat', name: 'Scratchy throat', kind: 'Ask', line: 'My throat feels scratchy.' },
  { id: 'pain-swallowing', name: 'Pain when swallowing', kind: 'Ask', line: 'It hurts when I swallow.' },
  { id: 'sneezing', name: 'Sneezing', kind: 'Ask', line: 'I keep sneezing.' },
  { id: 'hoarse-voice', name: 'Hoarse voice', kind: 'Ask', line: 'My voice has gone hoarse.' },
  { id: 'tired', name: 'Tired', kind: 'Ask', line: 'I\'m tired all the time.' },
  { id: 'muscle-pain', name: 'Muscle pain', kind: 'Ask', line: 'My muscles ache.' },
  { id: 'sore-skin', name: 'Sore skin', kind: 'Ask', line: 'My skin is sore.' },
  { id: 'hard-to-concentrate', name: 'Hard to concentrate', kind: 'Ask', line: 'I can\'t concentrate on anything.' },
  { id: 'hard-to-fall-asleep', name: 'Hard to fall asleep', kind: 'Ask', line: 'I can\'t fall asleep at night.' },
  { id: 'waking-night', name: 'Waking in the night', kind: 'Ask', line: 'I wake up in the night and stay awake.' },
  { id: 'pregnant', name: 'Pregnant?', kind: 'Ask', line: 'Yes, I\'m pregnant.' },
  { id: 'daisy-allergy', name: 'Allergic to daisies?', kind: 'Ask', line: 'Yes, daisies make me sneeze and itch.' },
  { id: 'tender-neck', name: 'Tender neck', kind: 'Examine', line: '(The neck is tender.)' },
  { id: 'red-throat', name: 'Red throat', kind: 'Examine', line: '(The throat looks red.)' },
  { id: 'swollen-glands', name: 'Swollen neck glands', kind: 'Examine', line: '(The neck glands are swollen.)' },
  { id: 'hot-red-skin', name: 'Hot, red skin', kind: 'Examine', line: '(The skin is hot and red.)' },
  { id: 'peeling-skin', name: 'Peeling skin', kind: 'Examine', line: '(The skin is peeling.)' },
  { id: 'small-wound', name: 'Small wound', kind: 'Examine', line: '(There\'s a small wound.)' },
  { id: 'stiff', name: 'Stiff to move', kind: 'Examine', line: '(Moving is stiff and slow.)' },
  { id: 'overwhelmed', name: 'Feeling overwhelmed', kind: 'Talk', line: 'Honestly, I feel overwhelmed.' },
  { id: 'constant-worry', name: 'Constant worry', kind: 'Talk', line: 'I can\'t stop worrying.' },
  { id: 'irritable', name: 'Irritable', kind: 'Talk', line: 'I snap at people more than I used to.' },
  { id: 'restless', name: 'Restless', kind: 'Talk', line: 'I can\'t sit still.' },
  { id: 'tense', name: 'Feeling tense', kind: 'Talk', line: 'I feel tense all the time.' },
]

export const NO_LINE_BY_KIND: Record<MoveKind, string> = {
  Ask: 'No, not really.',
  Examine: '(Nothing unusual.)',
  Talk: 'No, I don\'t think so.',
}

export const MOVE_KIND_LIST: MoveKind[] = ['Ask', 'Examine', 'Talk']

export const AILMENT_LIST: Ailment[] = [
  { id: 'indigestion', name: 'Indigestion', speciality: 'Medicine', symptomIdList: ['heartburn', 'bloating', 'feeling-sick', 'burping', 'tummy-ache'] },
  { id: 'tension-headache', name: 'Tension headache', speciality: 'Medicine', symptomIdList: ['headache', 'tight-band', 'tender-neck'] },
  { id: 'chesty-cough', name: 'Chesty cough', speciality: 'Medicine', symptomIdList: ['cough', 'cough-phlegm', 'blocked-nose'] },
  { id: 'dry-cough', name: 'Dry cough', speciality: 'Medicine', symptomIdList: ['cough', 'dry-cough', 'scratchy-throat'] },
  { id: 'sore-throat', name: 'Sore throat', speciality: 'Medicine', symptomIdList: ['pain-swallowing', 'scratchy-throat', 'cough', 'red-throat', 'swollen-glands'] },
  { id: 'common-cold', name: 'Common cold', speciality: 'Medicine', symptomIdList: ['blocked-nose', 'sneezing', 'hoarse-voice', 'pain-swallowing', 'cough', 'tired', 'muscle-pain'] },
  { id: 'sunburn', name: 'Sunburn', speciality: 'Medicine', symptomIdList: ['hot-red-skin', 'peeling-skin', 'sore-skin'] },
  { id: 'cuts', name: 'Minor cuts and grazes', speciality: 'Medicine', symptomIdList: ['small-wound', 'sore-skin'] },
  { id: 'aching-muscles', name: 'Aching muscles', speciality: 'Medicine', symptomIdList: ['muscle-pain', 'stiff'] },
  { id: 'mild-stress', name: 'Mild stress', speciality: 'Psychology', symptomIdList: ['headache', 'muscle-pain', 'tummy-ache', 'hard-to-concentrate', 'overwhelmed', 'constant-worry', 'irritable'] },
  { id: 'trouble-sleeping', name: 'Trouble sleeping', speciality: 'Psychology', symptomIdList: ['hard-to-fall-asleep', 'waking-night', 'tired', 'hard-to-concentrate', 'irritable'] },
  { id: 'worry', name: 'Worry', speciality: 'Psychology', symptomIdList: ['constant-worry', 'restless', 'tense', 'irritable', 'hard-to-fall-asleep', 'hard-to-concentrate', 'tired', 'tummy-ache'] },
]

// only the Remedies in Stock: the Treat list shows nothing else
export const REMEDY_IN_STOCK_LIST: Array<Remedy & { count: number }> = [
  { id: 'peppermint-infusion', name: 'Peppermint infusion', count: 2, useList: [{ ailmentIdList: ['indigestion'], how: 'drunk' }], minAge: 4, cautionList: [] },
  { id: 'peppermint-oil', name: 'Peppermint oil', count: 1, useList: [{ ailmentIdList: ['tension-headache', 'aching-muscles'], how: 'rubbed on' }, { ailmentIdList: ['common-cold'], how: 'steam inhalation' }], minAge: 18, cautionList: [] },
  { id: 'chamomile-infusion', name: 'Chamomile infusion', count: 1, useList: [{ ailmentIdList: ['indigestion'], how: 'drunk' }, { ailmentIdList: ['common-cold'], how: 'steam inhalation' }, { ailmentIdList: ['sore-throat'], how: 'rinse' }, { ailmentIdList: ['sunburn', 'cuts'], how: 'compress' }], minAge: 12, cautionList: ['daisy-family allergy'] },
  { id: 'lemon-balm-infusion', name: 'Lemon balm infusion', count: 2, useList: [{ ailmentIdList: ['mild-stress', 'trouble-sleeping', 'indigestion'], how: 'drunk' }], minAge: 12, cautionList: [] },
  { id: 'lavender-infusion', name: 'Lavender infusion', count: 1, useList: [{ ailmentIdList: ['mild-stress', 'trouble-sleeping'], how: 'drunk' }], minAge: 12, cautionList: [] },
  { id: 'thyme-infusion', name: 'Thyme infusion', count: 3, useList: [{ ailmentIdList: ['chesty-cough'], how: 'drunk' }], minAge: 12, cautionList: [] },
  { id: 'valerian-infusion', name: 'Valerian infusion', count: 1, useList: [{ ailmentIdList: ['mild-stress', 'trouble-sleeping'], how: 'drunk' }], minAge: 12, cautionList: ['pregnancy'] },
  { id: 'marshmallow-macerate', name: 'Marshmallow macerate', count: 2, useList: [{ ailmentIdList: ['dry-cough'], how: 'held in the mouth' }], minAge: 3, cautionList: [] },
]

export const TECHNIQUE_LIST: Technique[] = [
  { id: 'breathing', name: 'Breathing exercise', ailmentIdList: ['mild-stress', 'worry'] },
  { id: 'chunks', name: 'Breaking tasks into chunks', ailmentIdList: ['mild-stress'] },
  { id: 'worry-time', name: 'Worry time', ailmentIdList: ['worry'] },
  { id: 'sleep-routine', name: 'Sleep routine', ailmentIdList: ['trouble-sleeping'] },
]

export const PATIENT = {
  name: 'Maya',
  age: 34,
  visit: 2,
  trueAilmentId: 'worry',
  traitIdList: ['daisy-allergy'],
  openingIdList: ['hard-to-fall-asleep', 'tummy-ache'],
  pastVisitList: [{ date: '2027-01-02', ailment: 'Mild stress', treatment: 'Lemon balm infusion', outcome: 'Partial' }],
  backOn: '2027-01-06 at 09:00',
}

export const NOW = { date: '2027-01-04', weekday: 'Monday', time: '10:40' }
export const COINS = 42
export const NOT_ADVICE = 'This game is not medical advice. If you\'re struggling, talk to a doctor or someone you trust.'

export const STOCK_GROUP_LIST = [
  { name: 'Remedies', itemList: REMEDY_IN_STOCK_LIST.map(remedy => ({ name: remedy.name, count: remedy.count })) },
  {
    name: 'Resources',
    itemList: [
      { name: 'Fresh peppermint leaf', count: 4 },
      { name: 'Dried peppermint leaf', count: 1 },
      { name: 'Fresh chamomile flower', count: 2 },
      { name: 'Dried chamomile flower', count: 3 },
      { name: 'Dried lemon balm leaf', count: 2 },
      { name: 'Crushed valerian root', count: 1 },
    ],
  },
  { name: 'Seeds', itemList: [{ name: 'Calendula Seed', count: 1 }, { name: 'Sage Seed', count: 2 }] },
  { name: 'Setups', itemList: [{ name: 'Maceration jar', count: 1 }] },
]

export const SHOP_SEED_LIST = [
  { name: 'Peppermint', price: 10, lock: '' },
  { name: 'Chamomile', price: 10, lock: '' },
  { name: 'Lemon balm', price: 10, lock: '' },
  { name: 'Calendula', price: 10, lock: '' },
  { name: 'Thyme', price: 10, lock: '' },
  { name: 'Sage', price: 10, lock: '' },
  { name: 'Elderflower', price: 10, lock: '' },
  { name: 'Lavender', price: 10, lock: '' },
  { name: 'Rosemary', price: 10, lock: '' },
  { name: 'Fennel', price: 10, lock: '' },
  { name: 'Valerian', price: 10, lock: '' },
  { name: 'Marshmallow', price: 10, lock: 'Needs Pharmacy Knowledge 20' },
]

export const SHOP_SETUP_LIST = [
  { name: 'Mortar and pestle', price: 25, lock: 'Installed' },
  { name: 'Maceration jar', price: 50, lock: 'In Stock' },
  { name: 'Still', price: 80, lock: 'Needs Alchemy Knowledge 24' },
]

export const ORDER_LIST = [{ what: 'Sage Seed ×2, Thyme Seed', arrives: '2027-01-04 at 12:15' }]

export const AGENDA_DAY_LIST = [
  {
    day: '2027-01-04 Monday',
    eventList: [
      { time: '09:00', what: 'Appointment · Tom', state: 'done' },
      { time: '09:52', what: 'Emergency · Leo', state: 'waiting' },
      { time: '11:00', what: 'Appointment · Maya (visit 2)', state: 'waiting' },
      { time: '14:00', what: 'Appointment · Ines', state: 'upcoming' },
      { time: '16:00', what: 'Appointment · Sam', state: 'upcoming' },
    ],
  },
  {
    day: '2027-01-05 Tuesday',
    eventList: [
      { time: '09:00', what: 'Appointment · Noor', state: 'upcoming' },
      { time: '10:00', what: 'Appointment · Ari', state: 'upcoming' },
    ],
  },
]

export const NOTIFICATION_LIST = [
  { text: 'Emergency: Leo is waiting', when: '09:52', bUnread: true, icon: 'emergency' },
  { text: 'Appointment booked: Sam, Mon 16:00', when: '09:31', bUnread: true, icon: 'event' },
  { text: 'Pharmacy Knowledge 15: Fennel Seed', when: '09:20', bUnread: true, icon: 'school' },
  { text: 'Parcel delivered at the house door', when: '08:05', bUnread: false, icon: 'package_2' },
  { text: 'New Rank title: Confidant', when: 'Sun 17:40', bUnread: false, icon: 'workspace_premium' },
]

export const TRASH_LIST = [
  { what: 'Appointment · Kim, Sun 15:00 (cancelled)', removed: '2027-01-03', erased: '2027-02-02' },
  { what: 'Notification: Parcel delivered', removed: '2027-01-02', erased: '2027-02-01' },
]

export const OPENING_HOURS = [
  { day: 'Mon', periodList: ['09–12', '14–18'] },
  { day: 'Tue', periodList: ['09–12', '14–18'] },
  { day: 'Wed', periodList: ['09–12'] },
  { day: 'Thu', periodList: ['09–12', '14–18'] },
  { day: 'Fri', periodList: ['09–12', '14–17'] },
  { day: 'Sat', periodList: [] },
  { day: 'Sun', periodList: [] },
]

export const CAREER_LIST = [
  { speciality: 'Alchemy', title: 'Chemist', knowledge: 14, next: 24, reputation: -1 },
  { speciality: 'Pharmacy', title: 'Apothecary', knowledge: 16, next: 17, reputation: 34 },
  { speciality: 'Medicine', title: 'Trainee doctor', knowledge: 21, next: 24, reputation: 28 },
  { speciality: 'Psychology', title: 'Confidant', knowledge: 15, next: 17, reputation: 41 },
]

export const BACKGROUND_LIST = [
  'linear-gradient(160deg, #1e3c72, #2a5298)',
  'linear-gradient(160deg, #134e5e, #71b280)',
  'linear-gradient(160deg, #42275a, #734b6d)',
  'linear-gradient(160deg, #ee9ca7, #ffdde1)',
  'linear-gradient(160deg, #232526, #414345)',
  'linear-gradient(160deg, #f7971e, #ffd200)',
]

export const BED = { name: 'Bed 2', plant: 'Chamomile', state: 'Ready to harvest', gives: 'Fresh chamomile flower ×1', regrows: 'Regrows in 5 h' }

export const SETUP = {
  name: 'Teapot',
  process: 'Infusion',
  duration: '30 min',
  inputList: [
    { name: 'Dried chamomile flower', count: 3, makes: 'Chamomile infusion' },
    { name: 'Dried peppermint leaf', count: 1, makes: 'Peppermint infusion' },
    { name: 'Dried lemon balm leaf', count: 2, makes: 'Lemon balm infusion' },
  ],
  capacity: 6,
}
