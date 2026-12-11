import { IS_SET } from 'cme-utils'
import { ADVANCE } from './advance'
import { GET_BED_GROWTH } from './bed'
import { GET_EMERGENCY_DUE_AT } from './booking'
import type { GameState } from './game-state'

// Sleep on the Couch (spec #19, Time): the only way to skip game time

const HOUR_MS = 3_600_000
const DAY_HOUR_COUNT = 24
// how far ahead Sleep can go
const MAX_SLEEP_MS = DAY_HOUR_COUNT * HOUR_MS

// sleeps from `now` to `until` a booking request or an Emergency at a time: a request on the way may book an hour before `until`,
// and the first arrival ends the Sleep, an Emergency's at its step
function SLEEP_STEP_BY_STEP (_: { state: GameState, now: number, until: number }): GameState {
  const { state } = _
  const wakeAt = Math.min(_.until, ...state.appointmentList.flatMap(appointment => !appointment.bArrived && appointment.at > _.now ? [appointment.at] : []))
  const stepAt = Math.min(state.nextRequestAt ?? wakeAt, GET_EMERGENCY_DUE_AT({ state }) ?? wakeAt)
  const stepped = stepAt < wakeAt ? ADVANCE({ state, now: stepAt }) : null

  return !IS_SET(stepped)
    ? { ...ADVANCE({ state, now: wakeAt }), now: wakeAt }
    : stepped.consultationList.length > 0 ? { ...stepped, now: stepAt } : SLEEP_STEP_BY_STEP({ ..._, state: stepped, until: wakeAt })
}

/**
 * Why the PC can't Sleep until that time.
 * @param _ - The same input as SLEEP
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.until - The game time to wake at
 * @returns The reason shown to the player, or '' when SLEEP can go ahead
 * @example
 * ```typescript
 * SLEEP_BLOCKER({ state, now, until: now + 25 * 3_600_000 }) // returns 'Up to 24 h ahead', or 'A Patient is waiting' while one waits
 * ```
 */
export function SLEEP_BLOCKER (_: { state: GameState, now: number, until: number }): string {
  return _.state.consultationList.length > 0
    ? 'A Patient is waiting'
    : _.until <= _.now ? 'Pick a time after now' : _.until > _.now + MAX_SLEEP_MS ? 'Up to 24 h ahead' : ''
}

/**
 * Sleeps until a time: `now` jumps there, and ADVANCE applies everything due on the way, in time order. A Parcel doesn't wake the PC;
 * a Patient arriving does, even one booked during the Sleep or an Emergency: it ends at their arrival, and they wait.
 * @param _ - The state, the time and when to wake
 * @param _.state - The current state, never mutated
 * @param _.now - The game time, in game milliseconds
 * @param _.until - The game time to wake at
 * @returns A new state with `now` at `until` or the first arrival, or the same state when SLEEP_BLOCKER gives a reason
 * @example
 * ```typescript
 * SLEEP({ state, now, until: now + 3_600_000 }).now // returns now + 3_600_000
 * ```
 */
export function SLEEP (_: { state: GameState, now: number, until: number }): GameState {
  return SLEEP_BLOCKER(_) === '' ? SLEEP_STEP_BY_STEP(_) : _.state
}

/**
 * When the next event happens: a Batch finishing, a plant becoming ready, an Order arriving as a Parcel or a Patient arriving for their Appointment.
 * @param _ - The state and the time
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @returns The game time of the earliest one after `now`, or null when nothing is on its way
 * @example
 * ```typescript
 * GET_NEXT_EVENT_AT({ state: NEW_GAME(), now: NEW_GAME().now }) // returns null: the starting plants are ready
 * ```
 */
export function GET_NEXT_EVENT_AT (_: { state: GameState, now: number }): number | null {
  const timeList = [
    ..._.state.setupList.flatMap(setup => IS_SET(setup.batch) ? [setup.batch.endsAt] : []),
    ..._.state.bedList.map(bed => _.now + (GET_BED_GROWTH({ state: _.state, now: _.now, bedId: bed.id })?.readyInMs ?? 0)),
    ..._.state.orderList.map(order => order.arrivesAt),
    ..._.state.appointmentList.map(appointment => appointment.at),
  ].filter(time => time > _.now)

  return timeList.length > 0 ? Math.min(...timeList) : null
}

/**
 * The next time a full hour of the day comes, which the Couch offers to wake at: within the next 24 h, so Sleep always allows it.
 * @param _ - The time and the hour
 * @param _.now - The game time, in game milliseconds
 * @param _.hour - The hour of the day, 0 to 23, in UTC like all game time
 * @returns The game time of that hour later today, or tomorrow when it has come already or is the current hour
 * @example
 * ```typescript
 * GET_WAKE_AT({ now: Date.UTC(2027, 0, 1, 8, 10), hour: 8 }) // returns Date.UTC(2027, 0, 2, 8)
 * ```
 */
export function GET_WAKE_AT (_: { now: number, hour: number }): number {
  // 1 to 24 whole hours past the start of the current hour
  const hourCount = (_.hour - new Date(_.now).getUTCHours() + DAY_HOUR_COUNT - 1) % DAY_HOUR_COUNT + 1

  return (Math.floor(_.now / HOUR_MS) + hourCount) * HOUR_MS
}
