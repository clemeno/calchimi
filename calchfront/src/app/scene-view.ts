import { Component, DestroyRef, ElementRef, inject } from '@angular/core'
import type { NavMesh, NavMeshQuery, Vector3 as NavPoint } from '@recast-navigation/core'
import CameraControls from 'camera-controls'
import { IS_SET } from 'cme-utils'
import type { AnimationAction } from 'three'
import { AnimationClip, AnimationMixer, Box3, Color, DirectionalLight, Group, HemisphereLight, MathUtils, Matrix4, Mesh, PerspectiveCamera, Quaternion, Raycaster, Scene, SkinnedMesh, Sphere, Spherical, Texture, Vector2, Vector3, Vector4, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Game } from './game.service'
import { BUILD_PLOT } from './plot'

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
const PC_SPEED = 3.5
const PC_TURN_RATE = 12
// past 1.5 device pixels per CSS pixel, 4K screens and phones pay for pixels nobody sees
const MAX_PIXEL_RATIO = 1.5
// the longest frame the PC moves by: a long frame after a stall must not teleport it
const MAX_FRAME_S = 0.1
const MOUSE_LEFT = 0
const ARRIVED_M = 1e-3
const ANIMATION_FADE_S = 0.2
// the Mage's held items: the PC works with bare hands
const HIDDEN_NODE_LIST = ['Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff']
// the Mage stands 2.2 m with its hat; the camera values were tuned on the prototype's 1.8 m PC
const MAGE_SCALE = 0.8
// cells of 0.1 m; a 0.3 m radius around the PC, 1.8 m of headroom, 0.2 m steps
const NAV_MESH_CONFIG = { cs: 0.1, ch: 0.1, walkableRadius: 3, walkableHeight: 18, walkableClimb: 2 }
// the y extent stays below the 0.45 m Bed tops, so a click never snaps onto the navmesh island on top of furniture
const NAV_QUERY_OPTION = { halfExtents: { x: 3, y: 0.25, z: 3 } }

