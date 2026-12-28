import { Vector3 } from 'three'
import { StatefulGamepad, loadInputProfile } from '@iwsdk/xr-input'
const pads = new WeakMap()

const pulses = {
  hit: [0.85, 65],
  heal: [0.22, 180],
  shot: [0.55, 35],
  dryFire: [0.28, 12],
  reload: [0.32, 115],
  heartbeat: [0.16, 48],
  echo: [0.09, 32],
}
const suppressHeartbeatUntil = new WeakMap()

export async function vibrate(haptic, cue) {
  if (!haptic?.pulse) return
  const [power, ms] = pulses[cue]
  // A new pulse replaces the current one. Don't let a heartbeat cut short
  // a hit, pickup or weapon cue.
  const now = performance.now()
  if (cue === 'heartbeat' || cue === 'echo') {
    if (now < suppressHeartbeatUntil.get(haptic)) return
  } else suppressHeartbeatUntil.set(haptic, now + ms)
  try {
    await haptic.pulse(power, ms)
  } catch {
    // The controller can disconnect after the pose was sampled.
  }
}

// A reconnect can replace the input source. Rebuild the SDK wrapper only
// when that happens, with raw WebXR values as a fallback.
export function readController(source) {
  let pad = pads.get(source)
  if (!pad) {
    try {
      pad = new StatefulGamepad(loadInputProfile(source))
    } catch {
      pad = { inputSource: source }
    }
    pads.set(source, pad)
  }
  pad.update?.()
  const { axes, buttons } = source.gamepad
  const stick = pad.getAxesValues?.('xr-standard-thumbstick')
  return {
    source,
    haptic: source.gamepad.hapticActuators?.[0],
    x: stick?.x ?? axes.at(-2) ?? 0,
    y: stick?.y ?? axes.at(-1) ?? 0,
    grip: (pad.getButtonValue?.('xr-standard-squeeze') ?? buttons[1]?.value) > 0.45,
    swap: !!buttons[3]?.pressed,
    jump: !!buttons[4]?.pressed,
    settings: !!buttons[5]?.pressed,
    fire: (pad.getButtonValue?.('xr-standard-trigger') ?? buttons[0]?.value) > 0.35,
  }
}

export function vrControls(pads, prefs) {
  const gun = pads.find(p => p.source.handedness === prefs.hand)
  if (!gun) return
  const left = pads.find(p => p.source.handedness === 'left')
  const right = pads.find(p => p.source.handedness === 'right')
  const dual = prefs.hands === 2 && left && right
  return {
    ...gun,
    x: dual ? left.x : gun.x,
    y: dual ? left.y : gun.y,
    jump: dual ? left.jump || right.jump : gun.jump,
    squeeze: gun.grip,
    grip: !dual && gun.grip,
    turnAxis: dual ? right.x : gun.grip ? gun.x : 0,
    dual: !!dual,
  }
}

// Measure from the tracked eyes, using headset yaw only. Both poses are
// rig-local, so room-scale movement and snap turning need no correction.
export function createHolster() {
  const back = new Vector3()
  let previous, squeezed = false, consumed = false

  function reset() {
    previous = null
    consumed = false
  }

  function sample(controls, eye, orientation, hand) {
    const { source, squeeze } = controls
    const pressed = previous === source && squeeze && !squeezed
    previous = source
    squeezed = squeeze
    if (!squeeze) consumed = false

    back.set(0, 0, 1).applyQuaternion(orientation)
    back.y = 0
    const level = back.length()
    back.normalize()
    const dx = hand.x - eye.x, dy = hand.y - eye.y, dz = hand.z - eye.z
    const depth = dx * back.x + dz * back.z
    const side = (dx * back.z - dz * back.x) * (source.handedness === 'left' ? -1 : 1)
    const gunSide = level > 0.25 && side > 0.08 && side < 0.5
    const shoulder = gunSide && depth > -0.08 && depth < 0.4 && dy > -0.32 && dy < 0.18
    const hip = gunSide && depth > -0.22 && depth < 0.22 && dy > -0.95 && dy < -0.45
    if ((shoulder || hip) && pressed) {
      controls.drawLauncher = shoulder
      consumed = true
    }
    // A squeeze used to draw a weapon must not turn a one-handed player.
    if (consumed && !controls.dual) controls.turnAxis = 0
    // Allow normal hip fire until the player reaches for the grip.
    return shoulder || (hip && consumed)
  }

  return { sample, reset }
}

// Require the stick to return near center before another snap.
export function createTurn() {
  let armed = true
  return (axis, style, dt) => {
    if (Math.abs(axis) < 0.35) armed = true
    if (style === 'smooth') return -dead(axis) * 1.65 * dt
    if (!armed || Math.abs(axis) < 0.7) return 0
    armed = false
    return -Math.sign(axis) * Math.PI / 6
  }
}

// Ignore the inner 15% of each axis and rescale the remaining travel with its sign.
function dead(v) {
  return (Math.sign(v) * Math.max(0, Math.abs(v) - 0.15)) / 0.85
}

// Grip redirects horizontal input to yaw. Cap diagonal movement at 3.7 m/s.
export function motion({ x, y, grip }, speed = 3.7) {
  const strafe = grip ? 0 : dead(x),
    forward = -dead(y)
  const scale = speed / Math.max(1, Math.hypot(strafe, forward))
  return { side: strafe * scale, advance: forward * scale, turn: grip ? -dead(x) * 1.65 : 0 }
}
