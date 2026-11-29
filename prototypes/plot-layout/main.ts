// PROTOTYPE, throwaway (#16): how is the Plot laid out, and how do interiors work with the shoulder camera?
// Three Plot layouts, one per ?variant= (A, B, C): switch with the bottom bar or [ and ] (the two keys right of P).
// Walls, roof and labels are live controls in the panel; M or "overview" shows the whole Plot from above.
// Camera, click-to-move, keys and reach keep the values #8 settled (branch prototype/camera-feel).
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import GUI from 'lil-gui'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { init, NavMeshQuery } from '@recast-navigation/core'
import type { Vector3 as NavPoint } from '@recast-navigation/core'
import { threeToSoloNavMesh, NavMeshHelper } from '@recast-navigation/three'
import { IS_AN_ARRAY_AND_NOT_EMPTY, IS_SET } from 'cme-utils'

declare global {
  interface Navigator {
    // Keyboard Lock API, Chromium only
    keyboard?: { lock: (keyCodeList: string[]) => Promise<void> }
  }
}

type Side = 'n' | 's' | 'e' | 'w'
type Solid = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>

interface Point { x: number, z: number }
interface BoxSpec extends Point { w: number, h: number, d: number, y?: number, color: number }
interface ThingSpec extends BoxSpec { name: string, bEmpty?: boolean, bOnWall?: boolean }
interface Gap { at: number, w?: number }
interface Bounds { x0: number, z0: number, x1: number, z1: number }
interface House extends Bounds { name: string, roof: Solid }
// axis: the coordinate that tells which side of the wall a point is on
interface Wall { mesh: Solid, house: House, axis: 'x' | 'z', at: number, h: number, bCut: boolean }
interface Thing { name: string, mesh: Solid, box: THREE.Box3, label: CSS2DObject, bBlocks: boolean, bOnWall: boolean, wall: Wall | null }
interface Layout extends Bounds { name: string, gateSide: Side, gateAt: number, gate: Point, wait: Point, start: Point }

CameraControls.install({ THREE })
const ACTION = CameraControls.ACTION
const DEG = THREE.MathUtils.DEG2RAD
const { clamp } = THREE.MathUtils

// settled by #8
const SETTLED = {
  minDist: 1.5,
  maxDist: 8,
  targetHeight: 1.5,
  shoulderX: 0.6,
  shoulderY: 0.2,
  smoothTime: 0.15,
  draggingSmoothTime: 0.08,
  minPolarDeg: 20,
  maxPolarDeg: 100,
  hFov: 110,
  vFovMax: 100,
  dprCap: 1.5,
  tapMaxMs: 250,
  tapMaxPx: 8,
  speed: 3.5,
  turnRate: 12,
  reach: 1.2,
  coneDeg: 30,
}

// the live controls ride in the URL, so they survive switching layouts
const params = new URLSearchParams(location.search)
const tune = {
  walls: params.get('walls') ?? 'cutaway',
  roof: params.get('roof') ?? 'hide inside',
  labels: params.get('labels') ?? 'rooms + nearby things',
  bShowNavMesh: false,
}

const WALL_H = 2.6
const WALL_T = 0.2
const DOOR_W = 1.4
const GATE_W = 2
const HEDGE_H = 1
const CUT_H = 0.3
const PATH_W = 1.2
const MIN_SEGMENT_M = 0.05
const EMPTY_OPACITY = 0.3
const FADED_OPACITY = 0.25
const LABEL_NEAR_M = 6
const WALKER_SPEED = 1.4
const WALKER_PAUSE_S = 2
const OVERVIEW_MAX_M = 80
const OVERVIEW_POLAR = 0.05
const MAX_FRAME_S = 0.1
const READOUT_EVERY_S = 0.5
const ARRIVED_M = 1e-3
const WALK_TARGET_GLOW = 0x804000
const FACED_GLOW = 0x203080

const COLOR = {
  ground: 0x7fae5a,
  wall: 0xe8dcc4,
  roof: 0xa0522d,
  floor: 0xc9a77c,
  hedge: 0x3f6f2f,
  path: 0xd8c8a0,
  road: 0x606060,
  soil: 0x6b4a2b,
  plant: 0x3c8c3c,
  furniture: 0x8a5a2b,
}
const BED = { w: 1.2, h: 0.45, d: 2.4, color: COLOR.soil }
const RACK = { name: 'Drying rack', w: 1.5, h: 1.6, d: 0.5, color: 0xc8a060 }
const TABLE = { w: 1, h: 0.9, d: 0.6 }
const MORTAR = { ...TABLE, name: 'Mortar and pestle', color: 0x8a8a8a }
const TEAPOT = { ...TABLE, name: 'Teapot', color: 0x7a4a3a }
const JAR = { ...TABLE, name: 'Maceration jar', color: 0x6a8fb0 }
const STILL = { name: 'Still', w: 1, h: 1.5, d: 1, color: 0xb87333 }
const COUCH = { name: 'Couch', w: 2, h: 0.9, d: 0.9, color: 0x6a5acd }
const PARCEL = { name: 'Parcel', w: 0.5, h: 0.4, d: 0.5, color: 0xb08860 }
const DESK = { w: 1.4, h: 0.75, d: 0.7, color: COLOR.furniture }
const CHAIR = { w: 0.5, h: 0.45, d: 0.5, color: COLOR.furniture }
const PATIENT_COLOR_LIST = [0xd87a3b, 0x3bb0a0, 0xa04ad8]
const PLANT_LIST = ['peppermint', 'chamomile', 'lemon balm']

function getElement (id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!IS_SET(element)) {
    throw new Error(`#${id} missing from index.html`)
  }
  return element
}

