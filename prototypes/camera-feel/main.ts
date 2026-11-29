// PROTOTYPE, throwaway (#8): how do the camera, click-to-move and keyboard movement feel right?
// One scene, every "settle by feel" value is a live control in the panel; "copy settings" dumps them.
import * as THREE from 'three'
import CameraControls from 'camera-controls'
import GUI from 'lil-gui'
import { init, NavMeshQuery } from '@recast-navigation/core'
import type { Vector3 as NavPoint } from '@recast-navigation/core'
import { threeToSoloNavMesh, NavMeshHelper } from '@recast-navigation/three'
import { IS_AN_ARRAY_AND_NOT_EMPTY, IS_SET, OR_DASH } from 'cme-utils'

declare global {
  interface Navigator {
    // Keyboard Lock API, Chromium only
    keyboard?: { lock: (keyCodeList: string[]) => Promise<void> }
  }
}

type BoxMesh = THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>

interface BoxSpec {
  w: number
  h: number
  d: number
  x: number
  y?: number
  z: number
  color: number
}

interface Thing {
  name: string
  mesh: BoxMesh
  box: THREE.Box3
}

CameraControls.install({ THREE })
const ACTION = CameraControls.ACTION
const DEG = THREE.MathUtils.DEG2RAD
const { clamp } = THREE.MathUtils

const tune = {
  // camera
  minDist: 1.5,
  maxDist: 8,
  targetHeight: 1.5,
  shoulderX: 0.6,
  shoulderY: 0.2,
  rotateSpeed: 1,
  dollySpeed: 1,
  smoothTime: 0.15,
  draggingSmoothTime: 0.08,
  minPolarDeg: 20,
  maxPolarDeg: 100,
  bFollowLag: false,
  wallMode: 'pull-in',
  bRoof: true,
  bShowNavMesh: false,
  // view
  hFov: 110,
  vFovMax: 100,
  dprCap: 1.5,
  // tap vs orbit
  tapMaxMs: 250,
  tapMaxPx: 8,
  // movement and reach
  speed: 3.5,
  turnRate: 12,
  reach: 1.2,
  // keyboard
  keyMode: 'camera',
  follow: 'stay',
  behindRate: 3,
  tankTurnDeg: 150,
  bKeyCancelsWalk: true,
  // facing (F / Enter)
  coneDeg: 30,
  fReach: 1.2,
  bHeadTurns: true,
  headMaxYawDeg: 70,
  headTurnRate: 6,
  // phone
  phoneCamera: 'none',
}

const CRATE = 0xb08860
const WALL = 0xe8dcc4
const SOIL = 0x6b4a2b
const WALK_TARGET_GLOW = 0x804000
const FACED_GLOW = 0x203080
const FADED_OPACITY = 0.25
const MAX_FRAME_S = 0.1
const READOUT_EVERY_S = 0.5
const ARRIVED_M = 1e-3
const NEAR_FOCUS_M = 0.5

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
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 200)
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x9cc7e8)
scene.add(new THREE.HemisphereLight(0xffffff, 0x556633, 1.6))
const sun = new THREE.DirectionalLight(0xffffff, 1.8)
sun.position.set(5, 10, 4)
scene.add(sun)

function makeMaterial (color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, transparent: true })
}

function addBox (_: BoxSpec): BoxMesh {
  const { w, h, d, x, y = 0, z, color } = _
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMaterial(color))
  mesh.position.set(x, y + h / 2, z)
  scene.add(mesh)
  return mesh
}

function addThing (_: BoxSpec & { name: string }): Thing {
  const mesh = addBox(_)
  return { name: _.name, mesh, box: new THREE.Box3().setFromObject(mesh) }
}

const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), makeMaterial(0x7fae5a))
scene.add(ground, new THREE.GridHelper(40, 40, 0x557744, 0x6a9a4a))

const obstacles = [
  addBox({ w: 1.5, h: 1.5, d: 1.5, x: 2, z: 4, color: CRATE }),
  addBox({ w: 1, h: 2, d: 3, x: -3, z: -4, color: CRATE }),
  addBox({ w: 1, h: 1, d: 1, x: 4, z: 1, color: CRATE }),
]

