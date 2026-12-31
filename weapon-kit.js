import * as T from 'three'

export const boltSpeed = 24
export const shotInterval = 0.145
export const coronaInterval = 0.1
export const reloadAngle = Math.sin(T.MathUtils.degToRad(50))

export function reloadDuration(vr, launching) {
  return vr ? 0.45 : launching ? 1.4 : 0.9
}

const back = new T.Vector3(0, 0, -1)

export function grenadeStep(shot, dt) {
  // Sweep the chord of this frame's arc, including half the gravity step.
  shot.travel.copy(shot.velocity)
  shot.travel.y -= 4.9 * dt
  shot.velocity.y -= 9.8 * dt
  const speed = shot.travel.length()
  const dir = shot.travel.normalize()
  shot.remaining -= dt
  shot.quaternion.setFromUnitVectors(back, dir)
  return speed
}

const rotation = new T.Euler()
const tilt = new T.Quaternion()
export function frameWeapon(aim, q, local, launching, mobile, aspect, viewScale) {
  const offsetX = mobile ? Math.min(0.225, aspect * 0.19) : 0.225
  // Keep the gun in the lower right without pushing the muzzle too far
  // forward at narrow FOVs or bringing it up to the eye at wide ones.
  const depth = T.MathUtils.clamp(0.425 / viewScale, 0.36, 0.58)
  const framing = viewScale * depth / 0.425
  if (launching) {
    const x = Math.min(0.278, aspect * 0.2)
    aim.position.set(x * framing, -0.126 * framing, -depth * 1.2)
  } else aim.position.set(offsetX * framing, -0.175 * framing, -depth)
  aim.position.applyQuaternion(q).add(local)
  if (launching) rotation.set(0.115, Math.min(0.39, aspect * 0.28) * framing, -0.18, 'YXZ')
  else rotation.set(0.12, 0.12, 0, 'XYZ')
  aim.quaternion.copy(q).multiply(tilt.setFromEuler(rotation))
}

// Lamp halos
// Additive light spill without a fullscreen bloom pass.
const gradient = document.createElement('canvas')
gradient.width = gradient.height = 128
const brush = gradient.getContext('2d')
const fade = brush.createRadialGradient(64, 64, 0, 64, 64, 64)
fade.addColorStop(0, 'white')
fade.addColorStop(0.42, '#ffffff60')
fade.addColorStop(1, '#ffffff00')
brush.fillStyle = fade
brush.fillRect(0, 0, 128, 128)
export const soft = new T.CanvasTexture(gradient)

export function halo(parent, x, y, z, size, color) {
  const light = new T.Sprite(
    new T.SpriteMaterial({
      map: soft,
      color,
      opacity: 0.43,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  )
  light.position.set(x, y, z)
  light.scale.setScalar(size)
  parent.add(light)
  return light
}
export function weaponSounds(context) {
  function sound(freq, duration, volume = 0.07) {
    const audio = context()
    if (!audio) return
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime
    o.type = 'sawtooth'
    o.frequency.value = freq
    o.frequency.exponentialRampToValueAtTime(freq * 0.16, t + duration)
    g.gain.value = volume
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    o.connect(g).connect(audio.destination)
    o.start()
    o.stop(t + duration)
  }

  // Short metallic clicks and a rising slide distinguish an empty chamber
  // from the start and end of a reload, even without looking at the HUD.
  function mechanism(from, to, duration, delay = 0) {
    const audio = context()
    if (!audio) return
    const t = audio.currentTime + delay
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(from, t)
    oscillator.frequency.exponentialRampToValueAtTime(to, t + duration)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(0.12, t + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start(t)
    oscillator.stop(t + duration)
  }

  function emptyClick() {
    mechanism(2400, 380, 0.045)
    mechanism(780, 140, 0.06, 0.035)
  }
  return { sound, mechanism, emptyClick }
}
