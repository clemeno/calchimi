import { Component, DestroyRef, ElementRef, effect, inject, input } from '@angular/core'
import type { NavMesh, NavMeshQuery, Vector3 as NavPoint } from '@recast-navigation/core'
import CameraControls from 'camera-controls'
import { IS_SET } from 'cme-utils'
import type { AnimationAction, Object3D } from 'three'
import { AnimationClip, AnimationMixer, Box3, Euler, Group, MathUtils, Matrix4, Mesh, PerspectiveCamera, Quaternion, Ray, Raycaster, Scene, SkinnedMesh, Sphere, Spherical, Texture, Vector2, Vector3, Vector4, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { GrowthStage } from './game/bed'
import { GET_BED_GROWTH } from './game/bed'
import type { PanelTarget } from './game.service'
import { Game, PANEL_KIND_LIST } from './game.service'
import { BUILD_HOLSTER } from './holster'
import { BUILD_PATIENT_VIEW } from './patient-view'
import type { Thing } from './plot'
import { BUILD_PLOT } from './plot'
import { ADVENTURER_SCALE, TURN_RATE, WALK_ALONG, WALK_SPEED, WRAP_ANGLE } from './walk'
import { BUILD_WORLD_TIME } from './world-time'

CameraControls.install({ THREE: { Box3, MathUtils, Matrix4, Quaternion, Raycaster, Sphere, Spherical, Vector2, Vector3, Vector4 } })

// the movement keys, read by physical key (KeyboardEvent.code), so ZQSD works on AZERTY with no setting
const FORWARD_CODE_LIST = ['KeyW', 'ArrowUp']
const BACK_CODE_LIST = ['KeyS', 'ArrowDown']
const LEFT_CODE_LIST = ['KeyA', 'ArrowLeft']
const RIGHT_CODE_LIST = ['KeyD', 'ArrowRight']
export const MOVE_CODE_LIST = [...FORWARD_CODE_LIST, ...BACK_CODE_LIST, ...LEFT_CODE_LIST, ...RIGHT_CODE_LIST]

// the camera and input values (spec #19, Camera and input), settled on the prototype/camera-feel branch
const DEG = MathUtils.DEG2RAD
const MIN_DISTANCE = 1.5
const MAX_DISTANCE = 8
const TARGET_HEIGHT = 1.5
const SHOULDER_X = 0.6
const SHOULDER_Y = 0.2
const SMOOTH_TIME = 0.15
const DRAGGING_SMOOTH_TIME = 0.08
const MIN_POLAR = 20 * DEG
const MAX_POLAR = 100 * DEG
const HORIZONTAL_FOV = 110
const MAX_VERTICAL_FOV = 100
// how far in front of a wall the camera stops: the near plane must not cut into it
const CAMERA_MARGIN_M = 0.2
const TAP_MAX_MS = 250
const TAP_MAX_PX = 8
// past 1.5 device pixels per CSS pixel, 4K screens and phones pay for pixels nobody sees
const MAX_PIXEL_RATIO = 1.5
// the longest frame the PC moves by: a long frame after a stall must not teleport it
const MAX_FRAME_S = 0.1
const MOUSE_LEFT = 0
const MOUSE_RIGHT = 2
const HEAD_TURN_RATE = 6
const HEAD_MAX_YAW = 70 * DEG
// the nod limit, from the prototype
const HEAD_MAX_PITCH = 0.6
// a focus this close on the ground has no clear direction: the head looks ahead
const NEAR_FOCUS_M = 0.5
// within this of straight behind, the sign of a focus's angle flips with the idle sway
const BEHIND_SLACK = 10 * DEG
// how high a wall stands while the cutaway drops it
const CUT_H = 0.3
const ANIMATION_FADE_S = 0.2
// the Mage's held items: the PC works with bare hands
const HIDDEN_NODE_LIST = ['Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff']
// cells of 0.1 m; a 0.3 m radius around the PC, 1.8 m of headroom, 0.2 m steps
const NAV_MESH_CONFIG = { cs: 0.1, ch: 0.1, walkableRadius: 3, walkableHeight: 18, walkableClimb: 2 }
// the y extent stays below the 0.45 m Bed tops, so a click never snaps onto the navmesh island on top of furniture
const NAV_QUERY_OPTION = { halfExtents: { x: 3, y: 0.25, z: 3 } }
// an object's panel opens within this flat distance of its box; F and Enter pick within it and this half-angle of the camera's look
const REACH_M = 1.2
const FACING_HALF_ANGLE = 30 * DEG
// a plant's look by growth stage, so its readiness shows from a distance: sprouts, leaves, then the grown plant; a model from props.glb, at most `height` m high
const STAGE_LOOK: Record<GrowthStage, { model: string, height: number }> = {
  sprout: { model: 'crops_leafsStageA', height: 0.25 },
  growing: { model: 'crops_leafsStageB', height: 0.45 },
  ready: { model: 'plant_bush', height: 0.6 },
}
// a ready plant's own model, where props.glb has one: its flowers, its fronds, its root
const READY_MODEL_BY_PLANT: Partial<Record<string, string>> = {
  'lemon-balm': 'plant_bushDetailed',
  thyme: 'plant_bushSmall',
  rosemary: 'plant_bushTriangle',
  chamomile: 'flower_yellowB',
  lavender: 'flower_purpleA',
  calendula: 'flower_yellowA',
  elder: 'plant_bushLarge',
  fennel: 'plant_flatTall',
  valerian: 'crop_turnip',
  marshmallow: 'crop_turnip',
}

// a busy Setup glows warm, its intensity pulsing between min and max once a real second
const BUSY_GLOW = { color: 0xffa040, min: 0.15, max: 0.5, periodMs: 1000 }
// a Setup spot shows its Setup this faintly until one is installed there
const EMPTY_SETUP_OPACITY = 0.3

// a mesh is drawn, and takes clicks, only while it and every ancestor are visible: an empty Bed hides its plant's group, not each tuft
function IS_SHOWN (v: Object3D): boolean {
  let bShown = v.visible
  v.traverseAncestors(ancestor => { bShown &&= ancestor.visible })
  return bShown
}

// the distance from a point to a box, on the ground plane
function FLAT_DISTANCE_TO_BOX (_: { point: Vector3, box: Box3 }): number {
  const { point, box } = _
  return Math.hypot(Math.max(box.min.x - point.x, 0, point.x - box.max.x), Math.max(box.min.z - point.z, 0, point.z - box.max.z))
}

// the smallest angle on the ground plane between a direction and any point of a box seen from outside it: a convex shape spans the angles of its corners
function FLAT_ANGLE_TO_BOX (_: { origin: Vector3, direction: Vector3, box: Box3 }): number {
  const { origin, direction, box } = _
  const angleList = [[box.min.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.min.z], [box.max.x, box.max.z]].map(([x = 0, z = 0]) => {
    const dx = x - origin.x
    const dz = z - origin.z
    return Math.atan2(direction.x * dz - direction.z * dx, direction.x * dx + direction.z * dz)
  })
  const low = Math.min(...angleList)
  const high = Math.max(...angleList)
  // corners on both sides of straight behind wrap past ±180°: the box is behind
  const bBehind = high - low > Math.PI
  return bBehind ? Math.PI : low <= 0 && high >= 0 ? 0 : Math.min(Math.abs(low), Math.abs(high))
}

// the one component that owns the canvas and the render loop, which drives game time (ADR 0001)
@Component({
  selector: 'app-scene-view',
  template: '',
  styles: ':host { position: absolute; inset: 0; } :host > canvas { display: block; }',
})
export class SceneView {
  // the movement keys held down, kept by the app's keyboard handler
  readonly heldCodeSet = new Set<string>()
  // the height a bottom sheet covers, in CSS pixels: the view shifts up to frame the PC in the strip above it
  readonly bottomInset = input(0)

  private readonly renderer = new WebGLRenderer({ antialias: true })
  private readonly camera = new PerspectiveCamera(MAX_VERTICAL_FOV, 1, 0.05, 300)
  private readonly controls = new CameraControls(this.camera, this.renderer.domElement)
  private readonly scene = new Scene()
  private readonly game = inject(Game)
  private readonly plot = BUILD_PLOT()
  // the sky, the sun, the lamps, the wall calendar and clock, by the hour
  private readonly stepWorldTime = BUILD_WORLD_TIME({ scene: this.scene, plot: this.plot })
  // the waiting Patients, walking in and waiting at their spots
  private readonly patientView = BUILD_PATIENT_VIEW({ scene: this.scene, plot: this.plot })
  // the Smartphone at the belt, hung on the Mage once loaded
  private readonly holster = BUILD_HOLSTER()
  // the PC's position and facing: view state, never saved; the Mage model joins it once loaded
  private readonly pc = new Group()
  private yaw = Math.PI
  private yawGoal = Math.PI
  // the remaining waypoints of a click walk
  private path: NavPoint[] = []
  private nav: { navMesh: NavMesh, query: NavMeshQuery } | null = null
  private animation: { mixer: AnimationMixer, idle: AnimationAction, walk: AnimationAction, head: Object3D, neck: Object3D } | null = null
  private bWalkPlaying = false
  // what the head looks at, the last point clicked, or null to look ahead; its yaw is in world angles
  private headFocus: Vector3 | null = null
  // a click walk to anything but an object ends the look once the PC gets there
  private bFocusEndsWithWalk = false
  // the object a click walk goes to: its panel opens once the PC is within reach of its box
  private reach: { target: PanelTarget, box: Box3 } | null = null
  // each Bed plant's last shown model, or '': the plant changes only when it does
  private readonly plantModelById = new Map<string, string>()
  private headYaw = Math.PI
  private headPitch = 0
  // the head's animated pose, without the turn
  private readonly headPose = new Quaternion()
  // the press that may become a click or a tap: one pointer down, none before it; bDragged once it strays past a tap's 8 px
  private down: { x: number, y: number, t: number, button: number, pointerId: number, bDragged: boolean } | null = null
  private pointerCount = 0
  private readonly raycaster = new Raycaster()
  private readonly cameraRaycaster = new Raycaster()
  private readonly target = new Vector3()
  private readonly scratch = new Vector3()
  private readonly previous = new Vector3()
  private readonly eye = new Vector3()
  private readonly headPosition = new Vector3()
  private readonly look = new Vector3()
  private readonly ray = new Ray()
  private readonly euler = new Euler(0, 0, 0, 'YXZ')
  private readonly turn = new Quaternion()
  private readonly neckTurn = new Quaternion()
  private readonly pcInverse = new Quaternion()

  constructor () {
    const { game } = this
    const destroyRef = inject(DestroyRef)
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    const { renderer, camera, controls, scene, plot, pc } = this
    const canvas = renderer.domElement
    host.append(canvas)

    scene.add(plot.group, pc)
    pc.position.copy(plot.start)
    pc.rotation.y = this.yaw

    // a left click walks, a right drag orbits, the wheel zooms; one finger orbits, two pinch
    controls.mouseButtons.left = CameraControls.ACTION.NONE
    controls.mouseButtons.right = CameraControls.ACTION.ROTATE
    controls.mouseButtons.middle = CameraControls.ACTION.DOLLY
    controls.mouseButtons.wheel = CameraControls.ACTION.DOLLY
    controls.touches.one = CameraControls.ACTION.TOUCH_ROTATE
    controls.touches.two = CameraControls.ACTION.TOUCH_DOLLY
    controls.touches.three = CameraControls.ACTION.NONE
    controls.minDistance = MIN_DISTANCE
    controls.maxDistance = MAX_DISTANCE
    controls.smoothTime = SMOOTH_TIME
    controls.draggingSmoothTime = DRAGGING_SMOOTH_TIME
    controls.minPolarAngle = MIN_POLAR
    controls.maxPolarAngle = MAX_POLAR
    controls.colliderMeshes = plot.colliderList
    controls.setFocalOffset(SHOULDER_X, SHOULDER_Y, 0, false)
    controls.setLookAt(pc.position.x, 3, pc.position.z + 4, pc.position.x, TARGET_HEIGHT, pc.position.z, false)

    // browser zoom, the UI scale (spec #19), changes devicePixelRatio along with the CSS size
    const resizeObserver = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = host
      const aspect = clientWidth / clientHeight
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO))
      renderer.setSize(clientWidth, clientHeight)
      // three's fov is vertical: derive it from the horizontal one, capped for screens held upright
      camera.fov = Math.min(2 * Math.atan(Math.tan(HORIZONTAL_FOV * DEG / 2) / aspect) / DEG, MAX_VERTICAL_FOV)
      camera.aspect = aspect
      this.frameView()
    })
    resizeObserver.observe(host)
    effect(() => { this.frameView() })

    // Pointer Events only: a mouse orbits with a right drag, so a left click always walks; a finger orbits by dragging, so only a tap walks
    const listening = new AbortController()
    canvas.addEventListener('pointerdown', event => {
      this.pointerCount += 1
      this.down = this.pointerCount === 1 ? { x: event.clientX, y: event.clientY, t: event.timeStamp, button: event.button, pointerId: event.pointerId, bDragged: false } : null
    })
    // a drag that comes back to where it started is still a drag
    window.addEventListener('pointermove', event => {
      const { down } = this
      if (IS_SET(down) && down.pointerId === event.pointerId && Math.hypot(event.clientX - down.x, event.clientY - down.y) > TAP_MAX_PX) {
        down.bDragged = true
      }
    }, { signal: listening.signal })
    window.addEventListener('pointerup', event => {
      this.pointerCount = Math.max(0, this.pointerCount - 1)
      const { down } = this
      if (IS_SET(down) && down.pointerId === event.pointerId) {
        const bStill = !down.bDragged && Math.hypot(event.clientX - down.x, event.clientY - down.y) <= TAP_MAX_PX
        const bWalk = down.button === MOUSE_LEFT && (event.pointerType === 'mouse' || (event.timeStamp - down.t <= TAP_MAX_MS && bStill))
        // a right drag orbits; a right click without one only turns the head
        const bLook = down.button === MOUSE_RIGHT && bStill
        if (bWalk || bLook) {
          this.clickAt({ event, bWalk })
        }
        this.down = null
      }
    }, { signal: listening.signal })
    window.addEventListener('pointercancel', () => {
      this.pointerCount = Math.max(0, this.pointerCount - 1)
      this.down = null
    }, { signal: listening.signal })

    this.loadNavMesh(destroyRef).catch((error: unknown) => { console.error('the navmesh failed to build: the PC cannot walk', error) })
    this.loadMage(destroyRef).catch((error: unknown) => { console.error('Mage.glb failed to load', error) })

    let lastTime: number | undefined
    renderer.setAnimationLoop(time => {
      const dtMs = time - (lastTime ?? time)
      lastTime = time
      game.tick(dtMs)
      this.step(Math.min(dtMs / 1000, MAX_FRAME_S))
      renderer.render(scene, camera)
    })

    destroyRef.onDestroy(() => {
      renderer.setAnimationLoop(null)
      resizeObserver.disconnect()
      listening.abort()
      controls.dispose()
      this.nav?.query.destroy()
      this.nav?.navMesh.destroy()
      scene.traverse(object => {
        if (object instanceof SkinnedMesh) {
          object.skeleton.dispose()
        }
        if (object instanceof Mesh) {
          object.geometry.dispose()
          for (const material of [object.material].flat()) {
            for (const value of Object.values(material)) {
              if (value instanceof Texture) {
                value.dispose()
              }
            }
            material.dispose()
          }
        }
      })
      renderer.dispose()
      canvas.remove()
    })
  }

  // the Plot's things and the waiting Patients
  private get thingList (): Thing[] {
    return [...this.plot.thingList, ...this.patientView.thingList]
  }

  // a click walk is going on, or waits to open a panel
  get bWalking (): boolean {
    return this.path.length > 0 || IS_SET(this.reach)
  }

  // stops a click walk, with the panel it was going to open and the look at the ground point it was going to; the app's keyboard handler calls it on Esc
  cancelWalk (): void {
    this.path = []
    this.reach = null
    if (this.bFocusEndsWithWalk) {
      this.headFocus = null
    }
  }

  // a bottom sheet's height shifts the view up by half of it, so the PC sits in the middle of the strip above it
  private frameView (): void {
    const { camera } = this
    const { width, height } = this.renderer.domElement.getBoundingClientRect()
    const inset = this.bottomInset()
    if (inset > 0 && width > 0) {
      camera.setViewOffset(width, height, 0, inset / 2, width, height)
    } else {
      camera.clearViewOffset()
    }
  }

  // recast loads with the Plot, through a dynamic import, so it stays out of the initial bundle
  private async loadNavMesh (destroyRef: DestroyRef): Promise<void> {
    const [{ init, NavMeshQuery }, { threeToSoloNavMesh }] = await Promise.all([import('@recast-navigation/core'), import('@recast-navigation/three')])
    await init()
    this.plot.group.updateMatrixWorld()
    const result = threeToSoloNavMesh(this.plot.navInputList, NAV_MESH_CONFIG)
    if (!result.success) {
      throw new Error(result.error)
    }
    if (destroyRef.destroyed) {
      result.navMesh.destroy()
    } else {
      const query = new NavMeshQuery(result.navMesh)
      this.nav = { navMesh: result.navMesh, query }
      const { point } = query.findClosestPoint(this.plot.start, NAV_QUERY_OPTION)
      // the Plot is flat: the PC keeps to y 0, below the navmesh's one-cell rise
      this.pc.position.set(point.x, 0, point.z)
    }
  }

  private async loadMage (destroyRef: DestroyRef): Promise<void> {
    const { scene: mage, animations } = await new GLTFLoader().loadAsync('models/Mage.glb')
    const idleClip = AnimationClip.findByName(animations, 'Idle')
    const walkClip = AnimationClip.findByName(animations, 'Walking_A')
    if (!IS_SET(idleClip) || !IS_SET(walkClip)) {
      throw new Error('Mage.glb lacks its Idle or Walking_A clip')
    }
    const hips = mage.getObjectByName('hips')
    const head = mage.getObjectByName('head')
    const neck = head?.parent
    if (!IS_SET(head) || !IS_SET(neck) || !IS_SET(hips)) {
      throw new Error('Mage.glb lacks its head or hips bone')
    }
    hips.add(this.holster.group)
    for (const name of HIDDEN_NODE_LIST) {
      const node = mage.getObjectByName(name)
      if (IS_SET(node)) {
        node.visible = false
      }
    }
    // never uploaded to the GPU after a destroy, so there is nothing to dispose
    if (!destroyRef.destroyed) {
      const mixer = new AnimationMixer(mage)
      this.animation = { mixer, idle: mixer.clipAction(idleClip), walk: mixer.clipAction(walkClip), head, neck }
      this.animation.idle.play()
      this.headPose.copy(head.quaternion)
      mage.scale.setScalar(ADVENTURER_SCALE)
      this.pc.add(mage)
    }
  }

  // the head looks at the point or object clicked; a left click or a tap also walks along a navmesh path, to the ground under it or to an object's nearest side, and cancels the walk before it
  private clickAt (_: { event: PointerEvent, bWalk: boolean }): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new Vector2((_.event.clientX - rect.left) / rect.width * 2 - 1, -(_.event.clientY - rect.top) / rect.height * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    // hidden meshes take no click: the roof while the PC is inside, what hangs on a dropped wall, an empty Bed's plant, a Patient on their way
    const hit = this.raycaster.intersectObjects([this.plot.group, this.patientView.hitGroup]).find(each => IS_SHOWN(each.object))
    if (_.bWalk) {
      this.cancelWalk()
    }
    if (IS_SET(hit)) {
      const clicked = hit.object.userData as Partial<PanelTarget>
      const bObject = IS_SET(clicked.kind)
      this.headFocus = bObject ? new Box3().setFromObject(hit.object).getCenter(new Vector3()) : hit.point.clone()
      this.bFocusEndsWithWalk = _.bWalk && !bObject
      const thing = this.thingList.find(each => each.id === clicked.id && PANEL_KIND_LIST.includes(each.kind))
      if (_.bWalk && IS_SET(thing) && FLAT_DISTANCE_TO_BOX({ point: this.pc.position, box: thing.box }) <= REACH_M) {
        this.game.panelTarget.set({ kind: thing.kind, id: thing.id })
      } else if (_.bWalk) {
        this.reach = IS_SET(thing) ? { target: { kind: thing.kind, id: thing.id }, box: thing.box } : null
        // an object's nearest side: the point of its box closest to the PC, which the navmesh moves out to where the PC can stand
        this.walkTo(IS_SET(thing) ? thing.box.clampPoint(this.pc.position, new Vector3()) : hit.point)
      }
    }
  }

  private walkTo (point: Vector3): void {
    if (IS_SET(this.nav)) {
      const { query } = this.nav
      const end = query.findClosestPoint({ x: point.x, y: 0, z: point.z }, NAV_QUERY_OPTION)
      const result = end.success ? query.computePath(this.pc.position, end.point, NAV_QUERY_OPTION) : null
      if (IS_SET(result) && result.success) {
        this.path = result.path
      }
    }
  }

  private getHeldAxis (codeList: string[]): number {
    return codeList.some(code => this.heldCodeSet.has(code)) ? 1 : 0
  }

  // keys move relative to the camera, which stays where the player left it; a key cancels a click walk
  private stepKeys (_: { dt: number, query: NavMeshQuery }): void {
    const forward = this.getHeldAxis(FORWARD_CODE_LIST) - this.getHeldAxis(BACK_CODE_LIST)
    const right = this.getHeldAxis(RIGHT_CODE_LIST) - this.getHeldAxis(LEFT_CODE_LIST)
    if (forward !== 0 || right !== 0) {
      this.cancelWalk()
      // the camera's forward on the ground; right is forward turned a quarter clockwise
      const fx = -Math.sin(this.controls.azimuthAngle)
      const fz = -Math.cos(this.controls.azimuthAngle)
      const direction = this.scratch.set(fx * forward - fz * right, 0, fz * forward + fx * right).normalize()
      this.yawGoal = Math.atan2(direction.x, direction.z)
      const from = this.pc.position
      const stride = WALK_SPEED * _.dt
      const { polyRef } = _.query.findClosestPoint(from, NAV_QUERY_OPTION)
      // moveAlongSurface slides along walls instead of stopping at them
      const result = _.query.moveAlongSurface(polyRef, from, { x: from.x + direction.x * stride, y: from.y, z: from.z + direction.z * stride })
      if (result.success) {
        from.set(result.resultPosition.x, 0, result.resultPosition.z)
      }
    }
  }

  private stepWalk (dt: number): void {
    const bWalking = this.path.length > 0
    this.yawGoal = WALK_ALONG({ position: this.pc.position, path: this.path, distance: WALK_SPEED * dt }) ?? this.yawGoal
    if (bWalking && this.path.length === 0 && this.bFocusEndsWithWalk) {
      this.headFocus = null
    }
  }

  private step (dt: number): void {
    const { pc, controls } = this
    this.previous.copy(pc.position)
    if (IS_SET(this.nav)) {
      this.stepKeys({ dt, query: this.nav.query })
      this.stepWalk(dt)
    }
    this.yaw += WRAP_ANGLE(this.yawGoal - this.yaw) * Math.min(1, TURN_RATE * dt)
    pc.rotation.y = this.yaw
    if (IS_SET(this.animation)) {
      const bMoving = !this.previous.equals(pc.position)
      if (bMoving !== this.bWalkPlaying) {
        this.bWalkPlaying = bMoving
        const { idle, walk } = this.animation
        const [from, to] = bMoving ? [idle, walk] : [walk, idle]
        from.fadeOut(ANIMATION_FADE_S)
        to.reset().fadeIn(ANIMATION_FADE_S).play()
      }
      const { mixer, head, neck } = this.animation
      // the mixer writes a bone back only when its animated value changes: undo last frame's turn first, or the turns pile up
      head.quaternion.copy(this.headPose)
      mixer.update(dt)
      this.headPose.copy(head.quaternion)
      this.stepHead({ dt, bMoving, head, neck })
    }
    if (IS_SET(this.reach) && FLAT_DISTANCE_TO_BOX({ point: pc.position, box: this.reach.box }) <= REACH_M) {
      this.game.panelTarget.set(this.reach.target)
      this.reach = null
    }
    this.stepPlants()
    this.stepSetups()
    this.plot.parcel.visible = this.game.state().parcelList.length > 0
    this.patientView.step({ state: this.game.state(), dt })
    this.holster.step({ notificationCount: this.game.state().notificationCount, bUnread: this.game.unreadCount() > 0, dt })
    this.stepWorldTime(this.game.now)
    // the camera follows without lag; its own smoothing only eases orbit and zoom
    controls.moveTo(pc.position.x, pc.position.y + TARGET_HEIGHT, pc.position.z, false)
    this.stepCutaway()
    controls.update(dt)
    // camera-controls tests its colliders from the target, before the shoulder offset moves the camera aside: pull it in front of whatever still stands between
    const target = controls.getTarget(this.target)
    const toCamera = this.scratch.subVectors(this.camera.position, target)
    this.cameraRaycaster.far = toCamera.length()
    this.cameraRaycaster.set(target, toCamera.normalize())
    const [hit] = this.cameraRaycaster.intersectObjects(controls.colliderMeshes, false)
    if (IS_SET(hit)) {
      this.camera.position.copy(target).addScaledVector(this.cameraRaycaster.ray.direction, Math.max(0, hit.distance - CAMERA_MARGIN_M))
    }
    this.stepFacing()
  }

  // what F or Enter would open: the object in reach with the smallest angle to the camera's look from the PC's head, within the half-angle
  private stepFacing (): void {
    const origin = this.animation?.head.getWorldPosition(this.headPosition) ?? this.pc.position
    const direction = this.camera.getWorldDirection(this.look)
    let best: { target: PanelTarget, angle: number } | null = null
    for (const thing of this.thingList) {
      const bInReach = PANEL_KIND_LIST.includes(thing.kind) && IS_SHOWN(thing.mesh) && FLAT_DISTANCE_TO_BOX({ point: this.pc.position, box: thing.box }) <= REACH_M
      const angle = bInReach ? FLAT_ANGLE_TO_BOX({ origin, direction, box: thing.box }) : Math.PI
      if (angle <= FACING_HALF_ANGLE && angle < (best?.angle ?? Math.PI)) {
        best = { target: { kind: thing.kind, id: thing.id }, angle }
      }
    }
    const facing = this.game.facingTarget()
    if (best?.target.id !== facing?.id) {
      this.game.facingTarget.set(best?.target ?? null)
    }
  }

  // each Bed's plant shows its growth stage, computed from the time every frame (spec #19, Modules)
  private stepPlants (): void {
    const state = this.game.state()
    for (const bedId of this.plot.bedIdList) {
      const growth = GET_BED_GROWTH({ state, now: this.game.now, bedId })
      const look = IS_SET(growth) ? STAGE_LOOK[growth.stage] : { model: '', height: 0 }
      const model = growth?.stage === 'ready' ? READY_MODEL_BY_PLANT[growth.plantId] ?? look.model : look.model
      // until props.glb loads, setPlant shows nothing and is tried again
      if (model !== this.plantModelById.get(bedId) && this.plot.setPlant({ bedId, model, height: look.height })) {
        this.plantModelById.set(bedId, model)
      }
    }
  }

  // an empty spot shows its Setup faintly, and a busy Setup shows from a distance (spec #19, Laboratory)
  private stepSetups (): void {
    const { setupList } = this.game.state()
    const wave = (1 + Math.sin(performance.now() / BUSY_GLOW.periodMs * 2 * Math.PI)) / 2
    for (const [id, materialList] of this.plot.setupMaterialById) {
      const setup = setupList.find(each => each.id === id)
      const bInstalled = IS_SET(setup)
      for (const material of materialList) {
        if (material.transparent === bInstalled) {
          material.transparent = !bInstalled
          material.opacity = bInstalled ? 1 : EMPTY_SETUP_OPACITY
          // transparency picks another shader program
          material.needsUpdate = true
        }
        material.emissive.setHex(BUSY_GLOW.color).multiplyScalar(IS_SET(setup?.batch) ? BUSY_GLOW.min + (BUSY_GLOW.max - BUSY_GLOW.min) * wave : 0)
      }
    }
  }

  // the head turns toward its focus at 6/s, within ±70° of the body, on top of the animated pose; while the PC moves, a focus past that gives way to the walking direction
  private stepHead (_: { dt: number, bMoving: boolean, head: Object3D, neck: Object3D }): void {
    const { yaw } = this
    let goalYaw = this.yawGoal
    let goalPitch = 0
    if (IS_SET(this.headFocus)) {
      const toFocus = this.scratch.copy(this.headFocus).sub(_.head.getWorldPosition(this.headPosition))
      const flat = Math.hypot(toFocus.x, toFocus.z)
      const focusYaw = Math.atan2(toFocus.x, toFocus.z)
      if (flat > NEAR_FOCUS_M && (!_.bMoving || Math.abs(WRAP_ANGLE(focusYaw - yaw)) <= HEAD_MAX_YAW)) {
        goalYaw = focusYaw
        goalPitch = Math.atan2(toFocus.y, flat)
      }
    }
    const blend = Math.min(1, HEAD_TURN_RATE * _.dt)
    const offset = WRAP_ANGLE(goalYaw - yaw)
    const turned = WRAP_ANGLE(this.headYaw - yaw)
    // right behind the PC, the head keeps the side it is turned to instead of swinging between the limits
    const side = Math.abs(offset) > Math.PI - BEHIND_SLACK && turned !== 0 ? Math.sign(turned) : Math.sign(offset)
    // the goal is held within the neck's reach, so a head turned to the limit leaves it as soon as the focus moves
    this.headYaw += WRAP_ANGLE(yaw + side * Math.min(Math.abs(offset), HEAD_MAX_YAW) - this.headYaw) * blend
    this.headPitch += (MathUtils.clamp(goalPitch, -HEAD_MAX_PITCH, HEAD_MAX_PITCH) - this.headPitch) * blend
    // the body turns too: the head's yaw is clamped again, relative to it
    const relativeYaw = MathUtils.clamp(WRAP_ANGLE(this.headYaw - yaw), -HEAD_MAX_YAW, HEAD_MAX_YAW)
    // the turn in the PC's frame (a positive x rotation nods down), carried into the neck's frame: neck⁻¹ · turn · neck
    const turn = this.turn.setFromEuler(this.euler.set(-this.headPitch, relativeYaw, 0))
    const neck = _.neck.getWorldQuaternion(this.neckTurn).premultiply(this.pcInverse.copy(this.pc.quaternion).invert())
    turn.multiply(neck).premultiply(neck.invert())
    _.head.quaternion.premultiply(turn)
  }

  // the cutaway (spec #19, Plot layout): while the PC is inside, the roof hides and each wall standing between the camera and the PC drops, with what hangs on it
  private stepCutaway (): void {
    const { house, colliderList } = this.plot
    const feet = this.pc.position
    const bInside = house.box.containsPoint(feet)
    house.roof.visible = !bInside
    // where the camera goes before any pull-in, so a dropped wall stays down: the orbit's end, moved aside to the shoulder
    const eye = this.controls.getPosition(this.eye, true).add(this.scratch.set(SHOULDER_X, -SHOULDER_Y, 0).applyQuaternion(this.camera.quaternion))
    const length = eye.distanceTo(feet)
    this.ray.set(eye, this.scratch.subVectors(feet, eye).normalize())
    for (const wall of house.wallList) {
      // the segment from the camera to the feet, which every part of the PC a wall hides also crosses, against the standing wall itself, not its whole plane
      const hit = bInside ? this.ray.intersectBox(wall.box, this.scratch) : null
      const bDown = IS_SET(hit) && eye.distanceTo(hit) <= length
      // walls stand on the ground: the box's top is the full height
      const height = bDown ? CUT_H : wall.box.max.y
      wall.mesh.scale.y = height / wall.box.max.y
      wall.mesh.position.y = height / 2
      wall.mesh.updateMatrixWorld()
      for (const each of wall.hungList) {
        each.visible = !bDown
      }
    }
    // hidden meshes pull nothing in; a dropped wall still does, at its new height
    this.controls.colliderMeshes = colliderList.filter(mesh => mesh.visible)
  }
}