// ---------- renderer, camera, scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true })
document.body.prepend(renderer.domElement)
const labelRenderer = new CSS2DRenderer()
labelRenderer.domElement.id = 'labels'
document.body.append(labelRenderer.domElement)
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 300)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9cc7e8)
scene.add(new THREE.HemisphereLight(0xffffff, 0x556633, 1.6))
const sun = new THREE.DirectionalLight(0xffffff, 1.8)
sun.position.set(5, 10, 4)
scene.add(sun)

function makeMaterial (color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, transparent: true })
}

function addBox (_: BoxSpec): Solid {
  const { w, h, d, x, y = 0, z, color } = _
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMaterial(color))
  mesh.position.set(x, y + h / 2, z)
  scene.add(mesh)
  return mesh
}

function makeLabel (_: Point & { text: string, y: number, className: string }): CSS2DObject {
  const element = document.createElement('div')
  element.className = _.className
  element.textContent = _.text
  const label = new CSS2DObject(element)
  label.position.set(_.x, _.y, _.z)
  scene.add(label)
  return label
}

// ---------- building blocks ----------
const houses: House[] = []
const walls: Wall[] = []
const obstacles: Solid[] = []
const things: Thing[] = []
const roomLabels: CSS2DObject[] = []

function addRoomLabel (_: Point & { text: string }): void {
  roomLabels.push(makeLabel({ ..._, y: 2.2, className: 'room' }))
}

function registerThing (_: { name: string, mesh: Solid, bBlocks: boolean, bOnWall: boolean }): void {
  const box = new THREE.Box3().setFromObject(_.mesh)
  const center = box.getCenter(new THREE.Vector3())
  const label = makeLabel({ x: center.x, z: center.z, y: box.max.y + 0.3, text: _.name, className: 'thing' })
  things.push({ ..._, box, label, wall: null })
}

function addThing (_: ThingSpec): void {
  const mesh = addBox(_)
  if (_.bEmpty === true) {
    mesh.material.opacity = EMPTY_OPACITY
  }
  const bOnWall = _.bOnWall === true
  registerThing({ name: _.bEmpty === true ? `${_.name} (empty spot)` : _.name, mesh, bBlocks: !bOnWall, bOnWall })
}

function addProp (_: BoxSpec): void {
  obstacles.push(addBox(_))
}

function getSideList (_: Bounds): Array<{ side: Side, from: Point, to: Point }> {
  return [
    { side: 'n', from: { x: _.x0, z: _.z0 }, to: { x: _.x1, z: _.z0 } },
    { side: 's', from: { x: _.x0, z: _.z1 }, to: { x: _.x1, z: _.z1 } },
    { side: 'w', from: { x: _.x0, z: _.z0 }, to: { x: _.x0, z: _.z1 } },
    { side: 'e', from: { x: _.x1, z: _.z0 }, to: { x: _.x1, z: _.z1 } },
  ]
}

// an axis-aligned wall from `from` to `to`, cut by gaps centred at positions along it (both ascending)
function addWallLine (_: { from: Point, to: Point, gapList?: Gap[], house?: House, h?: number, color?: number }): void {
  const bAlongX = _.from.z === _.to.z
  const h = _.h ?? WALL_H
  const color = _.color ?? COLOR.wall
  const fixed = bAlongX ? _.from.z : _.from.x
  const end = (bAlongX ? _.to.x : _.to.z) + WALL_T / 2
  const cutList = (_.gapList ?? [])
    .map(gap => ({ from: gap.at - (gap.w ?? DOOR_W) / 2, to: gap.at + (gap.w ?? DOOR_W) / 2 }))
  let start = (bAlongX ? _.from.x : _.from.z) - WALL_T / 2
  for (const cut of [...cutList, { from: end, to: end }]) {
    const length = cut.from - start
    if (length > MIN_SEGMENT_M) {
      const mid = start + length / 2
      const mesh = addBox(bAlongX ? { w: length, h, d: WALL_T, x: mid, z: fixed, color } : { w: WALL_T, h, d: length, x: fixed, z: mid, color })
      if (IS_SET(_.house)) {
        walls.push({ mesh, house: _.house, axis: bAlongX ? 'z' : 'x', at: fixed, h, bCut: false })
      } else {
        obstacles.push(mesh)
      }
    }
    start = cut.to
  }
}

function addHouse (_: Bounds & { name: string, gapsBySide: Partial<Record<Side, Gap[]>>, openSide?: Side }): House {
  const x = (_.x0 + _.x1) / 2
  const z = (_.z0 + _.z1) / 2
  const roof = addBox({ w: _.x1 - _.x0 + 0.6, h: 0.2, d: _.z1 - _.z0 + 0.6, x, y: WALL_H, z, color: COLOR.roof })
  const house = { name: _.name, x0: _.x0, z0: _.z0, x1: _.x1, z1: _.z1, roof }
  houses.push(house)
  addBox({ w: _.x1 - _.x0, h: 0.01, d: _.z1 - _.z0, x, z, color: COLOR.floor })
  for (const side of getSideList(_)) {
    if (side.side !== _.openSide) {
      addWallLine({ from: side.from, to: side.to, gapList: _.gapsBySide[side.side], house })
    }
  }
  return house
}

function addHedge (_: Layout): void {
  for (const side of getSideList(_)) {
    addWallLine({ from: side.from, to: side.to, gapList: side.side === _.gateSide ? [{ at: _.gateAt, w: GATE_W }] : [], h: HEDGE_H, color: COLOR.hedge })
  }
}

// decoration only: not walkable data, not clickable
function addPath (pointList: Point[]): void {
  let from: Point | undefined
  for (const to of pointList) {
    if (IS_SET(from)) {
      addBox({ w: Math.abs(to.x - from.x) + PATH_W, h: 0.02, d: Math.abs(to.z - from.z) + PATH_W, x: (from.x + to.x) / 2, z: (from.z + to.z) / 2, color: COLOR.path })
    }
    from = to
  }
}

