import { IS_SET } from 'cme-utils'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three'

// the Smartphone at the belt (spec #19, Smartphone behavior): its LED blinks while anything is unread, and each new Notification vibrates it,
// with a buzz, a shake in 3D and a real vibration where the device has one

// on, off, on: the buzz's pulses and the real vibration's, in ms
const PULSE_LIST_MS = [150, 100, 150]
// a low square wave, quiet: a buzz, not a ring
const BUZZ = { hz: 120, gain: 0.05, rampS: 0.005 }
// a fast wobble about the phone's long axis, fading out
const SHAKE = { s: 0.6, rad: 0.3, radPerS: 70 }
// a short flash every period
const LED = { periodS: 1.2, onS: 0.4 }

export interface Holster {
  // the holster, with the phone, to hang at the PC's hips
  group: Group
  // blinks the LED while anything is unread, and vibrates once the count of Notifications ever made grows, `dt` seconds of real time on
  step: (_: { notificationCount: number, bUnread: boolean, dt: number }) => void
}

/**
 * Builds the Smartphone in its see-through holster at the front of the right hip, clear of the hanging arm, in the Mage's units
 * (before its scale), sized to its big-headed build.
 * @returns The holster and its step
 * @example
 * ```typescript
 * const holster = BUILD_HOLSTER()
 * hips.add(holster.group)
 * holster.step({ notificationCount: game.state().notificationCount, bUnread: game.unreadCount() > 0, dt })
 * ```
 */
export function BUILD_HOLSTER (): Holster {
  const group = new Group()
  const phone = new Mesh(new BoxGeometry(0.17, 0.3, 0.035), new MeshStandardMaterial({ color: 0x15161a, roughness: 0.35 }))
  const sleeve = new Mesh(new BoxGeometry(0.21, 0.24, 0.07), new MeshStandardMaterial({ color: 0xd8e4ec, roughness: 0.2, transparent: true, opacity: 0.4, depthWrite: false }))
  // on the top edge, past both faces, so the camera behind the PC sees it; unlit, so it shows at night
  const led = new Mesh(new BoxGeometry(0.05, 0.015, 0.045), new MeshBasicMaterial({ color: 0x3dff8a }))
  led.position.set(0.04, 0.15, 0)
  phone.add(led)
  phone.position.y = 0.04
  group.add(phone, sleeve)
  group.position.set(-0.36, 0.2, 0.2)
  group.rotation.y = -Math.PI / 4
  // the last count seen, null before the first frame: the game a session starts with has nothing new
  let notificationCount: number | null = null
  let shakeLeftS = 0
  let clockS = 0
  // made at the first buzz
  let audio: AudioContext | null = null

  // browsers allow sound and vibration only once the player has pressed a key or tapped: before, the shake shows alone
  function buzz (): void {
    if ('vibrate' in navigator) {
      navigator.vibrate(PULSE_LIST_MS)
    }
    audio ??= new AudioContext()
    if (audio.state === 'suspended') {
      audio.resume().catch((error: unknown) => { console.warn('the buzz stays silent', error) })
    }
    const oscillator = new OscillatorNode(audio, { type: 'square', frequency: BUZZ.hz })
    const gain = new GainNode(audio, { gain: 0 })
    let at = audio.currentTime
    for (const [index, ms] of PULSE_LIST_MS.entries()) {
      // the even entries sound
      gain.gain.setTargetAtTime(index % 2 === 0 ? BUZZ.gain : 0, at, BUZZ.rampS)
      at += ms / 1000
    }
    gain.gain.setTargetAtTime(0, at, BUZZ.rampS)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start()
    oscillator.stop(at + 10 * BUZZ.rampS)
  }

  function step (_: { notificationCount: number, bUnread: boolean, dt: number }): void {
    if (IS_SET(notificationCount) && _.notificationCount > notificationCount) {
      shakeLeftS = SHAKE.s
      if (navigator.userActivation.hasBeenActive) {
        buzz()
      }
    }
    notificationCount = _.notificationCount
    clockS += _.dt
    shakeLeftS = Math.max(0, shakeLeftS - _.dt)
    phone.rotation.z = Math.sin(clockS * SHAKE.radPerS) * SHAKE.rad * shakeLeftS / SHAKE.s
    led.visible = _.bUnread && clockS % LED.periodS < LED.onS
  }

  return { group, step }
}
