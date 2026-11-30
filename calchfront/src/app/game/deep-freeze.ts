/**
 * Test helper: freezes a value and everything it holds, so a rule that mutates its input throws (ADR 0002).
 * @param v - A JSON-like value, without cycles
 * @returns The same value, frozen
 * @example
 * ```typescript
 * ADVANCE({ state: DEEP_FREEZE(NEW_GAME()), now }) // throws if ADVANCE writes into its input
 * ```
 */
export function DEEP_FREEZE<T> (v: T): T {
  // eslint-disable-next-line no-restricted-syntax -- IS_SET does not narrow a generic T
  if (typeof v === 'object' && v !== null) {
    for (const child of Object.values(v)) {
      DEEP_FREEZE(child)
    }
    Object.freeze(v)
  }

  return v
}