// 3 Beds per row; the first three hold the starting plants (#13)
function addBeds (_: { xList: number[], zList: number[] }): void {
  let index = 0
  for (const z of _.zList) {
    for (const x of _.xList) {
      const plant = PLANT_LIST[index]
      addThing({ ...BED, name: `Bed ${index + 1}: ${plant ?? 'empty'}`, x, z })
      if (IS_SET(plant)) {
        addBox({ w: 0.9, h: 0.35, d: 2, x, y: BED.h, z, color: COLOR.plant })
      }
      index += 1
    }
  }
}

// on the south face of a wall that runs east-west at wallZ
function addCalendarAndClock (_: { x: number, wallZ: number }): void {
  const z = _.wallZ + WALL_T / 2 + 0.03
  addThing({ name: 'Wall calendar', w: 0.6, h: 0.5, d: 0.05, x: _.x, y: 1.2, z, color: 0xffffff, bOnWall: true })
  addThing({ name: 'Clock', w: 0.35, h: 0.35, d: 0.05, x: _.x + 0.9, y: 1.3, z, color: 0x303030, bOnWall: true })
}

function addWaitingChairs (_: { pointList: Point[], takenCount: number }): void {
  for (const [index, point] of _.pointList.entries()) {
    addProp({ ...CHAIR, ...point })
    const color = PATIENT_COLOR_LIST[index]
    if (index < _.takenCount && IS_SET(color)) {
      const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.45), makeMaterial(color))
      mesh.position.set(point.x, CHAIR.h + 0.47, point.z)
      scene.add(mesh)
      registerThing({ name: 'Patient (waiting)', mesh, bBlocks: false, bOnWall: false })
    }
  }
}

// ---------- the three layouts (x east, z south; the camera starts looking north) ----------
function buildCottage (): Layout {
  const layout: Layout = { name: 'Cottage: one house, Garden in front', x0: -12, z0: -13, x1: 12, z1: 13, gateSide: 's', gateAt: 5, gate: { x: 5, z: 12.4 }, wait: { x: 5.3, z: -6.4 }, start: { x: 0, z: -2 } }
  addBox({ w: 30, h: 0.02, d: 4, x: 0, z: 15.5, color: COLOR.road })
  addPath([{ x: 5, z: 13 }, { x: 5, z: -3 }, { x: 0, z: -3 }, { x: 0, z: -5 }])
  // one house, three rooms in a row: Laboratory, hall, Consultation room
  const house = addHouse({ name: 'the house', x0: -9, z0: -12, x1: 8, z1: -5, gapsBySide: { s: [{ at: -5.5 }, { at: 0 }] } })
  addWallLine({ from: { x: -2, z: -12 }, to: { x: -2, z: -5 }, gapList: [{ at: -8.5 }], house })
  addWallLine({ from: { x: 2, z: -12 }, to: { x: 2, z: -5 }, gapList: [{ at: -8.5 }], house })
  addRoomLabel({ text: 'Laboratory', x: -5.5, z: -8.5 })
  addRoomLabel({ text: 'Hall', x: 0, z: -8.5 })
  addRoomLabel({ text: 'Consultation room', x: 5, z: -8.5 })
  addRoomLabel({ text: 'Garden', x: -6.6, z: 1 })
  addRoomLabel({ text: 'Gate: Patients come in', x: 5, z: 12 })
  // Laboratory: three Setups along the north wall, two along the west wall, a door straight onto the Garden
  addThing({ ...RACK, x: -7.6, z: -11.6 })
  addThing({ ...MORTAR, x: -5.8, z: -11.55, bEmpty: true })
  addThing({ ...TEAPOT, x: -4.3, z: -11.55 })
  addThing({ ...JAR, w: TABLE.d, d: TABLE.w, x: -8.55, z: -9.3, bEmpty: true })
  addThing({ ...STILL, x: -8.35, z: -7.2, bEmpty: true })
  // hall: the Couch, the front door, the Parcel outside it
  addThing({ ...COUCH, x: 0, z: -11.45 })
  addThing({ ...PARCEL, x: 1.3, z: -4.3 })
  // Consultation room: desk, calendar and clock on the north wall, waiting chairs along the south wall
  addProp({ ...DESK, x: 5, z: -9.8 })
  addCalendarAndClock({ x: 4.4, wallZ: -12 })
  addWaitingChairs({ pointList: [4.5, 5.3, 6.1, 6.9].map(x => ({ x, z: -5.4 })), takenCount: 2 })
  addBeds({ xList: [-9, -6.6, -4.2], zList: [-1, 3] })
  return layout
}

