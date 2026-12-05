// the 12 starter plants and the Resources they give (spec #19, Core loop rules and Remedies), as typed constants by stable id

export type PlantPart = 'leaf' | 'flower' | 'fruit' | 'root'

export interface Plant {
  id: string
  name: string
  part: PlantPart
  // its Resources: fresh from the Bed, dried on the Drying rack, and crushed in the Mortar and pestle for the fruits and roots infused or macerated
  freshId: string
  driedId: string
  crushedId: string | null
  // game milliseconds from planting to the first harvest, and from a harvest to the next
  firstHarvestMs: number
  regrowthMs: number
}

export interface Resource {
  id: string
  name: string
}

const HOUR_MS = 3_600_000

const GROWTH_BY_PART: Record<PlantPart, { firstHarvestMs: number, regrowthMs: number }> = {
  leaf: { firstHarvestMs: 8 * HOUR_MS, regrowthMs: 4 * HOUR_MS },
  flower: { firstHarvestMs: 10 * HOUR_MS, regrowthMs: 5 * HOUR_MS },
  fruit: { firstHarvestMs: 12 * HOUR_MS, regrowthMs: 6 * HOUR_MS },
  root: { firstHarvestMs: 12 * HOUR_MS, regrowthMs: 6 * HOUR_MS },
}

// partName: the harvested part as Resource names read it ("Fresh elderflower")
const SOURCE_LIST: Array<{ id: string, name: string, part: PlantPart, partName: string, bCrushed: boolean }> = [
  { id: 'peppermint', name: 'Peppermint', part: 'leaf', partName: 'peppermint leaf', bCrushed: false },
  { id: 'lemon-balm', name: 'Lemon balm', part: 'leaf', partName: 'lemon balm leaf', bCrushed: false },
  { id: 'thyme', name: 'Thyme', part: 'leaf', partName: 'thyme', bCrushed: false },
  { id: 'sage', name: 'Sage', part: 'leaf', partName: 'sage leaf', bCrushed: false },
  { id: 'rosemary', name: 'Rosemary', part: 'leaf', partName: 'rosemary leaf', bCrushed: false },
  { id: 'chamomile', name: 'Chamomile', part: 'flower', partName: 'chamomile flower', bCrushed: false },
  { id: 'lavender', name: 'Lavender', part: 'flower', partName: 'lavender flower', bCrushed: false },
  { id: 'calendula', name: 'Calendula', part: 'flower', partName: 'calendula flower', bCrushed: false },
  { id: 'elder', name: 'Elder', part: 'flower', partName: 'elderflower', bCrushed: false },
  { id: 'fennel', name: 'Fennel', part: 'fruit', partName: 'fennel fruit', bCrushed: true },
  { id: 'valerian', name: 'Valerian', part: 'root', partName: 'valerian root', bCrushed: true },
  { id: 'marshmallow', name: 'Marshmallow', part: 'root', partName: 'marshmallow root', bCrushed: true },
]

export const PLANT_BY_ID: Readonly<Partial<Record<string, Plant>>> = Object.fromEntries(SOURCE_LIST.map(v => [v.id, {
  id: v.id,
  name: v.name,
  part: v.part,
  freshId: `fresh-${v.id}`,
  driedId: `dried-${v.id}`,
  crushedId: v.bCrushed ? `crushed-${v.id}` : null,
  ...GROWTH_BY_PART[v.part],
}]))

export const RESOURCE_BY_ID: Readonly<Partial<Record<string, Resource>>> = Object.fromEntries(SOURCE_LIST.flatMap(v => [
  { id: `fresh-${v.id}`, name: `Fresh ${v.partName}` },
  { id: `dried-${v.id}`, name: `Dried ${v.partName}` },
  ...v.bCrushed ? [{ id: `crushed-${v.id}`, name: `Crushed ${v.partName}` }] : [],
].map(resource => [resource.id, resource])))
