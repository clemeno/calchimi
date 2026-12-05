import { IS_SET } from 'cme-utils'
import type { GameState } from './game-state'
import { PLANT_BY_ID } from './plant'

export type GrowthStage = 'sprout' | 'growing' | 'ready'

export interface BedGrowth {
  plantId: string
  // a new plant sprouts, then grows, then is ready; after a harvest it only grows again
  stage: GrowthStage
  // game milliseconds until it can be harvested, 0 once ready
  readyInMs: number
}

/**
 * How far the plant in a Bed has grown at `now`: its growth stage and the time until it is ready. Ready plants wait without rotting.
 * @param _ - The state, the time and the Bed
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.bedId - The Bed's id, `bed-1` to `bed-6`
 * @returns The growth, or null for an empty or unknown Bed
 * @example
 * ```typescript
 * GET_BED_GROWTH({ state: NEW_GAME(), now: NEW_GAME().now, bedId: 'bed-1' })?.stage // returns 'ready'
 * ```
 */
export function GET_BED_GROWTH (_: { state: GameState, now: number, bedId: string }): BedGrowth | null {
  const bedPlant = _.state.bedList.find(bed => bed.id === _.bedId)?.plant
  const plant = PLANT_BY_ID[bedPlant?.plantId ?? '']
  let growth: BedGrowth | null = null
  if (IS_SET(bedPlant) && IS_SET(plant)) {
    const bRegrowing = IS_SET(bedPlant.harvestedAt)
    const start = bedPlant.harvestedAt ?? bedPlant.plantedAt
    const durationMs = bRegrowing ? plant.regrowthMs : plant.firstHarvestMs
    const readyInMs = Math.max(0, start + durationMs - _.now)
    const bSprout = !bRegrowing && _.now - start < durationMs / 2
    growth = { plantId: plant.id, stage: readyInMs === 0 ? 'ready' : bSprout ? 'sprout' : 'growing', readyInMs }
  }

  return growth
}

/**
 * Why the plant in a Bed can't be harvested at `now`.
 * @param _ - The same input as HARVEST
 * @param _.state - The current state
 * @param _.now - The game time, in game milliseconds
 * @param _.bedId - The Bed's id
 * @returns The reason shown to the player, or '' when HARVEST can go ahead
 * @example
 * ```typescript
 * HARVEST_BLOCKER({ state: NEW_GAME(), now: NEW_GAME().now, bedId: 'bed-4' }) // returns 'Nothing grows here'
 * ```
 */
export function HARVEST_BLOCKER (_: { state: GameState, now: number, bedId: string }): string {
  const bed = _.state.bedList.find(each => each.id === _.bedId)
  const growth = GET_BED_GROWTH(_)
  const bBedEmpty = IS_SET(bed) && !IS_SET(growth)

  return !IS_SET(bed) ? 'No such Bed' : bBedEmpty ? 'Nothing grows here' : growth?.stage === 'ready' ? '' : 'Not ready yet'
}

/**
 * Harvests a ready plant by hand: 1 unit of its fresh part goes into Stock, and the plant starts regrowing.
 * @param _ - The state, the time and the Bed
 * @param _.state - The current state, never mutated
 * @param _.now - The game time of the harvest, in game milliseconds
 * @param _.bedId - The Bed's id
 * @returns A new state, or the same state when HARVEST_BLOCKER gives a reason
 * @example
 * ```typescript
 * HARVEST({ state: NEW_GAME(), now: NEW_GAME().now, bedId: 'bed-1' }).stock['fresh-peppermint'] // returns 1
 * ```
 */
export function HARVEST (_: { state: GameState, now: number, bedId: string }): GameState {
  const freshId = PLANT_BY_ID[GET_BED_GROWTH(_)?.plantId ?? '']?.freshId ?? ''
  const bHarvest = HARVEST_BLOCKER(_) === '' && freshId !== ''

  return bHarvest
    ? {
        ..._.state,
        bedList: _.state.bedList.map(bed => bed.id === _.bedId && IS_SET(bed.plant) ? { ...bed, plant: { ...bed.plant, harvestedAt: _.now } } : bed),
        stock: { ..._.state.stock, [freshId]: (_.state.stock[freshId] ?? 0) + 1 },
      }
    : _.state
}