// walled room centred on (ROOM_X, ROOM_Z), with a door gap in the south wall
const ROOM_X = 6
const ROOM_Z = -6
const ROOM_W = 7
const ROOM_D = 5
const WALL_H = 2.6
const WALL_T = 0.2
const DOOR_W = 1.4
const DOOR_SIDE_W = (ROOM_W - DOOR_W) / 2
const NORTH_WALL_Z = ROOM_Z - ROOM_D / 2
const walls = [
  addBox({ w: ROOM_W, h: WALL_H, d: WALL_T, x: ROOM_X, z: NORTH_WALL_Z, color: WALL }),
  addBox({ w: WALL_T, h: WALL_H, d: ROOM_D, x: ROOM_X - ROOM_W / 2, z: ROOM_Z, color: WALL }),
  addBox({ w: WALL_T, h: WALL_H, d: ROOM_D, x: ROOM_X + ROOM_W / 2, z: ROOM_Z, color: WALL }),
  addBox({ w: DOOR_SIDE_W, h: WALL_H, d: WALL_T, x: ROOM_X - (ROOM_W + DOOR_W) / 4, z: ROOM_Z + ROOM_D / 2, color: WALL }),
  addBox({ w: DOOR_SIDE_W, h: WALL_H, d: WALL_T, x: ROOM_X + (ROOM_W + DOOR_W) / 4, z: ROOM_Z + ROOM_D / 2, color: WALL }),
]
const roof = addBox({ w: ROOM_W + 0.4, h: 0.2, d: ROOM_D + 0.4, x: ROOM_X, y: WALL_H, z: ROOM_Z, color: 0xa0522d })

// interactables: two Beds side by side, a Setup on a table with a shelf above it, a drying rack
const shelf = addThing({ name: 'Shelf', w: 1.2, h: 0.08, d: 0.35, x: ROOM_X, y: 1.6, z: NORTH_WALL_Z + 0.28, color: 0x8a5a2b })
const things = [
  addThing({ name: 'Peppermint bed', w: 1.2, h: 0.45, d: 2.4, x: -4, z: 2, color: SOIL }),
  addThing({ name: 'Chamomile bed', w: 1.2, h: 0.45, d: 2.4, x: -1.8, z: 2, color: SOIL }),
  addThing({ name: 'Mortar (Setup)', w: 1.2, h: 0.9, d: 0.6, x: ROOM_X, z: NORTH_WALL_Z + 0.4, color: 0x8a8a8a }),
  shelf,
  addThing({ name: 'Drying rack', w: 1.5, h: 1.6, d: 0.5, x: -6, z: -2, color: 0xc8a060 }),
]
const thingMeshes = things.map(thing => thing.mesh)

function getOccluderList (): BoxMesh[] {
  return [...walls, ...obstacles, ...(tune.bRoof ? [roof] : [])]
}

// ---------- PC: capsule body, head with a nose ----------
const pc = new THREE.Group()
const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9), makeMaterial(0x3b6fd8))
body.position.y = 0.75
const head = new THREE.Group()
head.position.y = 1.62
head.rotation.order = 'YXZ'
head.add(new THREE.Mesh(new THREE.SphereGeometry(0.2), makeMaterial(0xf0c8a0)))
const nose = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), makeMaterial(0xd04040))
nose.position.z = 0.2
head.add(nose)
pc.add(body, head)
pc.position.set(0, 0, 8)
scene.add(pc)
let pcYaw = Math.PI // facing -Z, towards the scene
let yawGoal = pcYaw
// the head looks at the last clicked point (left or right click), in world angles; a camera drag leaves it alone
let headFocus: THREE.Vector3 | null = null
let headYaw = pcYaw
let headPitch = 0
let headLabel = 'ahead'

const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.35, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }))
marker.visible = false
scene.add(marker)

