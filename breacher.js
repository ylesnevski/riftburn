import * as T from 'three'
import { chambers, refillProgress, starCharge } from './marrow.js'

export const grenadeCapacity = chambers
export const grenadeInterval = 0.72

export function createBreacher(model, scene, basin, halo) {
  const pickup = new T.Group()
  const dropped = model.clone()
  const hands = ['Support', 'TriggerHand']
  for (const name of hands) dropped.getObjectByName(name).removeFromParent()
  dropped.rotation.z = Math.PI / 2
  dropped.scale.setScalar(1.45)
  dropped.position.set(-0.09, 0.17, 0.19)
  pickup.add(dropped)
  const glow = halo(pickup, 0, 0.25, 0, 2.4, 0x00eaff)
  const marker = new T.Mesh(
    new T.OctahedronGeometry(0.13),
    new T.MeshBasicMaterial({ color: 0x52ffff, wireframe: true })
  )
  marker.scale.y = 1.65
  pickup.add(marker)
  scene.add(pickup)

  function place(index) {
    // Frostspire's north approach meets a boulder sooner than the west arch.
    const [x, z] = index ? [-6, -15.5] : [-19, -6]
    pickup.position.set(x, basin.elevation(x, z), z)
    pickup.rotation.y = index ? 1.3 : 0.25
    pickup.visible = true
  }

  function nearby(head, t) {
    if (!pickup.visible) return false
    glow.material.opacity = 0.55 + 0.15 * Math.sin(t * 3)
    marker.position.y = 1 + 0.08 * Math.sin(t * 3)
    marker.rotation.y = t
    return Math.hypot(head.x - pickup.position.x, head.z - pickup.position.z) < 1.35
  }

  const drum = model.getObjectByName('Drum')
  const barrel = model.getObjectByName('Barrel')
  const rest = barrel.position.z
  const gloves = hands.map(name => model.getObjectByName(name))
  const pips = Array.from({ length: chambers }, (_, i) => {
    return ['Charge', 'Pod'].map(prefix => {
      const mesh = model.getObjectByName(prefix + i)
      mesh.material = mesh.material.clone()
      return mesh.material
    })
  })

  function animate(ammo, progress, cool, vr, reduced) {
    const refill = refillProgress(progress, vr)
    const kick = T.MathUtils.smoothstep(cool, grenadeInterval - 0.2, grenadeInterval)
    const roll = vr || reduced ? 0 : T.MathUtils.smoothstep(Math.sin(progress * Math.PI), 0, 0.85)
    for (const glove of gloves) glove.visible = !vr
    model.position.set(-0.08 * roll, 0.1 * roll, -0.02 * roll)
    model.rotation.set(0.17 * roll, 0.83 * roll, 0, 'YXZ')
    barrel.position.z = rest + 0.036 * kick
    drum.rotation.z = (chambers - ammo) * (1 - refill) * Math.PI * 2 / chambers - kick * Math.PI / 3
    for (let i = 0; i < chambers; i++) {
      const intensity = 0.02 + 2 * starCharge(ammo, refill, i, grenadeCapacity)
      for (const material of pips[i]) material.emissiveIntensity = intensity
    }
  }
  return { pickup, place, nearby, animate }
}

export function createGrenade(halo) {
  const shell = new T.Mesh(
    new T.IcosahedronGeometry(0.12, 1),
    new T.MeshStandardMaterial({ color: 0x322128, metalness: 0.55 })
  )
  const band = new T.Mesh(
    new T.TorusGeometry(0.119, 0.017, 6, 16),
    new T.MeshBasicMaterial({ color: 0x36ffff })
  )
  shell.add(band)
  halo(shell, 0, 0, 0, 0.72, 0x00eaff)
  return shell
}