function WRAP_ANGLE (v: number): number {
  return Math.atan2(Math.sin(v), Math.cos(v))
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

  private readonly renderer = new WebGLRenderer({ antialias: true })
  private readonly camera = new PerspectiveCamera(MAX_VERTICAL_FOV, 1, 0.05, 300)
  private readonly controls = new CameraControls(this.camera, this.renderer.domElement)
  private readonly scene = new Scene()
  private readonly plot = BUILD_PLOT()
  // the PC's position and facing: view state, never saved; the Mage model joins it once loaded
  private readonly pc = new Group()
  private yaw = Math.PI
  private yawGoal = Math.PI
  // the remaining waypoints of a click walk
  private path: NavPoint[] = []
  private nav: { navMesh: NavMesh, query: NavMeshQuery } | null = null
  private animation: { mixer: AnimationMixer, idle: AnimationAction, walk: AnimationAction } | null = null
  private bWalkPlaying = false
  // the press that may become a click or a tap: one pointer down, none before it
  private down: { x: number, y: number, t: number, button: number } | null = null
  private pointerCount = 0
  private readonly raycaster = new Raycaster()
  private readonly cameraRaycaster = new Raycaster()
  private readonly target = new Vector3()
  private readonly scratch = new Vector3()
  private readonly previous = new Vector3()

  constructor () {
    const game = inject(Game)
    const destroyRef = inject(DestroyRef)
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    const { renderer, camera, controls, scene, plot, pc } = this
    const canvas = renderer.domElement
    host.append(canvas)

    scene.background = new Color(0x9cc7e8)
    scene.add(new HemisphereLight(0xffffff, 0x556633, 1.6))
    const sun = new DirectionalLight(0xffffff, 1.8)
    sun.position.set(5, 10, 4)
    scene.add(sun, plot.group, pc)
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
      camera.updateProjectionMatrix()
    })
    resizeObserver.observe(host)

    // Pointer Events only: a mouse orbits with a right drag, so a left click always walks; a finger orbits by dragging, so only a tap walks
    const listening = new AbortController()
    canvas.addEventListener('pointerdown', event => {
      this.pointerCount += 1
      this.down = this.pointerCount === 1 ? { x: event.clientX, y: event.clientY, t: event.timeStamp, button: event.button } : null
    })
    window.addEventListener('pointerup', event => {
      this.pointerCount = Math.max(0, this.pointerCount - 1)
      const { down } = this
      if (IS_SET(down) && down.button === MOUSE_LEFT) {
        const bTap = event.timeStamp - down.t <= TAP_MAX_MS && Math.hypot(event.clientX - down.x, event.clientY - down.y) <= TAP_MAX_PX
        if (event.pointerType === 'mouse' || bTap) {
          this.walkToPointer(event)
        }
      }
      this.down = null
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

  // stops a click walk; the app's keyboard handler calls it on Esc
  cancelWalk (): void {
    this.path = []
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
    for (const name of HIDDEN_NODE_LIST) {
      const node = mage.getObjectByName(name)
      if (IS_SET(node)) {
        node.visible = false
      }
    }
    // never uploaded to the GPU after a destroy, so there is nothing to dispose
    if (!destroyRef.destroyed) {
      const mixer = new AnimationMixer(mage)
      this.animation = { mixer, idle: mixer.clipAction(idleClip), walk: mixer.clipAction(walkClip) }
      this.animation.idle.play()
      mage.scale.setScalar(MAGE_SCALE)
      this.pc.add(mage)
    }
  }

  // a left click or a tap walks to the ground under it, along a navmesh path
  private walkToPointer (event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    const [hit] = this.raycaster.intersectObject(this.plot.group)
    if (IS_SET(hit) && IS_SET(this.nav)) {
      const { query } = this.nav
      const end = query.findClosestPoint({ x: hit.point.x, y: 0, z: hit.point.z }, NAV_QUERY_OPTION)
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
      const stride = PC_SPEED * _.dt
      const { polyRef } = _.query.findClosestPoint(from, NAV_QUERY_OPTION)
      // moveAlongSurface slides along walls instead of stopping at them
      const result = _.query.moveAlongSurface(polyRef, from, { x: from.x + direction.x * stride, y: from.y, z: from.z + direction.z * stride })
      if (result.success) {
        from.set(result.resultPosition.x, 0, result.resultPosition.z)
      }
    }
  }

  private stepWalk (dt: number): void {
    const position = this.pc.position
    let budget = PC_SPEED * dt
    let waypoint = this.path[0]
    while (budget > 0 && IS_SET(waypoint)) {
      const toWaypoint = this.scratch.set(waypoint.x - position.x, 0, waypoint.z - position.z)
      const distance = toWaypoint.length()
      const stride = Math.min(budget, distance)
      if (distance > ARRIVED_M) {
        this.yawGoal = Math.atan2(toWaypoint.x, toWaypoint.z)
        position.addScaledVector(toWaypoint.normalize(), stride)
      }
      budget -= stride
      if (stride === distance) {
        this.path.shift()
      }
      waypoint = this.path[0]
    }
  }

  private step (dt: number): void {
    const { pc, controls } = this
    this.previous.copy(pc.position)
    if (IS_SET(this.nav)) {
      this.stepKeys({ dt, query: this.nav.query })
      this.stepWalk(dt)
    }
    this.yaw += WRAP_ANGLE(this.yawGoal - this.yaw) * Math.min(1, PC_TURN_RATE * dt)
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
      this.animation.mixer.update(dt)
    }
    // the camera follows without lag; its own smoothing only eases orbit and zoom
    controls.moveTo(pc.position.x, pc.position.y + TARGET_HEIGHT, pc.position.z, false)
    controls.update(dt)
    // camera-controls tests its colliders from the target, before the shoulder offset moves the camera aside: pull it in front of whatever still stands between
    const target = controls.getTarget(this.target)
    const toCamera = this.scratch.subVectors(this.camera.position, target)
    this.cameraRaycaster.far = toCamera.length()
    this.cameraRaycaster.set(target, toCamera.normalize())
    const [hit] = this.cameraRaycaster.intersectObjects(this.plot.colliderList, false)
    if (IS_SET(hit)) {
      this.camera.position.copy(target).addScaledVector(this.cameraRaycaster.ray.direction, Math.max(0, hit.distance - CAMERA_MARGIN_M))
    }
  }
}
