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
