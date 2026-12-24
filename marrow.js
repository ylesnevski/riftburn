import { MathUtils } from 'three'

// Keep the chamber on the drum and its matching rear indicator in sync.
// Neither the moving jaws nor the rotor moves the tracked aiming origin.
export function createMarrow(gun, capacity) {
  const part = (name) => gun.getObjectByName(name)
  const upper = part('UpperJaw')
  const lower = part('LowerJaw')
  const tissue = part('Tendons')
  const rotor = part('Rotor')
  const heart = part('Heart')
  const spark = part('Spark')
  const cells = Array.from({ length: capacity }, (_, i) => {
    const cell = part('Cell' + i)
    const pip = part('Pip' + i)
    cell.material = pip.material = cell.material.clone()
    return cell.material
  })
  const step = (2 * Math.PI) / capacity
  let turn = 0

  return function animate(dt, t, ammo, reload, recoil, vr) {
    const breath = Math.sin(t * 2.8)
    const kick = Math.sin(Math.PI * recoil) * recoil * 1.65
    tissue.scale.set(1 + breath * 0.024, 1 + breath * 0.016 + kick * 0.025, 1)
    upper.rotation.x = kick * 0.044
    lower.rotation.x = -kick * 0.105 - (1 - Math.cos(reload * Math.PI * 2)) * 0.025

    // Index one sixth of a turn per shot. During a reload, complete the
    // revolution. Take the nearest equivalent angle on cancel or reset.
    const spent = capacity - ammo
    const target = (spent + (capacity - spent) * MathUtils.smootherstep(reload, 0, 1)) * step
    const delta = Math.atan2(Math.sin(target - turn), Math.cos(target - turn))
    turn = dt ? (turn + delta * (1 - Math.exp(-32 * dt))) % (Math.PI * 2) : 0
    rotor.rotation.x = turn
    for (let i = 0; i < capacity; i++) {
      const charge = MathUtils.clamp(ammo + spent * reload - i, 0, 1)
      cells[i].emissiveIntensity = 0.025 + charge * 2.2
    }
    const power = ammo ? 1 : Math.max(reload, recoil)
    heart.material.emissiveIntensity = 0.08 + power * (1.7 + breath * 0.1)
    spark.scale.setScalar(0.28 + power * (0.7 + breath * 0.06 + kick * 0.35))
    // The spine and floating star share the same plasma material. Keep
    // near-eye brightness steady in VR while retaining the physical pulse.
    spark.material.emissiveIntensity = 0.12 + power * (1.5 + (vr ? 0 : kick * 2))
  }
}
