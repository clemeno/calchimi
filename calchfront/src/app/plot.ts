import { IS_SET } from 'cme-utils'
import { Box3, BoxGeometry, ConeGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, Vector3 } from 'three'
import type { PanelTarget } from './game.service'

// the Plot (spec #19, Plot layout), from buildRoadside() on the prototype/plot-layout branch: x east, z south, the road along the south edge

export interface Plot {
  // every mesh on the Plot, for the scene and for click raycasts
  group: Group
  // the meshes the navmesh is built from: the Plot's ground and what stands on it
  navInputList: Mesh[]
  // the meshes that pull the camera in front of them: the ground, walls, roof, hedge and furniture
  colliderList: Mesh[]
  // where the PC appears on load, on the path outside the front door
  start: Vector3
  // what the cutaway works on while the PC is inside: the house's footprint up to the wall tops, its roof, and its walls
  house: { box: Box3, roof: Mesh, wallList: Wall[] }
  // every clickable object with its box, for reach and facing
  thingList: Thing[]
  // the plant on each Bed, by Bed id, which the scene shapes by growth stage: its tufts share one material
  plantById: Map<string, { group: Group, material: MeshStandardMaterial }>
  // each Setup's material, by Setup id, which the scene shows faintly while not installed and lights while busy
  setupMaterialById: Map<string, MeshStandardMaterial>
  // the Parcel on the mat outside the front door, which the scene shows while one waits there
  parcel: Mesh
  // the Consultation room's wall calendar and clock, whose front faces the scene draws the date and time on
  calendar: Mesh
  clock: Mesh
  // the house lamps under the ceiling, off until the scene turns them up at night
  lampList: PointLight[]
  // the way Patients come: from outside the gate along the path, then through the Consultation room's door to just inside it
  patientRoute: Vector3[]
  // where waiting Patients go, in the order they fill: the 4 waiting chairs, then standing spots along the room's south wall
  waitingSpotList: WaitingSpot[]
}

// a waiting Patient's place, and the way they face there: a yaw of 0 faces south (+z), like the PC's
export interface WaitingSpot {
  position: Vector3
  yaw: number
  bSeated: boolean
}

export interface Thing extends PanelTarget {
  box: Box3
  // a hidden thing is out of reach and facing
  mesh: Mesh
}

export interface Wall {
  mesh: Mesh
  // the standing wall's box, whatever its height now
  box: Box3
  // the things hung on it, hidden while it is down
  hungList: Mesh[]
}

interface Point {
  x: number
  z: number
}

interface Box extends Point {
  w: number
  h: number
  d: number
  // the bottom's height; boxes stand on the ground by default
  y?: number
  color: number
}

// an opening in a wall line, centered at `at` along it
interface Gap {
  at: number
  w?: number
}

const PLOT = { x0: -10, z0: -20, x1: 10, z1: 16 }
const HOUSE = { x0: -8, z0: -7, x1: 8, z1: 3 }
const WALL_H = 2.6
const WALL_T = 0.2
const DOOR_W = 1.4
const GATE_W = 2
const HEDGE_H = 1
const PATH_W = 1.2
const MIN_SEGMENT_M = 0.05
// a hung thing touches its wall's face: the box test allows for rounding
const TOUCH_M = 0.01
const SETUP_Z = -6.55
// the lamps hang this far below the ceiling, and light this far around
const LAMP_DROP_M = 0.3
const LAMP_RANGE_M = 7
const BED = { w: 1.2, h: 0.45, d: 2.4, color: 0x6b4a2b }
const CHAIR = { w: 0.5, h: 0.45, d: 0.5, color: 0x8a5a2b }
// the waiting chairs along the Consultation room's outer wall
const CHAIR_X = -7.55
const CHAIR_Z_LIST = [-0.6, 0.2, 1, 1.8]
// a seated Patient stands this far east of the chair's center before sitting down: Sit_Chair_Idle moves the hips back over the seat
const SEAT_OFFSET_M = 0.25
// the standing spots along the Consultation room's south wall, either side of its door, for Patients past the 4th
const STANDING_X_LIST = [-6.8, -6.1, -5.4, -3, -2.3, -1.6, -0.9]
const STANDING_Z = 2.5
const TABLE = { w: 1, h: 0.9, d: 0.6 }
// a plant is 6 tufts in two rows along its Bed
const TUFT_OFFSET_LIST = [-0.8, 0, 0.8].flatMap(z => [[-0.3, z], [0.3, z]])

