import type { getRandomValuesFnType } from 'cme-utils'
import { ARRAY_AVERAGE, GET_RANDOM_INT_BETWEEN, IS_SET } from 'cme-utils'
import { AILMENT_BY_ID } from './ailment'
import type { GameState, Patient, Weekday } from './game-state'
import { GET_LOCK_REASON } from './knowledge'
import { SEEDED_RANDOM } from './seeded-random'

// the weekdays from Monday, as ISO weeks run
export const WEEKDAY_LIST: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

const DAY_HOUR_COUNT = 24
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000
// a request books an hour starting at least this long after it, and at most this long
const MIN_AHEAD_MS = 2 * HOUR_MS
const MAX_AHEAD_MS = 7 * DAY_MS
const MIN_AGE = 6
const MAX_AGE = 80
// shortcut: one list for everyone; the Patient generator (#29) picks the first name by sex
const FIRST_NAME_LIST = ['Ada', 'Alice', 'Amir', 'Ben', 'Chloé', 'Daniel', 'Elena', 'Farid', 'Grace', 'Hugo', 'Inès', 'Jonas', 'Kenji', 'Lena', 'Malik', 'Nora', 'Oscar', 'Priya', 'Rosa', 'Samuel', 'Tomás', 'Una', 'Victor', 'Yasmin']
// booking requests per game day at Reputation 0, and the Reputation that adds as many again (spec #19, Reputation and who comes)
const BASE_REQUEST_COUNT = 6
const REPUTATION_PER_DOUBLING = 50

// the time from one booking request to the next: uniform up to twice the mean gap, so requests average 6 × (1 + R / 50) a game day, R the average Reputation
function DRAW_REQUEST_GAP (_: { state: GameState, getRandomValues: getRandomValuesFnType }): number {
  const meanGapMs = DAY_MS / (BASE_REQUEST_COUNT * (1 + ARRAY_AVERAGE(Object.values(_.state.reputation)) / REPUTATION_PER_DOUBLING))
  return GET_RANDOM_INT_BETWEEN({ a: 1, b: 2 * meanGapMs - 1, getRandomValues: _.getRandomValues })
}

// the start of the earliest free open hour at least 2 h after the request and at most 7 days after it, or null when the request is lost
function FIND_FREE_HOUR (_: { state: GameState, requestAt: number, takenSet: Set<number> }): number | null {
  const first = Math.ceil((_.requestAt + MIN_AHEAD_MS) / HOUR_MS) * HOUR_MS
  const hourCount = Math.floor((_.requestAt + MAX_AHEAD_MS - first) / HOUR_MS) + 1
  return Array.from(Array(hourCount).keys(), index => first + index * HOUR_MS).find(start => {
    const date = new Date(start)
    return !_.takenSet.has(start) && _.state.openingHours[WEEKDAY_LIST[(date.getUTCDay() + 6) % 7]].includes(date.getUTCHours())
  }) ?? null
}

// a basic Patient: a first name, an age from 6 to 80, and an Ailment the PC can name; the Patient generator (#29) completes it
function DRAW_PATIENT (_: { state: GameState, getRandomValues: getRandomValuesFnType, id: string }): Patient {
  const { getRandomValues } = _
  const ailmentIdList = Object.keys(AILMENT_BY_ID).filter(id => GET_LOCK_REASON({ state: _.state, kind: 'ailment', id }) === '')
  return {
    id: _.id,
    firstName: FIRST_NAME_LIST[GET_RANDOM_INT_BETWEEN({ a: 0, b: FIRST_NAME_LIST.length - 1, getRandomValues })],
    age: GET_RANDOM_INT_BETWEEN({ a: MIN_AGE, b: MAX_AGE, getRandomValues }),
    ailmentId: ailmentIdList[GET_RANDOM_INT_BETWEEN({ a: 0, b: ailmentIdList.length - 1, getRandomValues })],
  }
}

// the requests due by `now`, at least the first: the work, kept off the frames when none is due
function BOOK_REQUESTS (_: { state: GameState, now: number }): GameState {
  const random = SEEDED_RANDOM({ seed: _.state.seed })
  const patientList = [..._.state.patientList]
  const appointmentList = [..._.state.appointmentList]
  const takenSet = new Set(appointmentList.map(appointment => appointment.at))
  let requestAt = _.state.nextRequestAt ?? _.now
  while (requestAt <= _.now) {
    const at = FIND_FREE_HOUR({ state: _.state, requestAt, takenSet })
    if (IS_SET(at)) {
      const patient = DRAW_PATIENT({ state: _.state, getRandomValues: random.getRandomValues, id: `patient-${patientList.length + 1}` })
      patientList.push(patient)
      appointmentList.push({ patientId: patient.id, at })
      takenSet.add(at)
    }
    requestAt += DRAW_REQUEST_GAP({ state: _.state, getRandomValues: random.getRandomValues })
  }

  return { ..._.state, seed: random.getSeed(), patientList, appointmentList, nextRequestAt: requestAt }
}

