import { IS_SET } from 'cme-utils'
import { ADVANCE } from './advance'
import { SET_OPEN_TO_PUBLIC, SET_OPEN_TO_PUBLIC_BLOCKER, SET_OPENING_HOURS, SET_OPENING_HOURS_BLOCKER } from './booking'
import { DEEP_FREEZE } from './deep-freeze'
import { APPOINTMENT } from './fixture'
import type { Appointment, GameState, Weekday } from './game-state'
import { NEW_GAME } from './game-state'

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000
const WEEK_MS = 7 * 24 * HOUR_MS
const SEED = 2027
const SEED_COUNT = 1000
// Friday 2027-01-01 08:00, when a new game starts
const START = NEW_GAME().now
// Monday 2027-01-04 00:00, when the second ISO week starts
const MONDAY = Date.UTC(2027, 0, 4)
const ALL_DAY = Array.from(Array(24).keys())

function GET_ALL_WEEK_OPEN (): Record<Weekday, number[]> {
  return { mon: ALL_DAY, tue: ALL_DAY, wed: ALL_DAY, thu: ALL_DAY, fri: ALL_DAY, sat: ALL_DAY, sun: ALL_DAY }
}

// one booking request at `at`, Open to the public with these Opening hours: the Appointments after it, as ISO times
function BOOK_ONE (_: { at: number, openingHours: Partial<Record<Weekday, number[]>>, appointmentList?: Appointment[] }): string[] {
  const start = NEW_GAME()
  const state = DEEP_FREEZE<GameState>({ ...start, seed: SEED, bOpenToPublic: true, nextRequestAt: _.at, openingHours: { ...start.openingHours, ..._.openingHours }, appointmentList: _.appointmentList ?? [] })
  return ADVANCE({ state, now: _.at }).appointmentList.map(appointment => new Date(appointment.at).toISOString().slice(0, 16))
}

describe('ADVANCE: booking requests', () => {
  it('books the first open hour starting at least 2 h after the request', () => {
    const atList = [START, START + HOUR_MS / 2]

    expect(atList.map(at => BOOK_ONE({ at, openingHours: { fri: ALL_DAY } }))).toEqual([['2027-01-01T10:00'], ['2027-01-01T11:00']])
  })

  it('skips the hours already booked and the closed ones, one Appointment per hour', () => {
    const appointmentList = [APPOINTMENT({ patientId: 'patient-1', at: START + 2 * HOUR_MS }), APPOINTMENT({ patientId: 'patient-2', at: START + 3 * HOUR_MS })]

    expect(BOOK_ONE({ at: START, openingHours: { fri: [9, 10, 11, 14, 15, 16, 17] }, appointmentList })).toEqual(['2027-01-01T10:00', '2027-01-01T11:00', '2027-01-01T14:00'])
  })

  it('books up to 7 days after the request, and no later', () => {
    const openingHoursList = [{ thu: [9] }, { fri: [8] }, { fri: [9] }]

    expect(openingHoursList.map(openingHours => BOOK_ONE({ at: START, openingHours }))).toEqual([['2027-01-07T09:00'], ['2027-01-08T08:00'], []])
  })

  it('loses a request with no free open hour: no Patient, and the next request still comes', () => {
    const state = DEEP_FREEZE<GameState>({ ...NEW_GAME(), seed: SEED, bOpenToPublic: true, nextRequestAt: START })
    const { patientList, appointmentList, nextRequestAt } = ADVANCE({ state, now: START })

    expect({ patientList, appointmentList, bNextLater: IS_SET(nextRequestAt) && nextRequestAt > START }).toEqual({ patientList: [], appointmentList: [], bNextLater: true })
  })

  it('books nothing while closed to the public, whatever the Opening hours', () => {
    const start = NEW_GAME()
    const state = DEEP_FREEZE<GameState>({ ...start, openingHours: GET_ALL_WEEK_OPEN() })

    expect(ADVANCE({ state, now: START + 30 * 24 * HOUR_MS })).toBe(state)
  })

  // open round the clock, so no request is lost: the Appointments count the requests
  it.each([{ reputation: 0, factor: 1 }, { reputation: 100, factor: 3 }])('averages 6 requests a game day × (1 + R / 50): at Reputation $reputation, about ×$factor over 200 days', ({ reputation, factor }) => {
    const dayCount = 200
    const reputationBySpeciality = { pharmacy: reputation, medicine: reputation, psychology: reputation }
    const state = DEEP_FREEZE<GameState>({ ...NEW_GAME(), seed: SEED, reputation: reputationBySpeciality, bOpenToPublic: true, nextRequestAt: START, openingHours: GET_ALL_WEEK_OPEN() })
    const perDay = ADVANCE({ state, now: START + dayCount * 24 * HOUR_MS }).appointmentList.length / dayCount

    expect(Math.abs(perDay / 6 / factor - 1)).toBeLessThan(0.05)
  })

  it('books a Patient from the Patient generator for each Request: named, aged 6 to 80, with an Ailment the PC can name', () => {
    const state = DEEP_FREEZE<GameState>({ ...NEW_GAME(), seed: SEED, bOpenToPublic: true, nextRequestAt: START, openingHours: GET_ALL_WEEK_OPEN() })
    const { patientList } = ADVANCE({ state, now: START + 30 * 24 * HOUR_MS })

    expect({
      bNamed: patientList.every(patient => patient.firstName !== ''),
      ageRange: [Math.min(...patientList.map(patient => patient.age)) >= 6, Math.max(...patientList.map(patient => patient.age)) <= 80],
      ailmentIdList: [...new Set(patientList.map(patient => patient.ailmentId))].sort(),
    }).toEqual({ bNamed: true, ageRange: [true, true], ailmentIdList: ['common-cold', 'indigestion', 'mild-stress', 'sore-throat'] })
  })
})