function buildRoadside (): Layout {
  const layout: Layout = { name: 'Roadside: public front, private back', x0: -10, z0: -20, x1: 10, z1: 16, gateSide: 's', gateAt: -4, gate: { x: -4, z: 15.4 }, wait: { x: -6.6, z: 0.6 }, start: { x: 4, z: 5 } }
  addBox({ w: 26, h: 0.02, d: 4, x: 0, z: 18.5, color: COLOR.road })
  addPath([{ x: -4, z: 16 }, { x: -4, z: 3 }])
  addPath([{ x: -4, z: 6 }, { x: 4, z: 6 }, { x: 4, z: 3 }])
  // front row: Consultation room with its own door to the road, living room with the front door; back row: Laboratory
  const house = addHouse({ name: 'the house', x0: -8, z0: -7, x1: 8, z1: 3, gapsBySide: { s: [{ at: -4 }, { at: 4 }], n: [{ at: 0 }] } })
  addWallLine({ from: { x: -8, z: -2 }, to: { x: 8, z: -2 }, gapList: [{ at: 5.5 }], house })
  addWallLine({ from: { x: 0, z: -2 }, to: { x: 0, z: 3 }, gapList: [{ at: 0.5 }], house })
  addRoomLabel({ text: 'Laboratory', x: -3, z: -4.5 })
  addRoomLabel({ text: 'Consultation room', x: -4, z: 0.5 })
  addRoomLabel({ text: 'Living room', x: 4, z: 0.5 })
  addRoomLabel({ text: 'Garden', x: 0, z: -15 })
  addRoomLabel({ text: 'Gate: Patients come in', x: -4, z: 15 })
  // Laboratory: all five Setups along the north wall, either side of the back door to the Garden
  addThing({ ...RACK, x: -6, z: -6.6 })
  addThing({ ...MORTAR, x: -4, z: -6.55, bEmpty: true })
  addThing({ ...TEAPOT, x: -2.2, z: -6.55 })
  addThing({ ...JAR, x: 2.2, z: -6.55, bEmpty: true })
  addThing({ ...STILL, x: 4.5, z: -6.35, bEmpty: true })
  // Consultation room: desk, calendar and clock on the wall shared with the Laboratory, chairs along the west wall
  addProp({ ...DESK, x: -3.5, z: -0.5 })
  addCalendarAndClock({ x: -6.2, wallZ: -2 })
  addWaitingChairs({ pointList: [-0.6, 0.2, 1, 1.8].map(z => ({ x: -7.55, z })), takenCount: 2 })
  // living room: the Couch; the Parcel outside the front door
  addThing({ ...COUCH, w: COUCH.d, d: COUCH.w, x: 7.45, z: 0.5 })
  addThing({ ...PARCEL, x: 5.3, z: 3.7 })
  addBeds({ xList: [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5], zList: [-12] })
  return layout
}

function buildCourtyard (): Layout {
  const layout: Layout = { name: 'Courtyard: three buildings around the Garden', x0: -15, z0: -15, x1: 15, z1: 15, gateSide: 'e', gateAt: 9, gate: { x: 14.4, z: 9 }, wait: { x: 12.6, z: 1.6 }, start: { x: 0, z: 6 } }
  addBox({ w: 4, h: 0.02, d: 36, x: 17.5, z: 0, color: COLOR.road })
  addPath([{ x: 15, z: 9 }, { x: 10.5, z: 9 }, { x: 10.5, z: 4 }])
  // Laboratory: an open-fronted workshop facing the Garden
  addHouse({ name: 'the Laboratory', x0: -7, z0: -14, x1: 7, z1: -9, gapsBySide: {}, openSide: 's' })
  addHouse({ name: 'the home', x0: -14, z0: -4, x1: -8, z1: 3, gapsBySide: { e: [{ at: -0.5 }] } })
  addHouse({ name: 'the Consultation room', x0: 7, z0: -4, x1: 14, z1: 4, gapsBySide: { s: [{ at: 10.5 }] } })
  addRoomLabel({ text: 'Laboratory (open front)', x: 0, z: -11.5 })
  addRoomLabel({ text: 'Home', x: -11, z: -0.5 })
  addRoomLabel({ text: 'Consultation room', x: 10.5, z: 0 })
  addRoomLabel({ text: 'Garden', x: 0, z: 0 })
  addRoomLabel({ text: 'Gate: Patients come in', x: 14, z: 9 })
  addThing({ ...RACK, x: -5, z: -13.6 })
  addThing({ ...MORTAR, x: -2.5, z: -13.55, bEmpty: true })
  addThing({ ...TEAPOT, x: -0.5, z: -13.55 })
  addThing({ ...JAR, x: 1.5, z: -13.55, bEmpty: true })
  addThing({ ...STILL, x: 4, z: -13.35, bEmpty: true })
  addThing({ ...COUCH, w: COUCH.d, d: COUCH.w, x: -13.45, z: -0.5 })
  addThing({ ...PARCEL, x: -7.3, z: 0.8 })
  addProp({ ...DESK, x: 10.5, z: -1.5 })
  addCalendarAndClock({ x: 9.4, wallZ: -4 })
  addWaitingChairs({ pointList: [0.4, 1.2, 2, 2.8].map(z => ({ x: 13.55, z })), takenCount: 2 })
  addBeds({ xList: [-2.4, 0, 2.4], zList: [-2, 2] })
  return layout
}

const VARIANT_LIST = ['A', 'B', 'C']
const BUILD_BY_VARIANT: Record<string, () => Layout> = { A: buildCottage, B: buildRoadside, C: buildCourtyard }
const askedVariant = params.get('variant') ?? 'A'
const variant = VARIANT_LIST.includes(askedVariant) ? askedVariant : 'A'
const layout = (BUILD_BY_VARIANT[variant] ?? buildCottage)()
addHedge(layout)
const plotW = layout.x1 - layout.x0
const plotD = layout.z1 - layout.z0
const plotCenter = new THREE.Vector3((layout.x0 + layout.x1) / 2, 0, (layout.z0 + layout.z1) / 2)
const ground = new THREE.Mesh(new THREE.PlaneGeometry(plotW, plotD).rotateX(-Math.PI / 2), makeMaterial(COLOR.ground))
ground.position.copy(plotCenter)
scene.add(ground)
for (const thing of things) {
  if (thing.bOnWall) {
    thing.wall = walls.find(wall => new THREE.Box3().setFromObject(wall.mesh).expandByScalar(0.1).intersectsBox(thing.box)) ?? null
  }
}