// ---------- navmesh ----------
await init()
scene.updateMatrixWorld()
// the shelf hangs above the table: it blocks nothing on the floor
const navInput = [ground, ...obstacles, ...walls, ...thingMeshes.filter(mesh => mesh !== shelf.mesh)]
const navResult = threeToSoloNavMesh(navInput, { cs: 0.1, ch: 0.1, walkableRadius: 3, walkableHeight: 18, walkableClimb: 2 })
if (!navResult.success) {
  throw new Error('navmesh generation failed')
}
const { navMesh } = navResult
const query = new NavMeshQuery(navMesh)
const navHelper = new NavMeshHelper(navMesh)
navHelper.position.y = 0.02
scene.add(navHelper)
// y extent stays below the 0.45 m Bed tops, so clicks never snap onto an obstacle's top island
const HALF_EXTENTS = { x: 3, y: 0.25, z: 3 }

function snap (_: { x: number, z: number }): ReturnType<NavMeshQuery['findClosestPoint']> {
  return query.findClosestPoint({ x: _.x, y: 0, z: _.z }, { halfExtents: HALF_EXTENTS })
}

pc.position.copy(snap(pc.position).point)

// ---------- camera controls ----------
const controls = new CameraControls(camera, renderer.domElement)
controls.mouseButtons.left = ACTION.NONE
controls.mouseButtons.right = ACTION.ROTATE
controls.mouseButtons.middle = ACTION.DOLLY
controls.mouseButtons.wheel = ACTION.DOLLY
controls.touches.one = ACTION.TOUCH_ROTATE
controls.touches.two = ACTION.TOUCH_DOLLY
controls.touches.three = ACTION.NONE
controls.setLookAt(pc.position.x, 3, pc.position.z + 4, pc.position.x, tune.targetHeight, pc.position.z, false)

// ---------- game-ish state ----------
let path: NavPoint[] = [] // remaining walk waypoints
let walkTarget: Thing | null = null // thing being walked to, its panel opens once in reach
let panelThing: Thing | null = null
let faced: Thing | null = null
let bPhoneOpen = false
let lastGesture = '-'
let distanceBeforePhone = 0
const heldCodes = new Set<string>()
const panelElement = getElement('panel')
const promptElement = getElement('prompt')
const phoneElement = getElement('phone')
const phoneScreenElement = getElement('phone-screen')

function applyCamera (): void {
  controls.minDistance = tune.minDist
  controls.maxDistance = tune.maxDist
  controls.azimuthRotateSpeed = tune.rotateSpeed
  controls.polarRotateSpeed = tune.rotateSpeed
  controls.dollySpeed = tune.dollySpeed
  controls.smoothTime = tune.smoothTime
  controls.draggingSmoothTime = tune.draggingSmoothTime
  controls.minPolarAngle = tune.minPolarDeg * DEG
  controls.maxPolarAngle = tune.maxPolarDeg * DEG
  if (!bPhoneOpen || tune.phoneCamera === 'none') {
    controls.setFocalOffset(tune.shoulderX, tune.shoulderY, 0, true)
  }
  roof.visible = tune.bRoof
  navHelper.visible = tune.bShowNavMesh
  const occluderList = getOccluderList()
  controls.colliderMeshes = tune.wallMode === 'pull-in' ? [ground, ...occluderList] : [ground]
  for (const mesh of occluderList) {
    mesh.material.opacity = 1
  }
}

function resize (): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, tune.dprCap))
  renderer.setSize(innerWidth, innerHeight, false)
  const aspect = innerWidth / innerHeight
  // three's fov is vertical: derive it from the horizontal FOV, clamped for portrait screens
  camera.fov = Math.min(2 * Math.atan(Math.tan((tune.hFov * DEG) / 2) / aspect) / DEG, tune.vFovMax)
  camera.aspect = aspect
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)

function getFlatDistance (thing: Thing): number {
  const { min, max } = thing.box
  const { x, z } = pc.position
  return Math.hypot(x - clamp(x, min.x, max.x), z - clamp(z, min.z, max.z))
}

