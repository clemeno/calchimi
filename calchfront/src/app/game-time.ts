import { IS_SET, TO_STRING } from 'cme-utils'

// game time as the player reads it: UTC from the fixed start, ISO dates, a 24-hour clock (ADR 0003)

/**
 * A game duration as the panels show it, to the nearest minute and at least 1 min: countdowns read the clock, up to 24 game seconds behind.
 * @param v - Game milliseconds
 * @returns For example '1 h 20 min', '4 h' or '5 min', and '' for 0
 * @example
 * ```typescript
 * FORMAT_GAME_DURATION(80 * 60_000) // returns '1 h 20 min'
 * ```
 */
export function FORMAT_GAME_DURATION (v: number): string {
  const minuteCount = v > 0 ? Math.max(1, Math.round(v / 60_000)) : 0
  const hourCount = Math.floor(minuteCount / 60)

  return [hourCount > 0 ? `${hourCount} h` : '', minuteCount % 60 > 0 ? `${minuteCount % 60} min` : ''].filter(part => part !== '').join(' ')
}

/**
 * The time of day of a game time, on a 24-hour clock.
 * @param v - Game milliseconds
 * @returns 'HH:MM'
 * @example
 * ```typescript
 * FORMAT_GAME_TIME(Date.UTC(2027, 0, 1, 8)) // returns '08:00'
 * ```
 */
export function FORMAT_GAME_TIME (v: number): string {
  return new Date(v).toISOString().slice(11, 16)
}

/**
 * The ISO date of a game time.
 * @param v - Game milliseconds
 * @returns 'YYYY-MM-DD'
 * @example
 * ```typescript
 * FORMAT_GAME_DATE(Date.UTC(2027, 0, 1, 8)) // returns '2027-01-01'
 * ```
 */
export function FORMAT_GAME_DATE (v: number): string {
  return new Date(v).toISOString().slice(0, 10)
}

/**
 * The weekday and the ISO date of a game time, as the Couch panel shows it.
 * @param v - Game milliseconds
 * @returns 'Weekday YYYY-MM-DD'
 * @example
 * ```typescript
 * FORMAT_GAME_DAY(Date.UTC(2027, 0, 1, 8)) // returns 'Friday 2027-01-01'
 * ```
 */
export function FORMAT_GAME_DAY (v: number): string {
  return `${new Date(v).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })} ${FORMAT_GAME_DATE(v)}`
}

/**
 * An hour of the day, as the Opening hours show it.
 * @param v - The hour, 0 to 24
 * @returns 'HH'
 * @example
 * ```typescript
 * FORMAT_HOUR(9) // returns '09'
 * ```
 */
export function FORMAT_HOUR (v: number): string {
  return TO_STRING(v).padStart(2, '0')
}

/**
 * One weekday's Opening hours as periods.
 * @param v - Its open whole hours, by their start hour, ascending
 * @returns For example '09–12, 14–15', or 'Closed'
 * @example
 * ```typescript
 * FORMAT_OPENING_HOURS([9, 10, 11, 14]) // returns '09–12, 14–15'
 * ```
 */
export function FORMAT_OPENING_HOURS (v: number[]): string {
  const periodList: Array<{ from: number, to: number }> = []
  for (const hour of v) {
    const last = periodList.at(-1)
    if (IS_SET(last) && last.to === hour) {
      last.to = hour + 1
    } else {
      periodList.push({ from: hour, to: hour + 1 })
    }
  }

  return periodList.length === 0 ? 'Closed' : periodList.map(period => `${FORMAT_HOUR(period.from)}–${FORMAT_HOUR(period.to)}`).join(', ')
}

/**
 * The month of a game time, as the wall calendar heads it.
 * @param v - Game milliseconds
 * @returns 'Month YYYY'
 * @example
 * ```typescript
 * FORMAT_GAME_MONTH(Date.UTC(2027, 0, 1, 8)) // returns 'January 2027'
 * ```
 */
export function FORMAT_GAME_MONTH (v: number): string {
  return new Date(v).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
}