// ---------- PC: capsule body, head with a nose; a Patient walking in on a loop ----------
const pc = new THREE.Group()
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9), makeMaterial(0x3b6fd8))
body.position.y = 0.75
const head = new THREE.Mesh(new THREE.SphereGeometry(0.2), makeMaterial(0xf0c8a0))
head.position.y = 1.62
const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), makeMaterial(0xd04040))
nose.position.set(0, 1.62, 0.2)
pc.add(body, head, nose)
// ?at=x,z starts the PC elsewhere, e.g. inside a room
const [atX = layout.start.x, atZ = layout.start.z] = params.get('at')?.split(',').map(Number) ?? []
pc.position.set(atX, 0, atZ)
scene.add(pc)
let pcYaw = Math.PI // facing -Z, north
let yawGoal = pcYaw

const walker = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.9).translate(0, 0.7, 0), makeMaterial(0xd8c03b))
scene.add(walker)

const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.35, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }))
marker.visible = false
scene.add(marker)

// ---------- navmesh ----------
await init()
scene.updateMatrixWorld()
// wall-mounted things and seated Patients block nothing on the floor
const navInput = [ground, ...obstacles, ...walls.map(wall => wall.mesh), ...things.filter(thing => thing.bBlocks).map(thing => thing.mesh)]
const navResult = threeToSoloNavMesh(navInput, { cs: 0.1, ch: 0.1, walkableRadius: 3, walkableHeight: 18, walkableClimb: 2 })
if (!navResult.success) {
  throw new Error('navmesh generation failed')
}
const { navMesh } = navResult
const query = new NavMeshQuery(navMesh)
const navHelper = new NavMeshHelper(navMesh)
navHelper.position.y = 0.03
navHelper.visible = tune.bShowNavMesh
scene.add(navHelper)
// y extent stays below the 0.45 m Bed and chair tops, so clicks never snap onto an obstacle's top island
const HALF_EXTENTS = { x: 3, y: 0.25, z: 3 }

function snap (_: Point): ReturnType<NavMeshQuery['findClosestPoint']> {
  return query.findClosestPoint({ x: _.x, y: 0, z: _.z }, { halfExtents: HALF_EXTENTS })
}

function getRoute (_: { from: Point, to: Point }): NavPoint[] {
  const result = query.computePath(snap(_.from).point, snap(_.to).point, { halfExtents: HALF_EXTENTS })
  return result.success ? result.path : []
}

function getRouteLength (route: NavPoint[]): number {
  let length = 0
  for (const [index, point] of route.entries()) {
    const next = route[index + 1]
    length += IS_SET(next) ? Math.hypot(next.x - point.x, next.z - point.z) : 0
  }
  return length
}

pc.position.copy(snap(pc.position).point)
const walkerRoute = getRoute({ from: layout.gate, to: layout.wait })
const walkerRouteM = getRouteLength(walkerRoute)
let walkerIndex = 0
let walkerPauseS = 0
walker.position.copy(snap(layout.gate).point)

// ---------- camera controls (#8) ----------
const controls = new CameraControls(camera, renderer.domElement)
controls.mouseButtons.left = ACTION.NONE
controls.mouseButtons.right = ACTION.ROTATE
controls.mouseButtons.middle = ACTION.DOLLY
controls.mouseButtons.wheel = ACTION.DOLLY
controls.touches.one = ACTION.TOUCH_ROTATE
controls.touches.two = ACTION.TOUCH_DOLLY
controls.touches.three = ACTION.NONE
controls.minDistance = SETTLED.minDist
controls.maxDistance = SETTLED.maxDist
controls.smoothTime = SETTLED.smoothTime
controls.draggingSmoothTime = SETTLED.draggingSmoothTime
controls.minPolarAngle = SETTLED.minPolarDeg * DEG
controls.maxPolarAngle = SETTLED.maxPolarDeg * DEG
controls.setFocalOffset(SETTLED.shoulderX, SETTLED.shoulderY, 0, false)
controls.setLookAt(pc.position.x, 3, pc.position.z + 4, pc.position.x, SETTLED.targetHeight, pc.position.z, false)

// ---------- state ----------
let path: NavPoint[] = [] // remaining walk waypoints
let walkTarget: Thing | null = null // thing being walked to, its panel opens once in reach
let panelThing: Thing | null = null
let faced: Thing | null = null
let bOverview = false
let distanceBeforeOverview = 4
let polarBeforeOverview = 60 * DEG
let tripM = 0
let tripS = 0
let lastTrip = '-'
const heldCodes = new Set<string>()
const panelElement = getElement('panel')
const promptElement = getElement('prompt')

function resize (): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, SETTLED.dprCap))
  renderer.setSize(innerWidth, innerHeight, false)
  labelRenderer.setSize(innerWidth, innerHeight)
  const aspect = innerWidth / innerHeight
  // three's fov is vertical: derive it from the horizontal FOV, clamped for portrait screens
  camera.fov = Math.min(2 * Math.atan(Math.tan((SETTLED.hFov * DEG) / 2) / aspect) / DEG, SETTLED.vFovMax)
  camera.aspect = aspect
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

function getFlatDistance (thing: Thing): number {
  const { min, max } = thing.box
  const { x, z } = pc.position
  return Math.hypot(x - clamp(x, min.x, max.x), z - clamp(z, min.z, max.z))
}

function getHouseAt (_: Point): House | null {
  return houses.find(house => _.x > house.x0 && _.x < house.x1 && _.z > house.z0 && _.z < house.z1) ?? null
}

function openPanel (thing: Thing): void {
  panelThing = thing
  lastTrip = `${tripM.toFixed(1)} m, ${tripS.toFixed(1)} s, to ${thing.name}`
  tripM = 0
  tripS = 0
  panelElement.innerHTML = `<b>${thing.name}</b><p>Panel stub. Esc closes; clicking the scene closes it too.</p>`
  panelElement.style.display = 'block'
}

function closePanel (): void {
  panelThing = null
  panelElement.style.display = 'none'
}

