import { IS_SET } from 'cme-utils'
import { PLANT_BY_ID, RESOURCE_BY_ID } from './plant'
import { SETUP_BY_ID } from './process'
import { REMEDY_BY_ID } from './treatment'

/**
 * The name of anything the Stock counts: a Resource, a Remedy, a Seed (by its plant's id) or a Setup.
 * @param v - Its id
 * @returns Its name, or the id itself when unknown
 * @example
 * ```typescript
 * GET_STOCK_NAME('chamomile') // returns 'Chamomile seed'
 * ```
 */
export function GET_STOCK_NAME (v: string): string {
  const plantName = PLANT_BY_ID[v]?.name

  return RESOURCE_BY_ID[v]?.name ?? REMEDY_BY_ID[v]?.name ?? SETUP_BY_ID[v]?.name ?? (IS_SET(plantName) ? `${plantName} seed` : v)
}