const COLOR = {
  ground: 0x7fae5a,
  wall: 0xe8dcc4,
  roof: 0xa0522d,
  floor: 0xc9a77c,
  hedge: 0x3f6f2f,
  path: 0xd8c8a0,
  road: 0x606060,
  mat: 0x8b6b4a,
  parcel: 0xc19a6b,
  lamp: 0xffd9a0,
}

/**
 * Builds the Plot from primitive shapes: the hedge and gate, the path, the house with its rooms, the Garden's Beds and the furniture.
 * @returns The Plot's meshes, sorted by what the navmesh and the camera need
 * @example
 * ```typescript
 * const plot = BUILD_PLOT()
 * scene.add(plot.group)
 * ```
 */
export function BUILD_PLOT (): Plot {
  const group = new Group()
  const navInputList: Mesh[] = []
  const colliderList: Mesh[] = []
  const thingMeshList: Mesh[] = []
  const plantById = new Map<string, { group: Group, material: MeshStandardMaterial }>()
  const setupMaterialById = new Map<string, MeshStandardMaterial>()

  function addBox (_: Box): Mesh<BoxGeometry, MeshStandardMaterial> {
    const { w, h, d, x, z, color } = _
    const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial({ color }))
    mesh.position.set(x, (_.y ?? 0) + h / 2, z)
    group.add(mesh)
    return mesh
  }

  // walls, the hedge and furniture: walking goes around them, and the camera stays in front of them
  function addSolid (_: Box): Mesh<BoxGeometry, MeshStandardMaterial> {
    const mesh = addBox(_)
    navInputList.push(mesh)
    colliderList.push(mesh)
    return mesh
  }

  // a clickable piece of furniture
  function addThing (_: Box & PanelTarget): void {
    const mesh = addSolid(_)
    mesh.userData = { kind: _.kind, id: _.id }
    thingMeshList.push(mesh)
    if (_.kind === 'setup') {
      setupMaterialById.set(_.id, mesh.material)
    }
  }

  // a clickable object hung on the south face of the wall running east-west at `wallZ`: it blocks nothing on the floor
  function addOnWall (_: Omit<Box, 'z'> & PanelTarget & { wallZ: number }): Mesh {
    const mesh = addBox({ ..._, z: _.wallZ + WALL_T / 2 + _.d / 2 })
    mesh.userData = { kind: _.kind, id: _.id }
    thingMeshList.push(mesh)
    return mesh
  }

  // an axis-aligned wall from `from` to `to`, cut by its gaps (in ascending order)
  function addWallLine (_: { from: Point, to: Point, gapList?: Gap[], h?: number, color?: number }): Mesh[] {
    const bAlongX = _.from.z === _.to.z
    const h = _.h ?? WALL_H
    const color = _.color ?? COLOR.wall
    const fixed = bAlongX ? _.from.z : _.from.x
    const end = (bAlongX ? _.to.x : _.to.z) + WALL_T / 2
    const cutList = (_.gapList ?? []).map(gap => ({ from: gap.at - (gap.w ?? DOOR_W) / 2, to: gap.at + (gap.w ?? DOOR_W) / 2 }))
    const meshList: Mesh[] = []
    let start = (bAlongX ? _.from.x : _.from.z) - WALL_T / 2
    for (const cut of [...cutList, { from: end, to: end }]) {
      const length = cut.from - start
      if (length > MIN_SEGMENT_M) {
        const mid = start + length / 2
        meshList.push(addSolid(bAlongX ? { w: length, h, d: WALL_T, x: mid, z: fixed, color } : { w: WALL_T, h, d: length, x: fixed, z: mid, color }))
      }
      start = cut.to
    }
    return meshList
  }

  // the four sides of a rectangle, the north and south ones cut by their gaps
  function addWallRectangle (_: typeof PLOT & { northGapList: Gap[], southGapList: Gap[], h?: number, color?: number }): Mesh[] {
    const { x0, z0, x1, z1, h, color } = _
    return [
      ...addWallLine({ from: { x: x0, z: z0 }, to: { x: x1, z: z0 }, gapList: _.northGapList, h, color }),
      ...addWallLine({ from: { x: x0, z: z1 }, to: { x: x1, z: z1 }, gapList: _.southGapList, h, color }),
      ...addWallLine({ from: { x: x0, z: z0 }, to: { x: x0, z: z1 }, h, color }),
      ...addWallLine({ from: { x: x1, z: z0 }, to: { x: x1, z: z1 }, h, color }),
    ]
  }

  // decoration: flat strips you walk over
  function addPath (pointList: Point[]): void {
    for (const [index, to] of pointList.entries()) {
      const from = pointList[index - 1]
      if (IS_SET(from)) {
        addBox({ w: Math.abs(to.x - from.x) + PATH_W, h: 0.02, d: Math.abs(to.z - from.z) + PATH_W, x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, color: COLOR.path })
      }
    }
  }

  // the ground runs past the hedge to the horizon; only the Plot's own ground is walkable
  const ground = new Mesh(new PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: COLOR.ground }))
  group.add(ground)
  colliderList.push(ground)
  const plotGround = new Mesh(new PlaneGeometry(PLOT.x1 - PLOT.x0, PLOT.z1 - PLOT.z0).rotateX(-Math.PI / 2).translate((PLOT.x0 + PLOT.x1) / 2, 0, (PLOT.z0 + PLOT.z1) / 2))
  plotGround.visible = false
  group.add(plotGround)
  navInputList.push(plotGround)

  // the hedge, with the gate Patients come in by, and the road past it
  addWallRectangle({ ...PLOT, northGapList: [], southGapList: [{ at: -4, w: GATE_W }], h: HEDGE_H, color: COLOR.hedge })
  // lower than the path's 0.02, so the path's end lies on it instead of flickering in the same plane
  addBox({ w: 26, h: 0.01, d: 4, x: 0, z: 18.5, color: COLOR.road })
  addPath([{ x: -4, z: 16 }, { x: -4, z: 3 }])
  addPath([{ x: -4, z: 6 }, { x: 4, z: 6 }, { x: 4, z: 3 }])

  // the house: the Consultation room's door and the front door on the south side, the back door to the Garden on the north side
  addBox({ w: HOUSE.x1 - HOUSE.x0, h: 0.01, d: HOUSE.z1 - HOUSE.z0, x: (HOUSE.x0 + HOUSE.x1) / 2, z: (HOUSE.z0 + HOUSE.z1) / 2, color: COLOR.floor })
  const houseWallList = [
    ...addWallRectangle({ ...HOUSE, northGapList: [{ at: 0 }], southGapList: [{ at: -4 }, { at: 4 }] }),
    // the Laboratory behind the front rooms, joined to the living room only
    ...addWallLine({ from: { x: HOUSE.x0, z: -2 }, to: { x: HOUSE.x1, z: -2 }, gapList: [{ at: 5.5 }] }),
    // the Consultation room (west) and the living room (east)
    ...addWallLine({ from: { x: 0, z: -2 }, to: { x: 0, z: HOUSE.z1 }, gapList: [{ at: 0.5 }] }),
  ]
  const roof = addBox({ w: HOUSE.x1 - HOUSE.x0 + 0.6, h: 0.2, d: HOUSE.z1 - HOUSE.z0 + 0.6, x: (HOUSE.x0 + HOUSE.x1) / 2, y: WALL_H, z: (HOUSE.z0 + HOUSE.z1) / 2, color: COLOR.roof })
  colliderList.push(roof)

  // the Laboratory: the 5 Setup spots along the back wall, either side of the back door
  addThing({ kind: 'setup', id: 'drying-rack', w: 1.5, h: 1.6, d: 0.5, x: -6, z: -6.6, color: 0xc8a060 })
  addThing({ kind: 'setup', id: 'mortar-and-pestle', ...TABLE, x: -4, z: SETUP_Z, color: 0x8a8a8a })
  addThing({ kind: 'setup', id: 'teapot', ...TABLE, x: -2.2, z: SETUP_Z, color: 0x7a4a3a })
  addThing({ kind: 'setup', id: 'maceration-jar', ...TABLE, x: 2.2, z: SETUP_Z, color: 0x6a8fb0 })
  addThing({ kind: 'setup', id: 'still', w: 1, h: 1.5, d: 1, x: 4.5, z: -6.35, color: 0xb87333 })

  // the Consultation room: the desk, the calendar and clock on the wall shared with the Laboratory, the 4 waiting chairs along the outer wall
  addSolid({ w: 1.4, h: 0.75, d: 0.7, x: -3.5, z: -0.5, color: CHAIR.color })
  const calendar = addOnWall({ kind: 'calendar', id: 'calendar', w: 0.6, h: 0.5, d: 0.05, x: -6.2, y: 1.2, wallZ: -2, color: 0xffffff })
  const clock = addOnWall({ kind: 'clock', id: 'clock', w: 0.35, h: 0.35, d: 0.05, x: -5.3, y: 1.3, wallZ: -2, color: 0x303030 })
  const hungList = [calendar, clock]
  for (const z of CHAIR_Z_LIST) {
    addSolid({ ...CHAIR, x: CHAIR_X, z })
  }
  // seated facing east, their back to the wall; standing facing north, into the room
  const waitingSpotList = [
    ...CHAIR_Z_LIST.map(z => ({ position: new Vector3(CHAIR_X + SEAT_OFFSET_M, 0, z), yaw: Math.PI / 2, bSeated: true })),
    ...STANDING_X_LIST.map(x => ({ position: new Vector3(x, 0, STANDING_Z), yaw: Math.PI, bSeated: false })),
  ]

  // the living room: the Couch; the Parcel spot is the mat just outside the front door
  addThing({ kind: 'couch', id: 'couch', w: 0.9, h: 0.9, d: 2, x: 7.45, z: 0.5, color: 0x6a5acd })
  addBox({ w: 0.9, h: 0.01, d: 0.6, x: 5.3, z: 3.7, color: COLOR.mat })
  // left out of the navmesh, which is built once, so the doorstep stays walkable whether a Parcel waits or not
  const parcel = addBox({ w: 0.5, h: 0.35, d: 0.4, x: 5.3, y: 0.01, z: 3.7, color: COLOR.parcel })
  parcel.userData = { kind: 'parcel', id: 'parcel' }
  thingMeshList.push(parcel)

  // the Garden: 6 Beds in one row, 3 m apart
  // each Bed's plant: its tufts click as the Bed, and stay out of the navmesh and the camera's colliders
  const tuftGeometry = new ConeGeometry(0.16, 0.5, 6).translate(0, 0.25, 0)
  for (const [index, x] of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].entries()) {
    const id = `bed-${index + 1}`
    addThing({ kind: 'bed', id, ...BED, x, z: -12 })
    const plant = new Group()
    const material = new MeshStandardMaterial()
    for (const [tuftX = 0, tuftZ = 0] of TUFT_OFFSET_LIST) {
      const tuft = new Mesh(tuftGeometry, material)
      tuft.position.set(tuftX, 0, tuftZ)
      tuft.userData = { kind: 'bed', id }
      plant.add(tuft)
    }
    plant.position.set(x, BED.h, -12)
    group.add(plant)
    plantById.set(id, { group: plant, material })
  }

  // one lamp in each front room, two along the Laboratory; without shadows, their light also spills on the ground outside, like light from the windows
  const lampList = [[-4, 0.5], [4, 0.5], [-4, -4.5], [4, -4.5]].map(([x = 0, z = 0]) => {
    const lamp = new PointLight(COLOR.lamp, 0, LAMP_RANGE_M)
    lamp.position.set(x, WALL_H - LAMP_DROP_M, z)
    group.add(lamp)
    return lamp
  })

  const wallList = houseWallList.map(mesh => {
    const box = new Box3().setFromObject(mesh)
    return { mesh, box, hungList: hungList.filter(each => box.intersectsBox(new Box3().setFromObject(each).expandByScalar(TOUCH_M))) }
  })
  const house = { box: new Box3(new Vector3(HOUSE.x0, 0, HOUSE.z0), new Vector3(HOUSE.x1, WALL_H, HOUSE.z1)), roof, wallList }

  const thingList = thingMeshList.map(mesh => ({ ...mesh.userData as PanelTarget, box: new Box3().setFromObject(mesh), mesh }))

  // the gate is at x -4 on the hedge's south side (z 16), and so is the Consultation room's door on the house's (z 3)
  const patientRoute = [new Vector3(-4, 0, 16.5), new Vector3(-4, 0, 3.8), new Vector3(-4, 0, 2.2)]

  return { group, navInputList, colliderList, start: new Vector3(4, 0, 5), house, thingList, plantById, setupMaterialById, parcel, calendar, clock, lampList, patientRoute, waitingSpotList }
}