function cancelWalk (): void {
  path = []
  walkTarget = null
  marker.visible = false
}

function walkTo (_: Point & { target: Thing | null }): void {
  const end = snap(_)
  const result = end.success ? query.computePath(pc.position, end.point, { halfExtents: HALF_EXTENTS }) : { success: false, path: [] }
  if (result.success && IS_AN_ARRAY_AND_NOT_EMPTY(result.path)) {
    path = result.path
    walkTarget = _.target
    marker.position.set(end.point.x, end.point.y + 0.03, end.point.z)
    marker.visible = true
  }
}

function toggleOverview (): void {
  bOverview = !bOverview
  controls.minPolarAngle = bOverview ? 0 : SETTLED.minPolarDeg * DEG
  controls.maxDistance = bOverview ? OVERVIEW_MAX_M : SETTLED.maxDist
  controls.setFocalOffset(bOverview ? 0 : SETTLED.shoulderX, bOverview ? 0 : SETTLED.shoulderY, 0, true)
  if (bOverview) {
    distanceBeforeOverview = controls.distance
    polarBeforeOverview = controls.polarAngle
    // fit the Plot under a 110° horizontal FOV, deeper than wide on most screens
    Promise.all([controls.dollyTo(Math.max(plotW / 2.6, plotD / 1.4) + 4, true), controls.rotatePolarTo(OVERVIEW_POLAR, true)]).catch(console.error)
  } else {
    Promise.all([controls.dollyTo(distanceBeforeOverview, true), controls.rotatePolarTo(polarBeforeOverview, true)]).catch(console.error)
  }
}

function goToVariant (step: number): void {
  const index = (VARIANT_LIST.indexOf(variant) + step + VARIANT_LIST.length) % VARIANT_LIST.length
  const url = new URL(location.href)
  url.searchParams.set('variant', VARIANT_LIST[index] ?? 'A')
  // a reload: each layout bakes its own navmesh
  location.assign(url)
}

getElement('variant').textContent = `${variant} (${layout.name})`
getElement('previous').addEventListener('click', () => goToVariant(-1))
getElement('next').addEventListener('click', () => goToVariant(1))

// ---------- pointer: tap vs orbit (#8) ----------
const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let down: { x: number, y: number, t: number, button: number } | null = null
const MOUSE_LEFT = 0
let pointerCount = 0

function getClickableList (): THREE.Object3D[] {
  const visibleThingList = things.filter(thing => thing.mesh.visible).map(thing => thing.mesh)
  const roofList = houses.map(house => house.roof).filter(roof => roof.visible)
  return [...visibleThingList, ...walls.map(wall => wall.mesh), ...roofList, ...obstacles, ground]
}

function walkToHit (_: { hit: THREE.Intersection, thing: Thing | undefined }): void {
  const { hit, thing } = _
  closePanel()
  if (!IS_SET(thing)) {
    walkTo({ x: hit.point.x, z: hit.point.z, target: null })
  } else if (getFlatDistance(thing) <= SETTLED.reach) {
    cancelWalk()
    openPanel(thing)
  } else {
    // aim at the side of the thing nearest the PC
    const aim = thing.box.clampPoint(pc.position, new THREE.Vector3())
    walkTo({ x: aim.x, z: aim.z, target: thing })
  }
}