// Medicine 3 names Minor cuts and grazes, and Pharmacy 3 unlocks Calendula, a Remedy for it from age 6: an acute Ailment is allowed for every Patient but the daisy-allergic
const ACUTE_KNOWLEDGE = { ...NEW_GAME().knowledge, medicine: 3, pharmacy: 3 }

// Open to the public with no booking request to come, acute Ailments allowed, and the next ISO week's Emergencies drawn on Monday: these fields changed
function OPEN_FOR_EMERGENCIES (_: Partial<GameState>): GameState {
  return { ...NEW_GAME(), seed: SEED, bOpenToPublic: true, knowledge: ACUTE_KNOWLEDGE, emergencyAtList: [], nextEmergencyWeekAt: MONDAY, ..._ }
}

describe('ADVANCE: Emergencies', () => {
  it.each([
    { week: 'the first, from the start on Friday to Sunday', from: START, until: MONDAY },
    { week: 'a later one, from Monday to Sunday', from: MONDAY, until: MONDAY + WEEK_MS },
  ])('draws 1 or 2 Emergencies at the start of each ISO week, with even odds, at times within it: $week', ({ from, until }) => {
    // those still to come, and any drawn at the week's first minute, come at once
    const atListList = Array.from(Array(SEED_COUNT).keys(), seed => {
      const { emergencyAtList, appointmentList } = ADVANCE({ state: DEEP_FREEZE<GameState>(OPEN_FOR_EMERGENCIES({ seed, nextEmergencyWeekAt: from })), now: from })
      return [...appointmentList.map(appointment => appointment.at), ...emergencyAtList]
    })
    const twoShare = atListList.filter(atList => atList.length === 2).length / SEED_COUNT

    expect({
      countSet: new Set(atListList.map(atList => atList.length)),
      bEvenOdds: Math.abs(twoShare - 0.5) < 0.05,
      bWithin: atListList.every(atList => atList.every(at => at >= from && at < until)),
    }).toEqual({ countSet: new Set([1, 2]), bEvenOdds: true, bWithin: true })
  })

  it('brings an Emergency at its time, at any hour: a new Patient with an acute Ailment, waiting like any other, and a Notification', () => {
    const at = START + 17 * HOUR_MS + 23 * MINUTE_MS
    const { patientList, appointmentList, consultationList, notificationList, emergencyAtList } = ADVANCE({ state: DEEP_FREEZE<GameState>(OPEN_FOR_EMERGENCIES({ emergencyAtList: [at] })), now: at + HOUR_MS })

    expect({
      ailmentIdList: patientList.map(patient => patient.ailmentId),
      appointmentList,
      waitingPatientIdList: consultationList.map(consultation => consultation.patientId),
      notificationList: notificationList.map(notification => [notification.kind, notification.at, notification.patientId]),
      emergencyAtList,
    }).toEqual({
      ailmentIdList: ['minor-cuts-and-grazes'],
      appointmentList: [APPOINTMENT({ patientId: 'patient-1', at, bArrived: true, bEmergency: true })],
      waitingPatientIdList: ['patient-1'],
      notificationList: [['emergency-arrived', at, 'patient-1']],
      emergencyAtList: [],
    })
  })

  it('picks the Ailment among the acute ones allowed, without weights: Medicine 9 adds Sunburn', () => {
    const knowledge = { ...ACUTE_KNOWLEDGE, medicine: 9 }
    const ailmentIdList = Array.from(Array(SEED_COUNT).keys(), seed => ADVANCE({ state: DEEP_FREEZE<GameState>(OPEN_FOR_EMERGENCIES({ seed, knowledge, emergencyAtList: [START] })), now: START }).patientList.map(patient => patient.ailmentId)).flat()
    const sunburnShare = ailmentIdList.filter(ailmentId => ailmentId === 'sunburn').length / ailmentIdList.length

    expect({ ailmentIdSet: new Set(ailmentIdList), bEvenOdds: Math.abs(sunburnShare - 0.5) < 0.05 }).toEqual({ ailmentIdSet: new Set(['minor-cuts-and-grazes', 'sunburn']), bEvenOdds: true })
  })

  it("doesn't come with no acute Ailment allowed: no Patient, no Appointment, no Notification", () => {
    const state = DEEP_FREEZE<GameState>(OPEN_FOR_EMERGENCIES({ knowledge: NEW_GAME().knowledge, emergencyAtList: [START + HOUR_MS] }))
    const { patientList, appointmentList, notificationList, emergencyAtList } = ADVANCE({ state, now: START + 2 * HOUR_MS })

    expect({ patientList, appointmentList, notificationList, emergencyAtList }).toEqual({ patientList: [], appointmentList: [], notificationList: [], emergencyAtList: [] })
  })

  it('brings none while closed to the public, or before their time; opening skips those passed meanwhile and keeps those ahead', () => {
    const closed = DEEP_FREEZE<GameState>(OPEN_FOR_EMERGENCIES({ bOpenToPublic: false, emergencyAtList: [START + HOUR_MS, START + 5 * HOUR_MS] }))
    const opened = DEEP_FREEZE(SET_OPEN_TO_PUBLIC({ state: closed, now: START + 2 * HOUR_MS, bOpen: true }))
    const { appointmentList } = ADVANCE({ state: opened, now: START + 6 * HOUR_MS })

    expect({
      bClosedUnchanged: ADVANCE({ state: closed, now: START + 6 * HOUR_MS }) === closed,
      bOpenBeforeUnchanged: ADVANCE({ state: opened, now: START + 4 * HOUR_MS }) === opened,
      emergencyAtList: appointmentList.filter(appointment => appointment.bEmergency).map(appointment => appointment.at),
    }).toEqual({ bClosedUnchanged: true, bOpenBeforeUnchanged: true, emergencyAtList: [START + 5 * HOUR_MS] })
  })
})