function openPanel (thing: Thing): void {
  panelThing = thing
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

function walkTo (_: { x: number, z: number, target: Thing | null }): void {
  const end = snap(_)
  const result = end.success ? query.computePath(pc.position, end.point, { halfExtents: HALF_EXTENTS }) : { success: false, path: [] }
  if (result.success && IS_AN_ARRAY_AND_NOT_EMPTY(result.path)) {
    path = result.path
    walkTarget = _.target
    marker.position.set(end.point.x, end.point.y + 0.03, end.point.z)
    marker.visible = true
  }
}

function togglePhone (bOpen: boolean): void {
  bPhoneOpen = bOpen
  phoneElement.style.display = bOpen ? 'flex' : 'none'
  phoneScreenElement.innerHTML = bOpen ? '<b>Smartphone</b><p>Settings (stub)</p><p>Q / ! or Esc or E / \\ to holster.</p>' : ''
  controls.enabled = !bOpen
  if (tune.phoneCamera === 'closer') {
    if (bOpen) {
      distanceBeforePhone = controls.distance
    }
    controls.setFocalOffset(bOpen ? 0.25 : tune.shoulderX, bOpen ? 0 : tune.shoulderY, 0, true)
    controls.dollyTo(bOpen ? tune.minDist : distanceBeforePhone, true)
  }
}

// ---------- pointer: tap vs orbit ----------
const raycaster = new THREE.Raycaster()
const ndc = new THREE.Vector2()
let down: { x: number, y: number, t: number, button: number } | null = null
const MOUSE_LEFT = 0
const MOUSE_RIGHT = 2
let pointerCount = 0

function walkToHit (_: { hit: THREE.Intersection, thing: Thing | undefined }): void {
  const { hit, thing } = _
  closePanel()
  if (!IS_SET(thing)) {
    walkTo({ x: hit.point.x, z: hit.point.z, target: null })
  } else if (getFlatDistance(thing) <= tune.reach) {
    cancelWalk()
    openPanel(thing)
  } else {
    // aim at the side of the thing nearest the PC
    const aim = thing.box.clampPoint(pc.position, new THREE.Vector3())
    walkTo({ x: aim.x, z: aim.z, target: thing })
  }
}

// a left click walks and looks, a right click only looks
function onClick (_: { event: PointerEvent, bWalk: boolean }): void {
  ndc.set((_.event.clientX / innerWidth) * 2 - 1, -(_.event.clientY / innerHeight) * 2 + 1)
  raycaster.setFromCamera(ndc, camera)
  const [hit] = raycaster.intersectObjects([...thingMeshes, ...getOccluderList(), ground], false)
  if (IS_SET(hit)) {
    const thing = things.find(candidate => candidate.mesh === hit.object)
    headFocus = IS_SET(thing) ? thing.box.getCenter(new THREE.Vector3()) : hit.point.clone()
    if (_.bWalk) {
      walkToHit({ hit, thing })
    }
  }
}

renderer.domElement.addEventListener('pointerdown', event => {
  pointerCount += 1
  down = pointerCount === 1 ? { x: event.clientX, y: event.clientY, t: performance.now(), button: event.button } : null
})
addEventListener('pointerup', event => {
  pointerCount = Math.max(0, pointerCount - 1)
  if (IS_SET(down) && !bPhoneOpen) {
    const ms = performance.now() - down.t
    const px = Math.hypot(event.clientX - down.x, event.clientY - down.y)
    const bStill = px <= tune.tapMaxPx
    // a mouse orbits with a right drag, so a left click always walks; a finger orbits by dragging
    const bWalk = down.button === MOUSE_LEFT && (event.pointerType === 'mouse' || (ms <= tune.tapMaxMs && bStill))
    const bLook = down.button === MOUSE_RIGHT && bStill
    lastGesture = `${bWalk ? 'WALK' : (bLook ? 'LOOK' : 'orbit/hold')} ${ms.toFixed(0)} ms ${px.toFixed(0)} px`
    if (bWalk || bLook) {
      onClick({ event, bWalk })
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
const PHONE_CODES = ['KeyQ', 'Slash']
const OPEN_CODES = ['KeyF', 'Enter', 'NumpadEnter']
const PHONE_BACK_CODES = ['Escape', 'KeyE', 'Backslash', 'NumpadMultiply']
const PREVENT_CODES = ['Slash', 'Enter', 'NumpadEnter', 'Backslash', 'NumpadMultiply', ...MOVE_CODES]

function onKeyPress (code: string): void {
  if (bPhoneOpen) {
    if ([...PHONE_CODES, ...PHONE_BACK_CODES].includes(code)) {
      togglePhone(false)
    }
  } else if (PHONE_CODES.includes(code)) {
    togglePhone(true)
  } else if (OPEN_CODES.includes(code)) {
    if (IS_SET(faced)) {
      cancelWalk()
      openPanel(faced)
    }
  } else if (code === 'Escape') {
    if (IS_SET(panelThing)) {
      closePanel()
    } else if (IS_AN_ARRAY_AND_NOT_EMPTY(path)) {
      cancelWalk()
    } else {
      togglePhone(true)
    }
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
const fadeRaycaster = new THREE.Raycaster()

function wrapAngle (angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

function turnToward (_: { yaw: number, target: number, dt: number }): number {
  return _.yaw + wrapAngle(_.target - _.yaw) * Math.min(1, tune.turnRate * _.dt)
}

function getHeldAxis (codeList: string[]): number {
  return codeList.some(code => heldCodes.has(code)) ? 1 : 0
}

function moveByKeys (_: { forward: number, right: number, dt: number }): void {
  const { forward, right, dt } = _
  let dx = 0
  let dz = 0
  if (tune.keyMode === 'camera') {
    // camera forward on the ground; right is forward turned a quarter clockwise
    const fx = -Math.sin(controls.azimuthAngle)
    const fz = -Math.cos(controls.azimuthAngle)
    const length = Math.hypot(fx * forward - fz * right, fz * forward + fx * right)
    dx = (fx * forward - fz * right) / length
    dz = (fz * forward + fx * right) / length
    yawGoal = Math.atan2(dx, dz)
  } else {
    pcYaw -= right * tune.tankTurnDeg * DEG * dt
    yawGoal = pcYaw
    dx = Math.sin(pcYaw) * forward
    dz = Math.cos(pcYaw) * forward
  }
  if (dx !== 0 || dz !== 0) {
    const from = pc.position
    const stride = tune.speed * dt
    // moveAlongSurface slides along walls instead of stopping at them
    const result = query.moveAlongSurface(snap(from).polyRef, from, { x: from.x + dx * stride, y: from.y, z: from.z + dz * stride })
    if (result.success) {
      pc.position.copy(result.resultPosition)
    }
  }
}

function stepKeys (dt: number): boolean {
  const forward = getHeldAxis(FORWARD_CODES) - getHeldAxis(BACK_CODES)
  const right = getHeldAxis(RIGHT_CODES) - getHeldAxis(LEFT_CODES)
  const bWantsMove = forward !== 0 || right !== 0
  if (bWantsMove && tune.bKeyCancelsWalk) {
    cancelWalk()
  }
  const bMoves = bWantsMove && !IS_AN_ARRAY_AND_NOT_EMPTY(path)
  if (bMoves) {
    moveByKeys({ forward, right, dt })
  }
  return bMoves
}

function stepWalk (dt: number): boolean {
  const bWalking = IS_AN_ARRAY_AND_NOT_EMPTY(path)
  let budget = tune.speed * dt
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
  if (IS_SET(walkTarget) && getFlatDistance(walkTarget) <= tune.reach) {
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
  return bWalking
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

function stepHeadLook (_: { dt: number, bMoving: boolean }): void {
  head.getWorldPosition(headPosition)
  // no focus, or the focus is underfoot (a reached ground click): look where the body goes
  let goalYaw = yawGoal
  let goalPitch = 0
  headLabel = _.bMoving ? 'movement' : 'ahead'
  if (IS_SET(headFocus)) {
    scratch.copy(headFocus).sub(headPosition)
    const flat = Math.hypot(scratch.x, scratch.z)
    const focusYaw = Math.atan2(scratch.x, scratch.z)
    // while the body moves, a focus past the neck's reach gives way to the movement direction until it stops
    const bReachable = !_.bMoving || Math.abs(wrapAngle(focusYaw - pcYaw)) <= tune.headMaxYawDeg * DEG
    if (flat > NEAR_FOCUS_M && bReachable) {
      goalYaw = focusYaw
      goalPitch = Math.atan2(scratch.y, flat)
      headLabel = 'clicked point'
    }
  }
  const blend = Math.min(1, tune.headTurnRate * _.dt)
  headYaw = wrapAngle(headYaw + wrapAngle(goalYaw - headYaw) * blend)
  headPitch += (goalPitch - headPitch) * blend
}

// facing follows the camera's look (#9): a keyboard player aims without clicking
function stepFacing (): void {
  camera.getWorldDirection(look)
  head.getWorldPosition(headPosition)
  let best: Thing | null = null
  let bestAngle = tune.coneDeg * DEG
  for (const thing of things) {
    if (getFlatDistance(thing) <= tune.fReach) {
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
  promptElement.style.display = (IS_SET(faced) && !IS_SET(panelThing) && !bPhoneOpen) ? 'block' : 'none'
  promptElement.textContent = `[F] ${faced?.name ?? '-'}`
  // the head shows the look direction, within a neck limit
  const neckLimit = tune.headMaxYawDeg * DEG
  head.rotation.y = tune.bHeadTurns ? clamp(wrapAngle(headYaw - pcYaw), -neckLimit, neckLimit) : 0
  head.rotation.x = tune.bHeadTurns ? clamp(-headPitch, -0.6, 0.6) : 0
}

function stepFade (): void {
  if (tune.wallMode === 'fade') {
    const occluderList = getOccluderList()
    const target = controls.getTarget(new THREE.Vector3())
    const toCamera = camera.position.clone().sub(target)
    fadeRaycaster.set(target, toCamera.clone().normalize())
    fadeRaycaster.far = toCamera.length()
    const hitSet = new Set(fadeRaycaster.intersectObjects(occluderList, false).map(hit => hit.object))
    for (const mesh of occluderList) {
      mesh.material.opacity = hitSet.has(mesh) ? FADED_OPACITY : 1
    }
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
  const size = renderer.getDrawingBufferSize(new THREE.Vector2())
  stateElement.textContent = [
    `fps ${fps}   DPR ${renderer.getPixelRatio().toFixed(2)} (device ${devicePixelRatio.toFixed(2)})   buffer ${size.x}x${size.y}`,
    `vFov ${camera.fov.toFixed(1)}°   dist ${controls.distance.toFixed(2)}   az ${(controls.azimuthAngle / DEG).toFixed(0)}°   polar ${(controls.polarAngle / DEG).toFixed(0)}°`,
    `PC ${pc.position.x.toFixed(1)}, ${pc.position.z.toFixed(1)}   ${getWalkLabel()}`,
    `faced ${faced?.name ?? '-'}   panel ${panelThing?.name ?? '-'}   phone ${bPhoneOpen ? 'held' : 'holstered'}   head ${(headYaw / DEG).toFixed(0)}° on ${headLabel}`,
    `last gesture ${lastGesture}   keys ${OR_DASH([...heldCodes].join(' '))}`,
  ].join('\n')
}

const timer = new THREE.Timer()
renderer.setAnimationLoop(now => {
  timer.update(now)
  const dt = Math.min(timer.getDelta(), MAX_FRAME_S)
  const bKeyMoved = !bPhoneOpen && stepKeys(dt)
  const bWalked = !bPhoneOpen && stepWalk(dt)
  pcYaw = turnToward({ yaw: pcYaw, target: yawGoal, dt })
  pc.rotation.y = pcYaw
  controls.moveTo(pc.position.x, pc.position.y + tune.targetHeight, pc.position.z, tune.bFollowLag)
  const bSwingBehind = (tune.follow === 'behind-on-keys' && bKeyMoved) || (tune.follow === 'behind-always' && (bKeyMoved || bWalked))
  if (bSwingBehind) {
    const azimuth = controls.azimuthAngle
    controls.rotateAzimuthTo(azimuth + wrapAngle(pcYaw + Math.PI - azimuth) * Math.min(1, tune.behindRate * dt), false)
  }
  controls.update(dt)
  stepFade()
  stepHeadLook({ dt, bMoving: bKeyMoved || bWalked })
  stepFacing()
  renderer.render(scene, camera)
  frameCount += 1
  fpsSeconds += dt
  if (fpsSeconds >= READOUT_EVERY_S) {
    fps = Math.round(frameCount / fpsSeconds)
    frameCount = 0
    fpsSeconds = 0
    readout()
  }
})

// ---------- tuning panel ----------
async function enterFullscreen (): Promise<void> {
  await document.documentElement.requestFullscreen()
  // keyboard lock keeps Esc for the game in fullscreen (Chromium only; hold Esc to leave)
  await navigator.keyboard?.lock(['Escape'])
}

const gui = new GUI({ title: 'PROTOTYPE #8 tuning' })
const cameraFolder = gui.addFolder('Camera')
cameraFolder.add(tune, 'minDist', 0.5, 5, 0.1)
cameraFolder.add(tune, 'maxDist', 2, 20, 0.5)
cameraFolder.add(tune, 'targetHeight', 0.5, 2.2, 0.05)
cameraFolder.add(tune, 'shoulderX', -1.5, 1.5, 0.05)
cameraFolder.add(tune, 'shoulderY', -1, 1, 0.05)
cameraFolder.add(tune, 'rotateSpeed', 0.2, 3, 0.05).name('orbit sensitivity')
cameraFolder.add(tune, 'dollySpeed', 0.2, 3, 0.05).name('zoom sensitivity')
cameraFolder.add(tune, 'smoothTime', 0, 1, 0.01)
cameraFolder.add(tune, 'draggingSmoothTime', 0, 0.5, 0.01)
cameraFolder.add(tune, 'minPolarDeg', 0, 90, 1)
cameraFolder.add(tune, 'maxPolarDeg', 60, 170, 1)
cameraFolder.add(tune, 'bFollowLag').name('follow with lag')
cameraFolder.add(tune, 'wallMode', ['pull-in', 'fade', 'none']).name('wall between cam and PC')
cameraFolder.add(tune, 'bRoof').name('room roof')
cameraFolder.add(tune, 'bShowNavMesh').name('show navmesh')
cameraFolder.onChange(applyCamera)
const viewFolder = gui.addFolder('View')
viewFolder.add(tune, 'hFov', 60, 140, 1).name('horizontal FOV')
viewFolder.add(tune, 'vFovMax', 50, 140, 1).name('vertical FOV cap (portrait)')
viewFolder.add(tune, 'dprCap', 0.5, 3, 0.25).name('pixel ratio cap')
viewFolder.add({ fullscreen: enterFullscreen }, 'fullscreen')
viewFolder.onChange(resize)
const tapFolder = gui.addFolder('Tap vs orbit (touch)')
tapFolder.add(tune, 'tapMaxMs', 50, 800, 10)
tapFolder.add(tune, 'tapMaxPx', 1, 40, 1)
const moveFolder = gui.addFolder('Move and reach')
moveFolder.add(tune, 'speed', 1, 8, 0.1).name('PC speed m/s')
moveFolder.add(tune, 'turnRate', 2, 30, 1).name('PC turn rate')
moveFolder.add(tune, 'reach', 0.3, 3, 0.05).name('click reach m')
const keyFolder = gui.addFolder('Keyboard')
keyFolder.add(tune, 'keyMode', ['camera', 'tank']).name('movement relative to')
keyFolder.add(tune, 'follow', ['stay', 'behind-on-keys', 'behind-always']).name('camera during movement')
keyFolder.add(tune, 'behindRate', 0.5, 10, 0.1).name('swing-behind rate')
keyFolder.add(tune, 'tankTurnDeg', 45, 360, 5).name('tank turn °/s')
keyFolder.add(tune, 'bKeyCancelsWalk').name('key cancels click walk')
const faceFolder = gui.addFolder('Facing (F / Enter)')
faceFolder.add(tune, 'coneDeg', 5, 90, 1).name('cone half-angle °')
faceFolder.add(tune, 'fReach', 0.3, 3, 0.05).name('F reach m')
faceFolder.add(tune, 'bHeadTurns').name('head turns')
faceFolder.add(tune, 'headMaxYawDeg', 0, 120, 5)
faceFolder.add(tune, 'headTurnRate', 1, 30, 0.5).name('head turn rate')
gui.add(tune, 'phoneCamera', ['none', 'closer']).name('camera when phone held')
gui.add({ copy: () => prompt('Settings (copy this)', JSON.stringify(tune)) }, 'copy').name('copy settings')
if (innerWidth < 700) {
  gui.close()
}

applyCamera()
resize()
Object.assign(window, { proto: { tune, things, pc, camera, controls } }) // console poking and the smoke test
