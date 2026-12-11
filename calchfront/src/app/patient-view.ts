import { IS_SET } from 'cme-utils'
import type { AnimationAction, Scene } from 'three'
import type { Vector3 } from 'three'
import { AnimationClip, AnimationMixer, Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, SkinnedMesh } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { GameState, Patient, PatientModelId } from './game/game-state'
import type { Plot, Thing, WaitingSpot } from './plot'
import { ADVENTURER_SCALE, TURN_RATE, WALK_ALONG, WALK_SPEED, WRAP_ANGLE } from './walk'

// the waiting Patients in the scene (spec #19, Plot layout): each walks in from the gate along the path, through the Consultation room's door,
// to a waiting chair, or a standing spot once the 4 chairs are taken, and walks back out to the gate once no longer waiting; view state, never saved

const MODEL_URL_BY_ID: Record<PatientModelId, string> = {
  barbarian: 'models/Barbarian.glb',
  knight: 'models/Knight.glb',
  rogue: 'models/Rogue.glb',
  'rogue-hooded': 'models/Rogue_Hooded.glb',
}
// the rigid parts a Patient keeps: a hat, a helmet or a cape; their weapons, shields and mugs stay at home
const KEPT_PART = /_(Hat|Helmet|Cape)$/
// a light tint over the model's texture, of the Patient's hue
const TINT = { saturation: 0.5, lightness: 0.75 }
// m/s, a stroll, slower than the PC
const SPEED = 2.5
const ANIMATION_FADE_S = 0.3
// what a click, F or Enter finds on a Patient at their spot, seated or standing
const HITBOX = { w: 0.6, h: 1.5, d: 0.6 }

// one waiting Patient in the scene
interface Figure {
  root: Group
  mixer: AnimationMixer
  walk: AnimationAction
  // Sit_Chair_Idle on a chair, Idle standing
  rest: AnimationAction
  // the waypoints left, the spot last
  path: Vector3[]
  yaw: number
  yawGoal: number
  spot: WaitingSpot
  // the tint, the Figure's own
  material: MeshStandardMaterial
  // its hitbox: shown, so clickable and in reach, once the Patient is at their spot
  thing: Thing
  // no longer waiting, on their way out: they go once at the gate
  bLeaving: boolean
}

export interface PatientView {
  // the hitboxes, for click raycasts: the models themselves take no clicks
  hitGroup: Group
  // the waiting Patients, as things with a panel; a hidden one is still on their way
  thingList: Thing[]
  // follows the waiting Patients in the state, and moves each along by `dt` seconds of real time
  step: (_: { state: GameState, dt: number }) => void
}

// a model with only the parts a Patient keeps
function STRIP (v: GLTF): GLTF {
  v.scene.traverse(object => {
    if (object instanceof Mesh && !(object instanceof SkinnedMesh) && !KEPT_PART.test(object.name)) {
      object.visible = false
    }
  })
  return v
}

/**
 * Builds the waiting Patients' layer of the scene: each waiting Patient appears at the gate, in their model and tint, and walks to a waiting spot.
 * @param _ - The scene and the Plot
 * @param _.scene - The scene the Patients join
 * @param _.plot - The Plot, for the Patients' route and waiting spots
 * @returns The hitboxes and things for picking, and the step to call every frame
 * @example
 * ```typescript
 * const patients = BUILD_PATIENT_VIEW({ scene, plot })
 * patients.step({ state: game.state(), dt })
 * ```
 */
