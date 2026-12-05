import { IS_SET } from 'cme-utils'
import { PLANT_BY_ID, RESOURCE_BY_ID } from './plant'

const HOUR_MS = 3_600_000

describe('PLANT_BY_ID', () => {
  const plantList = Object.values(PLANT_BY_ID).filter(IS_SET)

  it('holds the 12 starter plants', () => {
    expect(plantList.map(plant => plant.id).sort()).toEqual(['calendula', 'chamomile', 'elder', 'fennel', 'lavender', 'lemon-balm', 'marshmallow', 'peppermint', 'rosemary', 'sage', 'thyme', 'valerian'])
  })

  it('gives each plant a fresh and a dried Resource, and a crushed one only to fennel, valerian and marshmallow', () => {
    const resourceIdList = plantList.flatMap(plant => [plant.freshId, plant.driedId, plant.crushedId ?? []].flat())

    expect(resourceIdList.every(id => IS_SET(RESOURCE_BY_ID[id]))).toBe(true)
    expect(plantList.filter(plant => IS_SET(plant.crushedId)).map(plant => plant.id).sort()).toEqual(['fennel', 'marshmallow', 'valerian'])
  })

  it('names the fresh Resource after the harvested part', () => {
    expect(RESOURCE_BY_ID[PLANT_BY_ID['chamomile']?.freshId ?? '']?.name).toBe('Fresh chamomile flower')
  })

  it('takes its growth times from its part: leaf 8 h then 4 h, flower 10 h then 5 h, fruit or root 12 h then 6 h', () => {
    const hourListByPart = Object.fromEntries(plantList.map(plant => [plant.part, [plant.firstHarvestMs / HOUR_MS, plant.regrowthMs / HOUR_MS]]))

    expect(hourListByPart).toEqual({ leaf: [8, 4], flower: [10, 5], fruit: [12, 6], root: [12, 6] })
  })
})
