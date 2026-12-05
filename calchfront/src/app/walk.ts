import { IS_SET } from 'cme-utils'
import type { Vector3 } from 'three'

// walking on the Plot, the PC's and the Patients': the KayKit Adventurers models share one build and one Walking_A clip

// the Mage stands 2.2 m with its hat; the camera values were tuned on the prototype's 1.8 m PC
export const ADVENTURER_SCALE = 0.8
// m/s: the PC's pace, which Walking_A's stride matches at its normal speed
export const WALK_SPEED = 3.5
// how fast a walker turns toward where it heads, per second
export const TURN_RATE = 12
const ARRIVED_M = 1e-3

/**
 * An angle brought into −π to π.
 * @param v - An angle, in radians
 * @returns The same direction, between −π and π
 * @example
 * ```typescript
 * WRAP_ANGLE(3 * Math.PI) // returns Math.PI
 * ```
 */
export function WRAP_ANGLE (v: number): number {
  return Math.atan2(Math.sin(v), Math.cos(v))
}

/**
 * Moves a position along a path on the ground, dropping each waypoint it reaches; both are changed in place.
 * @param _ - The position, the path and how far to go
 * @param _.position - Where the walker stands, moved along
 * @param _.path - The waypoints left, the first next; reached ones are removed
 * @param _.distance - How far to go this frame, in meters
 * @returns The yaw of the last stride, 0 facing south (+z), or null when it didn't move
 * @example
 * ```typescript
 * WALK_ALONG({ position, path, distance: WALK_SPEED * dt }) ?? yawGoal
 * ```
 */
export function WALK_ALONG (_: { position: Vector3, path: Array<{ x: number, z: number }>, distance: number }): number | null {
  const { position, path } = _
  let yaw: number | null = null
  let budget = _.distance
  let waypoint = path[0]
  while (budget > 0 && IS_SET(waypoint)) {
    const dx = waypoint.x - position.x
    const dz = waypoint.z - position.z
    const distance = Math.hypot(dx, dz)
    const stride = Math.min(budget, distance)
    if (distance > ARRIVED_M) {
      yaw = Math.atan2(dx, dz)
      position.x += dx / distance * stride
      position.z += dz / distance * stride
    }
    budget -= stride
    if (stride === distance) {
      path.shift()
    }
    waypoint = path[0]
  }

  return yaw
}
