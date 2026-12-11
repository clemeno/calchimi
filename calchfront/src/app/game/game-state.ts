import { GET_RANDOM_INT_BETWEEN, IS_SET } from 'cme-utils'
import type { Speciality } from './knowledge'
import { PLANT_BY_ID } from './plant'

// a fixed patch in the Garden, `bed-1` to `bed-6` like its mesh; plant is null while it is empty
export interface Bed {
  id: string
  plant: BedPlant | null
}

export interface BedPlant {
  plantId: string
  // game milliseconds: when it was planted, and its last harvest, null before the first
  plantedAt: number
  harvestedAt: number | null
}

// a Setup at its spot in the Laboratory, `drying-rack` like its mesh; batch is null while it is free
export interface InstalledSetup {
  id: string
  batch: Batch | null
}

// one run of a Process: its output lands in Stock at endsAt, game milliseconds
export interface Batch {
  processId: string
  outputId: string
  quantity: number
  endsAt: number
}

// one paid cart on its way: it lands at the front door as a Parcel at arrivesAt, game milliseconds
export interface Order {
  // counts by Seed or Setup id
  contents: Record<string, number>
  arrivesAt: number
}

// a delivered Order waiting at the front door until it is unpacked
export interface Parcel {
  contents: Record<string, number>
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export type Sex = 'female' | 'male'

// the KayKit Adventurers models other than the PC's Mage
export type PatientModelId = 'barbarian' | 'knight' | 'rogue' | 'rogue-hooded'

// a townsperson who booked or came as an Emergency, drawn by the Patient generator (GENERATE_PATIENT, GENERATE_EMERGENCY_PATIENT)
export interface Patient {
  // `patient-1`, `patient-2`… in booking order
  id: string
  // never shown: it picks the first name and whether pregnancy can apply
  sex: Sex
  firstName: string
  // 6 to 80
  age: number
  bPregnant: boolean
  bDaisyAllergy: boolean
  // the model, and its tint, a hue in degrees from 0 to 359
  modelId: PatientModelId
  tintHue: number
  // the true Ailment: a Psychology Patient's is re-picked before each return
  ailmentId: string
  // how burdened a Psychology Patient is, hidden: 1 to 3 while they keep coming back, then 0; always 0 for a Medicine Patient
  strain: number
  // oldest first, for the history on their card
  pastConsultationList: PastConsultation[]
}

// how the given Treatment works for the Patient (spec #19, Consultation rules)
export type Outcome = 'right' | 'partial' | 'wrong'

// one of a Patient's Consultations once over
export interface PastConsultation {
  // its Appointment's hour, game milliseconds
  at: number
  // the true Ailment then
  ailmentId: string
  // the Treatment and its Outcome; both null when told to come back later
  treatmentId: string | null
  outcome: Outcome | null
}

// one Opening hour booked by one Patient: they arrive at its start, `at`, game milliseconds;
// with bEmergency, the record of an Emergency's arrival instead, made as it comes: an Emergency has no Appointment
export interface Appointment {
  patientId: string
  at: number
  // whether its Patient has come, at `at`: each Appointment brings its Patient once
  bArrived: boolean
  // an Emergency pays double
  bEmergency: boolean
}

// where a Consultation stands (spec #19, Consultation rules): Talk, Diagnose, Treat, then the card: the Outcome's, or Come back later's
export type ConsultationStep = 'talk' | 'diagnose' | 'treat' | 'outcome'

// a waiting Patient's Consultation in progress: it opens when they arrive, and closing the panel keeps it
export interface Consultation {
  patientId: string
  // the opening complaint: 1–2 Ask or Examine Symptoms of their Ailment, drawn when they arrive
  complaintIdList: string[]
  // the Moves used, in order
  moveIdList: string[]
  // the Ailment named; null before
  diagnosisId: string | null
  // the Remedy or Technique given; null before, and on Come back later's card
  treatmentId: string | null
  step: ConsultationStep
}

// what an Appointment's or a Parcel's Notification tells: the Appointment's Patient, null for a Parcel
export interface PatientNews {
  kind: 'appointment-booked' | 'patient-arrived' | 'emergency-arrived' | 'parcel-delivered'
  patientId: string | null
}

// what a Knowledge step's Notification tells, or the Rank title the step brings: the Speciality and the step's Knowledge
export interface KnowledgeNews {
  kind: 'knowledge-step' | 'rank-title'
  speciality: Speciality
  knowledge: number
}

// what a Notification tells, and when, game milliseconds (spec #19, Notifications)
export type NotificationNews = { at: number } & (PatientNews | KnowledgeNews)

// a message on the Smartphone: unread until selected, then dimmed until removed
export type Notification = {
  // `notification-1`, `notification-2`… in the order made
  id: string
  bRead: boolean
} & NotificationNews

// a removed Notification or Agenda event in the Trash, restorable until ADVANCE erases it, 30 game days after trashedAt
export type TrashItem = {
  // the Notification's id, or the Agenda event's Patient and hour
  id: string
  trashedAt: number
} & ({ kind: 'notification', notification: Notification } | { kind: 'agenda-event', appointment: Appointment })

// everything the game keeps, and nothing else: one plain JSON-serializable object (ADR 0002)
export interface GameState {
  // game milliseconds since the Unix epoch, read in UTC (ADR 0003); set by NEW_GAME and SLEEP only, so stale between frames:
  // the live time is the `Game` service's `now`, which rules take as their own `now`, and which a Save must write here first
  now: number
  // the next seed of the mulberry32 generator, a 32-bit unsigned integer (SEEDED_RANDOM)
  seed: number
  coins: number
  bedList: Bed[]
  setupList: InstalledSetup[]
  knowledge: Record<Speciality, number>
  // 0 to 100; Alchemy has none
  reputation: Record<Exclude<Speciality, 'alchemy'>, number>
  // counts by Resource, Remedy, Seed or Setup id; an id at 0 may be missing
  stock: Record<string, number>
  // in checkout order, so by arrivesAt
  orderList: Order[]
  // at the front door, oldest first
  parcelList: Parcel[]
  // the Smartphone's background, one of BACKGROUND_LIST's ids
  backgroundId: string
  // whether booking requests come; closing keeps the Appointments already booked
  bOpenToPublic: boolean
  // the Opening hours: each weekday's open whole hours by their start hour, ascending, so [9, 10, 11, 14] is 09–12 and 14–15
  openingHours: Record<Weekday, number[]>
  // every Patient who ever booked or came as an Emergency, in that order
  patientList: Patient[]
  // past and upcoming, in booking order, an Emergency's as it comes
  appointmentList: Appointment[]
  // the waiting Patients' Consultations, in arrival order: a Patient waits in the Consultation room until theirs is over
  consultationList: Consultation[]
  // game milliseconds of the next booking request; null while closed to the public
  nextRequestAt: number | null
  // when the Emergencies drawn for this ISO week still to come arrive, ascending, game milliseconds; kept while closed to the public
  emergencyAtList: number[]
  // when the next ISO week's Emergencies are drawn: its Monday 00:00, the game's start for the first week
  nextEmergencyWeekAt: number
  // oldest first
  notificationList: Notification[]
  // every Notification ever made, removed ones included: the next is `notification-${notificationCount + 1}`
  notificationCount: number
  // oldest first
  trashList: TrashItem[]
}

const START_NOW = Date.UTC(2027, 0, 1, 8)
const START_COINS = 30
const BED_COUNT = 6
// Beds 1 to 3, ready to harvest at the start
const START_PLANT_ID_LIST = ['peppermint', 'chamomile', 'lemon-balm']
const START_SETUP_ID_LIST = ['drying-rack', 'teapot']

/**
 * The starting state of a new game, with a fresh random seed.
 * @returns The starting `GameState`
 * @example
 * ```typescript
 * NEW_GAME().coins // returns 30
 * ```
 */
export function NEW_GAME (): GameState {
  const bedList = Array.from(Array(BED_COUNT).keys(), (index): Bed => {
    const plant = PLANT_BY_ID[START_PLANT_ID_LIST[index] ?? '']
    return { id: `bed-${index + 1}`, plant: IS_SET(plant) ? { plantId: plant.id, plantedAt: START_NOW - plant.firstHarvestMs, harvestedAt: null } : null }
  })

  return {
    now: START_NOW,
    seed: GET_RANDOM_INT_BETWEEN({ a: 0, b: 2 ** 32 - 1 }),
    coins: START_COINS,
    bedList,
    setupList: START_SETUP_ID_LIST.map(id => ({ id, batch: null })),
    knowledge: { alchemy: 0, pharmacy: 0, medicine: 0, psychology: 0 },
    reputation: { pharmacy: 0, medicine: 0, psychology: 0 },
    stock: {},
    orderList: [],
    parcelList: [],
    backgroundId: 'night',
    bOpenToPublic: false,
    openingHours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
    patientList: [],
    appointmentList: [],
    consultationList: [],
    nextRequestAt: null,
    emergencyAtList: [],
    nextEmergencyWeekAt: START_NOW,
    notificationList: [],
    notificationCount: 0,
    trashList: [],
  }
}
