import { IS_SET } from 'cme-utils'
import type { BufferGeometry, Material, Object3D } from 'three'
import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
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
  // the Beds' ids, and what grows on one: 6 of a model from props.glb, `height` m high at most, or nothing for ''; false until props.glb loads, so the scene tries again
  bedIdList: string[]
  setPlant: (_: { bedId: string, model: string, height: number }) => boolean
  // each Setup's materials, by Setup id, which the scene shows faintly while not installed and lights while busy; empty until props.glb loads
  setupMaterialById: Map<string, MeshStandardMaterial[]>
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

interface Place extends Point {
  w: number
  h: number
  d: number
  // the bottom's height; boxes stand on the ground by default
  y?: number
}

// a plain color, or a tiling material, the box's UVs then in meters
type Box = Place & ({ color: number } | { material: Material | Material[] })

// a model from props.glb, filling its place and standing on its bottom
interface Prop extends Place {
  name: string
  // quarter turns from facing south (+z), away from a north wall
  turn?: number
  // keeps the model's proportions, as large as fits, instead of stretching it to the place
  bUniform?: boolean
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
const BED = { w: 1.2, h: 0.45, d: 2.4 }
const CHAIR = { w: 0.5, h: 0.45, d: 0.5 }
// the chair's model, back included, against the wall
const CHAIR_PROP = { w: 0.68, h: 1, d: 0.6 }
// the waiting chairs along the Consultation room's outer wall
const CHAIR_X = -7.55
const CHAIR_Z_LIST = [-0.6, 0.2, 1, 1.8]
// a seated Patient stands this far east of the chair's center before sitting down: Sit_Chair_Idle moves the hips back over the seat
const SEAT_OFFSET_M = 0.25
// the standing spots along the Consultation room's south wall, either side of its door, for Patients past the 4th
const STANDING_X_LIST = [-6.8, -6.1, -5.4, -3, -2.3, -1.6, -0.9]
const STANDING_Z = 2.5
const TABLE = { w: 1, h: 0.9, d: 0.6 }
// a plant is 6 tufts in two rows along its Bed, each in a place this wide and deep
const TUFT_OFFSET_LIST = [-0.8, 0, 0.8].flatMap(z => [[-0.3, z], [0.3, z]])
const TUFT = { w: 0.5, d: 0.7 }
// a Setup's table, with its tool on top
const TABLE_TOP_M = 0.75
// the Drying rack's herbs: 3 leafy bunches on each of its shelves' boards, which the shelves model puts 0.37 m and 1.6 m up
const DRYING_BUNCH_LIST = [0.37, 1.6].flatMap(y => [-6.45, -6, -5.55].map(x => ({ name: 'crops_leafsStageB', w: 0.3, h: 0.3, d: 0.3, x, y, z: -6.6, bUniform: true })))
// the furniture, Setups and plants, one root node each, by model name: from KayKit's Furniture, Restaurant and Dungeon packs and Kenney's Nature Kit, all CC0
const PROPS_URL = 'models/props.glb'
// a texture seen at a grazing angle stays sharp; the GPU caps it to what it has
const ANISOTROPY = 8
const UP = new Vector3(0, 1, 0)

const LAMP_COLOR = 0xffd9a0

// the tiling photo textures in public/textures/, from ambientCG (the Grass ones) and Poly Haven, all CC0, with the meters one tile covers
const TEXTURE = {
  grass: { name: 'Grass004', tileM: 2 },
  hedge: { name: 'Grass001', tileM: 1 },
  path: { name: 'gravel_floor', tileM: 1.5 },
  road: { name: 'asphalt_01', tileM: 2 },
  floor: { name: 'wood_floor', tileM: 1.7 },
  wall: { name: 'plastered_wall', tileM: 2 },
  roof: { name: 'clay_roof_tiles', tileM: 2 },
  soil: { name: 'farm_soil', tileM: 1.5 },
  planks: { name: 'wooden_planks', tileM: 1 },
}

/**
 * Sets a box's or a plane's UVs in meters along each face, so a tiling texture keeps its scale whatever the size.
 * @param v - The geometry, with its normals
 * @returns The same geometry
 * @example
 * ```typescript
 * WORLD_UV(new BoxGeometry(4, 2.6, 0.2)) // the long face's UVs run 0 to 4 and 0 to 2.6
 * ```
 */
function WORLD_UV<T extends BufferGeometry> (v: T): T {
  const { position, normal, uv } = v.attributes
  if (IS_SET(position) && IS_SET(normal) && IS_SET(uv)) {
    for (const index of Array(position.count).keys()) {
      const bTop = Math.abs(normal.getY(index)) > 0.5
      const bEastWest = Math.abs(normal.getX(index)) > 0.5
      uv.setXY(index, bEastWest ? position.getZ(index) : position.getX(index), bTop ? position.getZ(index) : position.getY(index))
    }
  }
  return v
}

/**
 * A copy of a model, turned, scaled and moved to fill a place and stand on its bottom.
 * @param _ - The model and its place
 * @param _.template - The model, at the origin, unturned and unscaled
 * @param _.prop - The place, the turn, and whether the model keeps its proportions
 * @returns The placed copy, sharing the model's geometry and materials
 * @example
 * ```typescript
 * group.add(PLACE_PROP({ template: couch, prop: { name: 'couch', w: 0.9, h: 0.85, d: 2, x: 7.45, z: 0.5, turn: -1 } }))
 * ```
 */
function PLACE_PROP (_: { template: Object3D, prop: Prop }): Object3D {
  const { prop } = _
  const model = _.template.clone()
  const bounds = new Box3().setFromObject(model)
  const bSideways = (prop.turn ?? 0) % 2 !== 0
  // the place's size along the model's own axes
  const scale = new Vector3(bSideways ? prop.d : prop.w, prop.h, bSideways ? prop.w : prop.d).divide(bounds.getSize(new Vector3()))
  if (prop.bUniform ?? false) {
    scale.setScalar(Math.min(scale.x, scale.y, scale.z))
  }
  model.scale.copy(scale)
  model.rotation.y = (prop.turn ?? 0) * Math.PI / 2
  // the model's bottom center, scaled and turned, lands on the place's
  const bottom = bounds.getCenter(new Vector3()).setY(bounds.min.y).multiply(scale).applyAxisAngle(UP, model.rotation.y)
  model.position.set(prop.x, prop.y ?? 0, prop.z).sub(bottom)
  return model
}

/**
 * Builds the Plot: the hedge and gate, the path, the house with its rooms and the Garden's Beds from textured boxes, and the furniture, Setups and plants from props.glb once it loads.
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
  const plantById = new Map<string, Group>()
  const setupMaterialById = new Map<string, MeshStandardMaterial[]>()
  const textureLoader = new TextureLoader()
  // never drawn, yet raycast, walked around and pulling the camera in: the boxes the props stand in
  const hidden = new MeshBasicMaterial({ visible: false })
  // props.glb's scene once loaded, and the props waiting for it: each in its parent, clicking as its owner, and a Setup's copying their materials into its list
  let propScene: Object3D | null = null
  const pendingPropList: Array<Prop & { parent: Object3D, owner?: Mesh, materialList?: MeshStandardMaterial[] }> = []

  function textured (_: { name: string, tileM: number, color?: number }): MeshStandardMaterial {
    const map = textureLoader.load(`textures/${_.name}.jpg`)
    map.wrapS = RepeatWrapping
    map.wrapT = RepeatWrapping
    map.repeat.setScalar(1 / _.tileM)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = ANISOTROPY
    return new MeshStandardMaterial({ map, color: _.color ?? 0xffffff })
  }

  function addBox (_: Box): Mesh<BoxGeometry> {
    const { w, h, d, x, z } = _
    const bTiled = 'material' in _
    const geometry = new BoxGeometry(w, h, d)
    const mesh = new Mesh(bTiled ? WORLD_UV(geometry) : geometry, bTiled ? _.material : new MeshStandardMaterial({ color: _.color }))
    mesh.position.set(x, (_.y ?? 0) + h / 2, z)
    group.add(mesh)
    return mesh
  }

  // walls, the hedge and furniture: walking goes around them, and the camera stays in front of them
  function addSolid (_: Box): Mesh<BoxGeometry> {
    const mesh = addBox(_)
    navInputList.push(mesh)
    colliderList.push(mesh)
    return mesh
  }

  // a clickable piece of furniture
  function addThing (_: Box & PanelTarget): Mesh {
    const mesh = addSolid(_)
    mesh.userData = { kind: _.kind, id: _.id }
    thingMeshList.push(mesh)
    return mesh
  }

  // a Setup spot: its box, and its props, with their own materials for the scene to fade and light
  function addSetup (_: Place & { id: string, propList: Prop[] }): void {
    const owner = addThing({ ..._, kind: 'setup', material: hidden })
    const materialList: MeshStandardMaterial[] = []
    setupMaterialById.set(_.id, materialList)
    pendingPropList.push(..._.propList.map(prop => ({ ...prop, parent: group, owner, materialList })))
  }

  // each Bed's plant: 6 of the model, each at most `height` m high in its tuft's place, clicking as the Bed
  function setPlant (_: { bedId: string, model: string, height: number }): boolean {
    const plant = plantById.get(_.bedId)
    const template = propScene?.getObjectByName(_.model)
    const bReady = _.model === '' || IS_SET(template)
    if (bReady && IS_SET(plant)) {
      plant.clear()
    }
    if (IS_SET(template) && IS_SET(plant)) {
      for (const [x = 0, z = 0] of TUFT_OFFSET_LIST) {
        const tuft = PLACE_PROP({ template, prop: { name: _.model, ...TUFT, h: _.height, x, z, bUniform: true } })
        tuft.traverse(object => { object.userData = { kind: 'bed', id: _.bedId } })
        plant.add(tuft)
      }
    }
    return bReady
  }

  // a clickable object hung on the south face of the wall running east-west at `wallZ`: it blocks nothing on the floor
  function addOnWall (_: Omit<Place, 'z'> & { color: number } & PanelTarget & { wallZ: number }): Mesh {
    const mesh = addBox({ ..._, z: _.wallZ + WALL_T / 2 + _.d / 2 })
    mesh.userData = { kind: _.kind, id: _.id }
    thingMeshList.push(mesh)
    return mesh
  }

  // an axis-aligned wall from `from` to `to`, cut by its gaps (in ascending order)
  function addWallLine (_: { from: Point, to: Point, gapList?: Gap[], h?: number, material?: Material }): Mesh[] {
    const bAlongX = _.from.z === _.to.z
    const h = _.h ?? WALL_H
    const material = _.material ?? wallMaterial
    const fixed = bAlongX ? _.from.z : _.from.x
    const end = (bAlongX ? _.to.x : _.to.z) + WALL_T / 2
    const cutList = (_.gapList ?? []).map(gap => ({ from: gap.at - (gap.w ?? DOOR_W) / 2, to: gap.at + (gap.w ?? DOOR_W) / 2 }))
    const meshList: Mesh[] = []
    let start = (bAlongX ? _.from.x : _.from.z) - WALL_T / 2
    for (const cut of [...cutList, { from: end, to: end }]) {
      const length = cut.from - start
      if (length > MIN_SEGMENT_M) {
        const mid = start + length / 2
        meshList.push(addSolid(bAlongX ? { w: length, h, d: WALL_T, x: mid, z: fixed, material } : { w: WALL_T, h, d: length, x: fixed, z: mid, material }))
      }
      start = cut.to
    }
    return meshList
  }

  // the four sides of a rectangle, the north and south ones cut by their gaps
  function addWallRectangle (_: typeof PLOT & { northGapList: Gap[], southGapList: Gap[], h?: number, material?: Material }): Mesh[] {
    const { x0, z0, x1, z1, h, material } = _
    return [
      ...addWallLine({ from: { x: x0, z: z0 }, to: { x: x1, z: z0 }, gapList: _.northGapList, h, material }),
      ...addWallLine({ from: { x: x0, z: z1 }, to: { x: x1, z: z1 }, gapList: _.southGapList, h, material }),
      ...addWallLine({ from: { x: x0, z: z0 }, to: { x: x0, z: z1 }, h, material }),
      ...addWallLine({ from: { x: x1, z: z0 }, to: { x: x1, z: z1 }, h, material }),
    ]
  }

  // decoration: flat strips you walk over
  function addPath (pointList: Point[]): void {
    for (const [index, to] of pointList.entries()) {
      const from = pointList[index - 1]
      if (IS_SET(from)) {
        addBox({ w: Math.abs(to.x - from.x) + PATH_W, h: 0.02, d: Math.abs(to.z - from.z) + PATH_W, x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, material: pathMaterial })
      }
    }
  }

  const wallMaterial = textured(TEXTURE.wall)
  const pathMaterial = textured(TEXTURE.path)

  // the ground runs past the hedge to the horizon; only the Plot's own ground is walkable
  const ground = new Mesh(WORLD_UV(new PlaneGeometry(200, 200).rotateX(-Math.PI / 2)), textured(TEXTURE.grass))
  group.add(ground)
  colliderList.push(ground)
  const plotGround = new Mesh(new PlaneGeometry(PLOT.x1 - PLOT.x0, PLOT.z1 - PLOT.z0).rotateX(-Math.PI / 2).translate((PLOT.x0 + PLOT.x1) / 2, 0, (PLOT.z0 + PLOT.z1) / 2))
  plotGround.visible = false
  group.add(plotGround)
  navInputList.push(plotGround)

  // the hedge, with the gate Patients come in by, and the road past it
  addWallRectangle({ ...PLOT, northGapList: [], southGapList: [{ at: -4, w: GATE_W }], h: HEDGE_H, material: textured(TEXTURE.hedge) })
  // lower than the path's 0.02, so the path's end lies on it instead of flickering in the same plane
  addBox({ w: 26, h: 0.01, d: 4, x: 0, z: 18.5, material: textured(TEXTURE.road) })
  addPath([{ x: -4, z: 16 }, { x: -4, z: 3 }])
  addPath([{ x: -4, z: 6 }, { x: 4, z: 6 }, { x: 4, z: 3 }])

  // the house: the Consultation room's door and the front door on the south side, the back door to the Garden on the north side
  addBox({ w: HOUSE.x1 - HOUSE.x0, h: 0.01, d: HOUSE.z1 - HOUSE.z0, x: (HOUSE.x0 + HOUSE.x1) / 2, z: (HOUSE.z0 + HOUSE.z1) / 2, material: textured(TEXTURE.floor) })
  const houseWallList = [
    ...addWallRectangle({ ...HOUSE, northGapList: [{ at: 0 }], southGapList: [{ at: -4 }, { at: 4 }] }),
    // the Laboratory behind the front rooms, joined to the living room only
    ...addWallLine({ from: { x: HOUSE.x0, z: -2 }, to: { x: HOUSE.x1, z: -2 }, gapList: [{ at: 5.5 }] }),
    // the Consultation room (west) and the living room (east)
    ...addWallLine({ from: { x: 0, z: -2 }, to: { x: 0, z: HOUSE.z1 }, gapList: [{ at: 0.5 }] }),
  ]
  const roof = addBox({ w: HOUSE.x1 - HOUSE.x0 + 0.6, h: 0.2, d: HOUSE.z1 - HOUSE.z0 + 0.6, x: (HOUSE.x0 + HOUSE.x1) / 2, y: WALL_H, z: (HOUSE.z0 + HOUSE.z1) / 2, material: textured(TEXTURE.roof) })
  colliderList.push(roof)

  // the Laboratory: the 5 Setup spots along the back wall, either side of the back door; the tools stand on tables, the Drying rack's shelves and the Still on the floor
  function table (x: number): Prop {
    return { name: 'table_small', w: TABLE.w, h: TABLE_TOP_M, d: TABLE.d, x, z: SETUP_Z }
  }
  addSetup({ id: 'drying-rack', w: 1.5, h: 1.6, d: 0.5, x: -6, z: -6.6, propList: [{ name: 'shelves', w: 1.5, h: 1.6, d: 0.5, x: -6, z: -6.6 }, ...DRYING_BUNCH_LIST] })
  addSetup({ id: 'mortar-and-pestle', ...TABLE, x: -4, z: SETUP_Z, propList: [table(-4), { name: 'bowl', w: 0.4, h: 0.15, d: 0.4, x: -4, y: TABLE_TOP_M, z: SETUP_Z, bUniform: true }] })
  addSetup({ id: 'teapot', ...TABLE, x: -2.2, z: SETUP_Z, propList: [table(-2.2), { name: 'pot_A', w: 0.5, h: 0.2, d: 0.4, x: -2.2, y: TABLE_TOP_M, z: SETUP_Z, bUniform: true }] })
  addSetup({ id: 'maceration-jar', ...TABLE, x: 2.2, z: SETUP_Z, propList: [table(2.2), { name: 'jar_A_large', w: 0.3, h: 0.45, d: 0.3, x: 2.2, y: TABLE_TOP_M, z: SETUP_Z, bUniform: true }] })
  addSetup({ id: 'still', w: 1, h: 1.5, d: 1, x: 4.5, z: -6.35, propList: [{ name: 'stove_single', w: 0.9, h: 0.6, d: 0.9, x: 4.5, z: -6.35 }, { name: 'pot_large', w: 0.8, h: 0.5, d: 0.6, x: 4.5, y: 0.6, z: -6.35, bUniform: true }] })

  // the Consultation room: the desk, the calendar and clock on the wall shared with the Laboratory, the 4 waiting chairs along the outer wall
  addSolid({ w: 1.4, h: 0.75, d: 0.7, x: -3.5, z: -0.5, material: hidden })
  pendingPropList.push({ name: 'table_medium', w: 1.4, h: 0.75, d: 0.7, x: -3.5, z: -0.5, parent: group })
  const calendar = addOnWall({ kind: 'calendar', id: 'calendar', w: 0.6, h: 0.5, d: 0.05, x: -6.2, y: 1.2, wallZ: -2, color: 0xffffff })
  const clock = addOnWall({ kind: 'clock', id: 'clock', w: 0.35, h: 0.35, d: 0.05, x: -5.3, y: 1.3, wallZ: -2, color: 0x303030 })
  const hungList = [calendar, clock]
  // the chairs face east, their backs to the wall, and stand taller than the seats they block
  for (const z of CHAIR_Z_LIST) {
    addSolid({ ...CHAIR, x: CHAIR_X, z, material: hidden })
    pendingPropList.push({ name: 'chair_A_wood', ...CHAIR_PROP, x: CHAIR_X, z, turn: 1, parent: group })
  }
  // seated facing east, their back to the wall; standing facing north, into the room
  const waitingSpotList = [
    ...CHAIR_Z_LIST.map(z => ({ position: new Vector3(CHAIR_X + SEAT_OFFSET_M, 0, z), yaw: Math.PI / 2, bSeated: true })),
    ...STANDING_X_LIST.map(x => ({ position: new Vector3(x, 0, STANDING_Z), yaw: Math.PI, bSeated: false })),
  ]

  // the living room: the Couch, facing west; the Parcel spot is the mat just outside the front door
  const couch = addThing({ kind: 'couch', id: 'couch', w: 0.9, h: 0.9, d: 2, x: 7.45, z: 0.5, material: hidden })
  pendingPropList.push({ name: 'couch_pillows', w: 0.9, h: 0.85, d: 2, x: 7.45, z: 0.5, turn: -1, parent: group, owner: couch })
  pendingPropList.push({ name: 'rug_rectangle_A', w: 0.9, h: 0.01, d: 0.6, x: 5.3, z: 3.7, parent: group })
  // left out of the navmesh, which is built once, so the doorstep stays walkable whether a Parcel waits or not; its crate is its child, shown with it
  const parcel = addBox({ w: 0.5, h: 0.35, d: 0.4, x: 5.3, y: 0.01, z: 3.7, material: hidden })
  parcel.userData = { kind: 'parcel', id: 'parcel' }
  thingMeshList.push(parcel)
  pendingPropList.push({ name: 'box_small', w: 0.5, h: 0.35, d: 0.4, x: 0, y: -0.175, z: 0, parent: parcel, owner: parcel })

  // the Garden: 6 Beds in one row, 3 m apart, soil in a frame of planks
  // each Bed's plant stays out of the navmesh and the camera's colliders
  const planks = textured(TEXTURE.planks)
  const bedMaterialList = [planks, planks, textured(TEXTURE.soil), planks, planks, planks]
  for (const [index, x] of [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].entries()) {
    const id = `bed-${index + 1}`
    addThing({ kind: 'bed', id, ...BED, x, z: -12, material: bedMaterialList })
    const plant = new Group()
    plant.position.set(x, BED.h, -12)
    group.add(plant)
    plantById.set(id, plant)
  }

  new GLTFLoader().loadAsync(PROPS_URL).then(gltf => {
    for (const prop of pendingPropList) {
      const template = gltf.scene.getObjectByName(prop.name)
      if (!IS_SET(template)) {
        throw new Error(`props.glb lacks ${prop.name}`)
      }
      const model = PLACE_PROP({ template, prop })
      model.traverse(object => {
        object.userData = prop.owner?.userData ?? {}
        if (IS_SET(prop.materialList) && object instanceof Mesh && object.material instanceof MeshStandardMaterial) {
          object.material = object.material.clone()
          prop.materialList.push(object.material)
        }
      })
      prop.parent.add(model)
    }
    propScene = gltf.scene
  }).catch((error: unknown) => { console.error('props.glb failed to load: the furniture, Setups and plants stay invisible', error) })

  // one lamp in each front room, two along the Laboratory; without shadows, their light also spills on the ground outside, like light from the windows
  const lampList = [[-4, 0.5], [4, 0.5], [-4, -4.5], [4, -4.5]].map(([x = 0, z = 0]) => {
    const lamp = new PointLight(LAMP_COLOR, 0, LAMP_RANGE_M)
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

  return { group, navInputList, colliderList, start: new Vector3(4, 0, 5), house, thingList, bedIdList: [...plantById.keys()], setPlant, setupMaterialById, parcel, calendar, clock, lampList, patientRoute, waitingSpotList }
}