function onClick (event: PointerEvent): void {
  ndc.set((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  const [hit] = raycaster.intersectObjects(getClickableList(), false)
  if (IS_SET(hit)) {
    walkToHit({ hit, thing: things.find(candidate => candidate.mesh === hit.object) })
  }
}

renderer.domElement.addEventListener('pointerdown', event => {
  pointerCount += 1
  down = pointerCount === 1 ? { x: event.clientX, y: event.clientY, t: performance.now(), button: event.button } : null
})
addEventListener('pointerup', event => {
  pointerCount = Math.max(0, pointerCount - 1)
  if (IS_SET(down)) {
    const ms = performance.now() - down.t
    const bStill = Math.hypot(event.clientX - down.x, event.clientY - down.y) <= SETTLED.tapMaxPx
    // a mouse orbits with a right drag, so a left click always walks; a finger orbits by dragging
    if (down.button === MOUSE_LEFT && (event.pointerType === 'mouse' || (ms <= SETTLED.tapMaxMs && bStill))) {
      onClick(event)
    }
  }
  down = null
})
addEventListener('pointercancel', () => {
  pointerCount = Math.max(0, pointerCount - 1)
  down = null
})

// ---------- keyboard, read by physical key (KeyboardEvent.code) ----------
const FORWARD_CODES = ['KeyW', 'ArrowUp']
const BACK_CODES = ['KeyS', 'ArrowDown']
const LEFT_CODES = ['KeyA', 'ArrowLeft']
const RIGHT_CODES = ['KeyD', 'ArrowRight']
const MOVE_CODES = [...FORWARD_CODES, ...BACK_CODES, ...LEFT_CODES, ...RIGHT_CODES]
const OPEN_CODES = ['KeyF', 'Enter', 'NumpadEnter']
const PREVENT_CODES = ['Enter', 'NumpadEnter', ...MOVE_CODES]

function onKeyPress (code: string): void {
  if (OPEN_CODES.includes(code)) {
    if (IS_SET(faced)) {
      cancelWalk()
      openPanel(faced)
    }
  } else if (code === 'Escape') {
    if (IS_SET(panelThing)) {
      closePanel()
    } else {
      cancelWalk()
    }
  } else if (code === 'KeyM') {
    toggleOverview()
  } else if (code === 'BracketLeft' || code === 'BracketRight') {
    goToVariant(code === 'BracketLeft' ? -1 : 1)
  }
}

addEventListener('keydown', event => {
  const bInGui = event.target instanceof Element && IS_SET(event.target.closest('.lil-gui'))
  if (!bInGui) {
    if (PREVENT_CODES.includes(event.code)) {
      event.preventDefault()
    }
    if (MOVE_CODES.includes(event.code)) {
      heldCodes.add(event.code)
    }
    if (!event.repeat) {
      onKeyPress(event.code)
    }
  }
})
addEventListener('keyup', event => heldCodes.delete(event.code))
addEventListener('blur', () => heldCodes.clear())

// ---------- per-frame ----------
const scratch = new THREE.Vector3()
const look = new THREE.Vector3()
const headPosition = new THREE.Vector3()
const previous = new THREE.Vector3()
const fadeRaycaster = new THREE.Raycaster()

function wrapAngle (angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function getHeldAxis (codeList: string[]): number {
  return codeList.some(code => heldCodes.has(code)) ? 1 : 0
}

// keys move relative to the camera, the camera stays (#8)
function stepKeys (dt: number): void {
  const forward = getHeldAxis(FORWARD_CODES) - getHeldAxis(BACK_CODES)
  const right = getHeldAxis(RIGHT_CODES) - getHeldAxis(LEFT_CODES)
  if (forward !== 0 || right !== 0) {
    cancelWalk()
    const fx = -Math.sin(controls.azimuthAngle)
    const fz = -Math.cos(controls.azimuthAngle)
    const length = Math.hypot(fx * forward - fz * right, fz * forward + fx * right)
    const dx = (fx * forward - fz * right) / length
    const dz = (fz * forward + fx * right) / length
    yawGoal = Math.atan2(dx, dz)
    const from = pc.position
    const stride = SETTLED.speed * dt
    // moveAlongSurface slides along walls instead of stopping at them
    const result = query.moveAlongSurface(snap(from).polyRef, from, { x: from.x + dx * stride, y: from.y, z: from.z + dz * stride })
    if (result.success) {
      pc.position.copy(result.resultPosition)
    }
  }
}

function stepWalk (dt: number): void {
  let budget = SETTLED.speed * dt
  let waypoint = path[0]
  while (budget > 0 && IS_SET(waypoint)) {
    scratch.set(waypoint.x - pc.position.x, 0, waypoint.z - pc.position.z)
    const distance = scratch.length()
    const stride = Math.min(budget, distance)
    if (distance > ARRIVED_M) {
      yawGoal = Math.atan2(scratch.x, scratch.z)
      pc.position.addScaledVector(scratch.normalize(), stride)
    }
    pc.position.y = waypoint.y
    budget -= stride
    if (stride === distance) {
      path.shift()
    }
    waypoint = path[0]
  }
  if (IS_SET(walkTarget) && getFlatDistance(walkTarget) <= SETTLED.reach) {
    const thing = walkTarget
    cancelWalk()
    const center = thing.box.getCenter(new THREE.Vector3())
    yawGoal = Math.atan2(center.x - pc.position.x, center.z - pc.position.z)
    openPanel(thing)
  }
  if (!IS_AN_ARRAY_AND_NOT_EMPTY(path)) {
    walkTarget = null
    marker.visible = false
  }
}

// gate → waiting spot, a pause, then again from the gate
function stepWalker (dt: number): void {
  const waypoint = walkerRoute[walkerIndex]
  if (walkerPauseS > 0) {
    walkerPauseS -= dt
    if (walkerPauseS <= 0) {
      walkerIndex = 0
      walker.position.copy(snap(layout.gate).point)
    }
  } else if (IS_SET(waypoint)) {
    scratch.set(waypoint.x - walker.position.x, 0, waypoint.z - walker.position.z)
    const distance = scratch.length()
    const stride = Math.min(WALKER_SPEED * dt, distance)
    if (distance > ARRIVED_M) {
      walker.rotation.y = Math.atan2(scratch.x, scratch.z)
      walker.position.addScaledVector(scratch.normalize(), stride)
    }
    walker.position.y = waypoint.y
    if (stride === distance) {
      walkerIndex += 1
      walkerPauseS = walkerIndex >= walkerRoute.length ? WALKER_PAUSE_S : 0
    }
  }
}

function getGlow (thing: Thing): number {
  let glow = 0
  if (thing === walkTarget) {
    glow = WALK_TARGET_GLOW
  } else if (thing === faced) {
    glow = FACED_GLOW
  }
  return glow
}

// facing follows the camera's look (#9): a keyboard player aims without clicking
function stepFacing (): void {
  camera.getWorldDirection(look)
  head.getWorldPosition(headPosition)
  let best: Thing | null = null
  let bestAngle = SETTLED.coneDeg * DEG
  for (const thing of things) {
    if (thing.mesh.visible && getFlatDistance(thing) <= SETTLED.reach) {
      const angle = look.angleTo(thing.box.getCenter(scratch).sub(headPosition))
      if (angle <= bestAngle) {
        best = thing
        bestAngle = angle
      }
    }
  }
  faced = best
  for (const thing of things) {
    thing.mesh.material.emissive.setHex(getGlow(thing))
  }
  promptElement.style.display = (IS_SET(faced) && !IS_SET(panelThing)) ? 'block' : 'none'
  promptElement.textContent = `[F] ${faced?.name ?? '-'}`
}

function setCut (_: { wall: Wall, bCut: boolean }): void {
  const { wall, bCut } = _
  if (wall.bCut !== bCut) {
    wall.bCut = bCut
    const height = bCut ? CUT_H : wall.h
    wall.mesh.scale.y = height / wall.h
    wall.mesh.position.y = height / 2
  }
}

// roof, cutaway, camera colliders and fading, after the camera has moved
function stepWalls (): void {
  const house = bOverview ? null : getHouseAt(pc.position)
  for (const each of houses) {
    each.roof.visible = !bOverview && (tune.roof === 'always' || each !== house)
  }
  // cutaway: lower the walls of the PC's building that stand between the camera and the PC
  for (const wall of walls) {
    const bBetween = (camera.position[wall.axis] - wall.at) * (pc.position[wall.axis] - wall.at) < 0
    setCut({ wall, bCut: tune.walls === 'cutaway' && wall.house === house && bBetween })
  }
  for (const thing of things) {
    thing.mesh.visible = !(thing.wall?.bCut ?? false)
  }
  const roofList = houses.map(each => each.roof).filter(roof => roof.visible)
  const standingWallList = walls.filter(wall => !wall.bCut).map(wall => wall.mesh)
  const bPullIn = !bOverview && tune.walls !== 'fade'
  controls.colliderMeshes = bPullIn ? [ground, ...obstacles, ...standingWallList, ...roofList] : [ground]
  const occluderList = [...obstacles, ...walls.map(wall => wall.mesh), ...roofList]
  let fadedSet = new Set<THREE.Object3D>()
  if (tune.walls === 'fade' && !bOverview) {
    const target = controls.getTarget(new THREE.Vector3())
    const toCamera = camera.position.clone().sub(target)
    fadeRaycaster.set(target, toCamera.clone().normalize())
    fadeRaycaster.far = toCamera.length()
    fadedSet = new Set(fadeRaycaster.intersectObjects(occluderList, false).map(hit => hit.object))
  }
  for (const mesh of occluderList) {
    mesh.material.opacity = fadedSet.has(mesh) ? FADED_OPACITY : 1
  }
}

function stepLabels (): void {
  for (const label of roomLabels) {
    label.visible = tune.labels !== 'none'
  }
  for (const thing of things) {
    const bNear = tune.labels === 'rooms + nearby things' && getFlatDistance(thing) <= LABEL_NEAR_M
    thing.label.visible = thing.mesh.visible && (tune.labels === 'all' || bNear)
  }
}

// ---------- readout ----------
const stateElement = getElement('state')
let frameCount = 0
let fpsSeconds = 0
let fps = 0

function getWalkLabel (): string {
  return IS_AN_ARRAY_AND_NOT_EMPTY(path) ? `walking${IS_SET(walkTarget) ? ` → ${walkTarget.name}` : ''}` : 'idle'
}

function readout (): void {
  const house = getHouseAt(pc.position)
  stateElement.textContent = [
    `${variant}: ${layout.name}   Plot ${plotW} × ${plotD} m   fps ${fps}`,
    `PC ${pc.position.x.toFixed(1)}, ${pc.position.z.toFixed(1)} ${IS_SET(house) ? `in ${house.name}` : 'outside'}   ${getWalkLabel()}   camera ${controls.distance.toFixed(1)} m`,
    `faced ${faced?.name ?? '-'}   panel ${panelThing?.name ?? '-'}`,
    `last walk ${lastTrip}`,
    `Patient route, gate → waiting spot: ${walkerRouteM.toFixed(0)} m`,
    `walls ${tune.walls}   roof ${tune.roof}${bOverview ? '   OVERVIEW' : ''}`,
    'click/tap walk · right-drag orbit · WASD/ZQSD/arrows · F/Enter open · M overview · [ ] layout',
  ].join('\n')
}

const timer = new THREE.Timer()
renderer.setAnimationLoop(now => {
  timer.update(now)
  const dt = Math.min(timer.getDelta(), MAX_FRAME_S)
  previous.copy(pc.position)
  stepKeys(dt)
  stepWalk(dt)
  const moved = previous.distanceTo(pc.position)
  if (moved > 0) {
    tripM += moved
    tripS += dt
  }
  pcYaw += wrapAngle(yawGoal - pcYaw) * Math.min(1, SETTLED.turnRate * dt)
  pc.rotation.y = pcYaw
  stepWalker(dt)
  const focus = bOverview ? plotCenter : pc.position
  controls.moveTo(focus.x, focus.y + SETTLED.targetHeight, focus.z, false)
  controls.update(dt)
  stepWalls()
  stepFacing()
  stepLabels()
  renderer.render(scene, camera)
  labelRenderer.render(scene, camera)
  frameCount += 1
  fpsSeconds += dt
  if (fpsSeconds >= READOUT_EVERY_S) {
    fps = Math.round(frameCount / fpsSeconds)
    frameCount = 0
    fpsSeconds = 0
    readout()
  }
})

// ---------- live controls ----------
async function enterFullscreen (): Promise<void> {
  await document.documentElement.requestFullscreen()
  // keyboard lock keeps Esc for the game in fullscreen (Chromium only; hold Esc to leave)
  await navigator.keyboard?.lock(['Escape'])
}

function saveTune (): void {
  const url = new URL(location.href)
  url.searchParams.set('walls', tune.walls)
  url.searchParams.set('roof', tune.roof)
  url.searchParams.set('labels', tune.labels)
  history.replaceState(null, '', url)
  navHelper.visible = tune.bShowNavMesh
}

const gui = new GUI({ title: 'PROTOTYPE #16 Plot layout' })
gui.add(tune, 'walls', ['cutaway', 'fade', 'pull-in']).name('walls in the way')
gui.add(tune, 'roof', ['hide inside', 'always'])
gui.add(tune, 'labels', ['rooms + nearby things', 'all', 'rooms', 'none'])
gui.add(tune, 'bShowNavMesh').name('show navmesh')
gui.add({ overview: toggleOverview }, 'overview').name('overview (M)')
gui.add({ fullscreen: enterFullscreen }, 'fullscreen')
gui.onChange(saveTune)
if (innerWidth < 700) {
  gui.close()
}

resize()
Object.assign(window, { proto: { tune, things, walls, houses, pc, camera, controls, layout, walkerRouteM } }) // console poking and the smoke test
