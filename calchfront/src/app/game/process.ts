import { IS_SET } from 'cme-utils'
import { PLANT_BY_ID } from './plant'
import { REMEDY_BY_ID } from './treatment'

// the 5 Setups and their Processes, and the Resource chains between them (spec #19, Core loop rules), as typed constants by stable id

export interface Setup {
  id: string
  name: string
}

export interface Process {
  id: string
  name: string
  // the one Setup that runs it
  setupId: string
  // game milliseconds a Batch keeps its Setup busy, whatever its quantity
  durationMs: number
  // input units taken for each output unit
  inputPerOutput: number
}

// one step of a chain: this Process turns that input into this output
export interface Recipe {
  processId: string
  plantId: string
  inputId: string
  outputId: string
}

// the most output units one Batch makes
export const BATCH_MAX = 6

const MINUTE_MS = 60_000

export const SETUP_BY_ID: Readonly<Partial<Record<string, Setup>>> = Object.fromEntries([
  { id: 'drying-rack', name: 'Drying rack' },
  { id: 'mortar-and-pestle', name: 'Mortar and pestle' },
  { id: 'teapot', name: 'Teapot' },
  { id: 'maceration-jar', name: 'Maceration jar' },
  { id: 'still', name: 'Still' },
].map(v => [v.id, v]))

export const PROCESS_BY_ID: Readonly<Partial<Record<string, Process>>> = Object.fromEntries(([
  { id: 'drying', name: 'Drying', setupId: 'drying-rack', durationMs: 120 * MINUTE_MS, inputPerOutput: 1 },
  { id: 'crushing', name: 'Crushing', setupId: 'mortar-and-pestle', durationMs: 30 * MINUTE_MS, inputPerOutput: 1 },
  { id: 'infusion', name: 'Infusion', setupId: 'teapot', durationMs: 30 * MINUTE_MS, inputPerOutput: 1 },
  { id: 'cold-maceration', name: 'Cold maceration', setupId: 'maceration-jar', durationMs: 120 * MINUTE_MS, inputPerOutput: 1 },
  { id: 'steam-distillation', name: 'Steam distillation', setupId: 'still', durationMs: 180 * MINUTE_MS, inputPerOutput: 2 },
] satisfies Process[]).map(v => [v.id, v]))

const PLANT_LIST = Object.values(PLANT_BY_ID).filter(IS_SET)

// the chains: every plant is dried, fruits and roots are then crushed, and each Remedy is made from its plant's last Resource,
// fresh for Steam distillation, crushed if it has one, else dried
export const RECIPE_LIST: readonly Recipe[] = [
  ...PLANT_LIST.map(plant => ({ processId: 'drying', plantId: plant.id, inputId: plant.freshId, outputId: plant.driedId })),
  ...PLANT_LIST.flatMap(plant => IS_SET(plant.crushedId) ? [{ processId: 'crushing', plantId: plant.id, inputId: plant.driedId, outputId: plant.crushedId }] : []),
  ...Object.values(REMEDY_BY_ID).filter(IS_SET).flatMap(remedy => {
    const plant = PLANT_BY_ID[remedy.plantId]
    const inputId = remedy.processId === 'steam-distillation' ? plant?.freshId : plant?.crushedId ?? plant?.driedId
    return IS_SET(inputId) ? [{ processId: remedy.processId, plantId: remedy.plantId, inputId, outputId: remedy.id }] : []
  }),
]