describe('SET_OPEN_TO_PUBLIC', () => {
  it('opens, with the first request to come', () => {
    const state = DEEP_FREEZE({ ...NEW_GAME(), seed: SEED })
    const { bOpenToPublic, nextRequestAt } = SET_OPEN_TO_PUBLIC({ state, now: state.now, bOpen: true })

    expect({ bOpenToPublic, bLater: IS_SET(nextRequestAt) && nextRequestAt > state.now }).toEqual({ bOpenToPublic: true, bLater: true })
  })

  it('closes, keeping the Appointments already booked, with no request to come', () => {
    const start = NEW_GAME()
    const appointmentList = [APPOINTMENT({ patientId: 'patient-1', at: start.now + 3 * HOUR_MS })]
    const state = DEEP_FREEZE<GameState>({ ...start, bOpenToPublic: true, nextRequestAt: start.now + HOUR_MS, appointmentList })
    const closed = SET_OPEN_TO_PUBLIC({ state, now: state.now, bOpen: false })

    expect([closed.bOpenToPublic, closed.nextRequestAt, closed.appointmentList]).toEqual([false, null, appointmentList])
  })

  it('is blocked when already open or already closed, with the reason, changing nothing', () => {
    const closed = DEEP_FREEZE(NEW_GAME())
    const open = DEEP_FREEZE<GameState>({ ...NEW_GAME(), bOpenToPublic: true, nextRequestAt: closed.now + HOUR_MS })
    const inputList = [{ state: open, bOpen: true }, { state: closed, bOpen: false }].map(input => ({ ...input, now: closed.now }))

    expect(inputList.map(input => [SET_OPEN_TO_PUBLIC_BLOCKER(input), SET_OPEN_TO_PUBLIC(input) === input.state])).toEqual([
      ['Already open to the public', true], ['Already closed to the public', true],
    ])
  })
})

describe('SET_OPENING_HOURS', () => {
  it("sets one weekday's open hours, sorted, each once, and leaves the others", () => {
    const state = DEEP_FREEZE(NEW_GAME())

    expect(SET_OPENING_HOURS({ state, weekday: 'mon', hourList: [14, 9, 17, 10, 11, 15, 16, 9] }).openingHours).toEqual({
      mon: [9, 10, 11, 14, 15, 16, 17], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [],
    })
  })

  it('takes only whole hours from 0 to 23, and is blocked otherwise with the reason, changing nothing', () => {
    const state = DEEP_FREEZE(NEW_GAME())
    const inputList = [[0, 23], [24], [-1], [9.5]].map(hourList => ({ state, weekday: 'fri' as const, hourList }))

    expect(inputList.map(input => [SET_OPENING_HOURS_BLOCKER(input), SET_OPENING_HOURS(input) === state])).toEqual([
      ['', false], ['Whole hours from 0 to 23', true], ['Whole hours from 0 to 23', true], ['Whole hours from 0 to 23', true],
    ])
  })
})