export function BUILD_PATIENT_VIEW (_: { scene: Scene, plot: Plot }): PatientView {
  const { scene, plot } = _
  const loader = new GLTFLoader()
  // each model loads once, for its first Patient
  const gltfByUrl = new Map<string, Promise<GLTF>>()
  const figureById = new Map<string, Figure>()
  // a Patient whose model failed to load stays in it, so it isn't tried every frame
  const loadingIdSet = new Set<string>()
  let waitingIdList: string[] = []
  const hitGroup = new Group()
  const hitGeometry = new BoxGeometry(HITBOX.w, HITBOX.h, HITBOX.d).translate(0, HITBOX.h / 2, 0)
  // never drawn, yet raycast
  const hitMaterial = new MeshBasicMaterial({ visible: false })
  const thingList: Thing[] = []
  scene.add(hitGroup)

  function load (v: string): Promise<GLTF> {
    const gltf = gltfByUrl.get(v) ?? loader.loadAsync(v).then(STRIP)
    gltfByUrl.set(v, gltf)
    return gltf
  }

  async function spawn (patient: Patient): Promise<void> {
    const url = MODEL_URL_BY_ID[patient.modelId]
    const { scene: template, animations } = await load(url)
    const walkClip = AnimationClip.findByName(animations, 'Walking_A')
    const idleClip = AnimationClip.findByName(animations, 'Idle')
    const sitClip = AnimationClip.findByName(animations, 'Sit_Chair_Idle')
    if (!IS_SET(walkClip) || !IS_SET(idleClip) || !IS_SET(sitClip)) {
      throw new Error(`${url} lacks its Walking_A, Idle or Sit_Chair_Idle clip`)
    }
    // the first free spot
    // shortcut: past the 11th waiting Patient, two share a spot and overlap; add spots if play ever gets there
    const usedSet = new Set([...figureById.values()].map(figure => figure.spot))
    const spot = plot.waitingSpotList.find(each => !usedSet.has(each)) ?? plot.waitingSpotList[figureById.size % plot.waitingSpotList.length]
    const [start, ...route] = plot.patientRoute
    // still waiting once the model is in
    if (waitingIdList.includes(patient.id) && IS_SET(spot) && IS_SET(start)) {
      const model = clone(template)
      const material = new MeshStandardMaterial()
      model.traverse(object => {
        if (object instanceof Mesh && object.material instanceof MeshStandardMaterial) {
          material.copy(object.material)
          object.material = material
        }
      })
      material.color.setHSL(patient.tintHue / 360, TINT.saturation, TINT.lightness)
      model.scale.setScalar(ADVENTURER_SCALE)
      const root = new Group()
      root.add(model)
      root.position.copy(start)
      scene.add(root)
      const mixer = new AnimationMixer(model)
      // Walking_A's stride, slowed to the stroll
      const walk = mixer.clipAction(walkClip).setEffectiveTimeScale(SPEED / WALK_SPEED).play()
      const target = { kind: 'patient', id: patient.id }
      const hitbox = new Mesh(hitGeometry, hitMaterial)
      hitbox.position.copy(spot.position)
      hitbox.userData = target
      hitbox.visible = false
      hitGroup.add(hitbox)
      const thing = { ...target, box: new Box3(), mesh: hitbox }
      thingList.push(thing)
      // facing north, up the path
      const yaw = Math.PI
      root.rotation.y = yaw
      figureById.set(patient.id, { root, mixer, walk, rest: mixer.clipAction(spot.bSeated ? sitClip : idleClip), path: [...route, spot.position], yaw, yawGoal: yaw, spot, material, thing, bLeaving: false })
    }
  }

  // the Patient is no longer waiting: their model goes; the template's geometry and texture stay for the next Patient
  function remove (v: string): void {
    const figure = figureById.get(v)
    if (IS_SET(figure)) {
      figure.mixer.stopAllAction()
      figure.root.traverse(object => {
        if (object instanceof SkinnedMesh) {
          object.skeleton.dispose()
        }
      })
      figure.material.dispose()
      scene.remove(figure.root)
      hitGroup.remove(figure.thing.mesh)
      thingList.splice(thingList.indexOf(figure.thing), 1)
      figureById.delete(v)
    }
  }

  // at their spot: they sit down or stand, facing the room, and can be picked
  function arrive (v: Figure): void {
    v.yawGoal = v.spot.yaw
    v.walk.fadeOut(ANIMATION_FADE_S)
    v.rest.reset().fadeIn(ANIMATION_FADE_S).play()
    v.thing.mesh.visible = true
    v.thing.box.setFromObject(v.thing.mesh)
  }

  // no longer waiting: they get up, out of reach, and walk back to the gate, the way they came
  function leave (v: Figure): void {
    v.bLeaving = true
    v.thing.mesh.visible = false
    v.path = [...plot.patientRoute].reverse()
    v.rest.fadeOut(ANIMATION_FADE_S)
    v.walk.reset().fadeIn(ANIMATION_FADE_S).play()
  }

  function step (_: { state: GameState, dt: number }): void {
    waitingIdList = _.state.consultationList.map(consultation => consultation.patientId)
    for (const [id, figure] of figureById) {
      if (!waitingIdList.includes(id) && !figure.bLeaving) {
        leave(figure)
      }
    }
    for (const id of waitingIdList) {
      const patient = _.state.patientList.find(each => each.id === id)
      if (IS_SET(patient) && !figureById.has(id) && !loadingIdSet.has(id)) {
        loadingIdSet.add(id)
        spawn(patient).then(() => { loadingIdSet.delete(id) }, (error: unknown) => { console.error('a Patient failed to appear', error) })
      }
    }
    for (const [id, figure] of figureById) {
      const bOnTheWay = figure.path.length > 0
      figure.yawGoal = WALK_ALONG({ position: figure.root.position, path: figure.path, distance: SPEED * _.dt }) ?? figure.yawGoal
      if (bOnTheWay && figure.path.length === 0) {
        if (figure.bLeaving) {
          remove(id)
        } else {
          arrive(figure)
        }
      }
      figure.yaw += WRAP_ANGLE(figure.yawGoal - figure.yaw) * Math.min(1, TURN_RATE * _.dt)
      figure.root.rotation.y = figure.yaw
      figure.mixer.update(_.dt)
    }
  }

  return { hitGroup, thingList, step }
}