/**
 * Applies the booking requests due by `now`, in time order, while Open to the public: each books its new Patient the earliest free open hour
 * at least 2 h ahead and within 7 days, one Appointment per hour, or is lost; then the next request is drawn. `ADVANCE` runs it.
 * @param _ - The state and the time
 * @param _.state - The current state, never mutated
 * @param _.now - The game time to advance to, in game milliseconds
 * @returns A new state, or the same object when no request is due
 * @example
 * ```typescript
 * BOOK_DUE_REQUESTS({ state: NEW_GAME(), now }) === state // returns true: closed to the public
 * ```
 */
export function BOOK_DUE_REQUESTS (_: { state: GameState, now: number }): GameState {
  // closed to the public, nextRequestAt is null
  return IS_SET(_.state.nextRequestAt) && _.state.nextRequestAt <= _.now ? BOOK_REQUESTS(_) : _.state
}

/**
 * Why Open to the public can't be switched.
 * @param _ - The state, the time and the switch
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.bOpen - true to open to the public, false to close
 * @returns The reason, or '' when it can
 * @example
 * ```typescript
 * SET_OPEN_TO_PUBLIC_BLOCKER({ state: NEW_GAME(), now, bOpen: false }) // returns 'Already closed to the public'
 * ```
 */
export function SET_OPEN_TO_PUBLIC_BLOCKER (_: { state: GameState, now: number, bOpen: boolean }): string {
  return _.bOpen !== _.state.bOpenToPublic ? '' : `Already ${_.bOpen ? 'open' : 'closed'} to the public`
}

/**
 * Opens the practice to the public, drawing the first booking request's time, or closes it, keeping the Appointments already booked.
 * @param _ - The state, the time and the switch
 * @param _.state - The current state, never mutated
 * @param _.now - The game time, in game milliseconds
 * @param _.bOpen - true to open to the public, false to close
 * @returns A new state, or the same state when SET_OPEN_TO_PUBLIC_BLOCKER gives a reason
 * @example
 * ```typescript
 * SET_OPEN_TO_PUBLIC({ state: NEW_GAME(), now, bOpen: true }).nextRequestAt // returns a time within 8 h of now
 * ```
 */
export function SET_OPEN_TO_PUBLIC (_: { state: GameState, now: number, bOpen: boolean }): GameState {
  const random = SEEDED_RANDOM({ seed: _.state.seed })
  const nextRequestAt = _.bOpen ? _.now + DRAW_REQUEST_GAP({ state: _.state, getRandomValues: random.getRandomValues }) : null

  return SET_OPEN_TO_PUBLIC_BLOCKER(_) === '' ? { ..._.state, bOpenToPublic: _.bOpen, nextRequestAt, seed: random.getSeed() } : _.state
}

/**
 * Why a weekday can't take these Opening hours.
 * @param _ - The state, the weekday and its open hours
 * @param _.state - The current state
 * @param _.weekday - The weekday to set
 * @param _.hourList - Its open whole hours, by their start hour
 * @returns The reason shown to the player, or '' when it can
 * @example
 * ```typescript
 * SET_OPENING_HOURS_BLOCKER({ state: NEW_GAME(), weekday: 'mon', hourList: [24] }) // returns 'Whole hours from 0 to 23'
 * ```
 */
export function SET_OPENING_HOURS_BLOCKER (_: { state: GameState, weekday: Weekday, hourList: number[] }): string {
  return _.hourList.every(hour => Number.isInteger(hour) && hour >= 0 && hour < DAY_HOUR_COUNT) ? '' : 'Whole hours from 0 to 23'
}

/**
 * Sets one weekday's Opening hours; the Appointments already booked stay.
 * @param _ - The state, the weekday and its open hours
 * @param _.state - The current state, never mutated
 * @param _.weekday - The weekday to set
 * @param _.hourList - Its open whole hours, by their start hour, in any order: [9, 10, 11] opens 09–12
 * @returns A new state, or the same state when SET_OPENING_HOURS_BLOCKER gives a reason
 * @example
 * ```typescript
 * SET_OPENING_HOURS({ state: NEW_GAME(), weekday: 'mon', hourList: [10, 9] }).openingHours.mon // returns [9, 10]
 * ```
 */
export function SET_OPENING_HOURS (_: { state: GameState, weekday: Weekday, hourList: number[] }): GameState {
  return SET_OPENING_HOURS_BLOCKER(_) === ''
    ? { ..._.state, openingHours: { ..._.state.openingHours, [_.weekday]: Array.from(Array(DAY_HOUR_COUNT).keys()).filter(hour => _.hourList.includes(hour)) } }
    : _.state
}
