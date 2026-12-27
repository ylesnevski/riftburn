import { MathUtils } from 'three'

export const chambers = 6
const roundsPerStar = 2
export const magazineSize = chambers * roundsPerStar

export function refillProgress(progress, vr) {
  return vr ? progress : MathUtils.smoothstep(progress, 0.22, 0.78)
}

// The crown, rear pips and drum all use the same fractional star charge.
export function starCharge(ammo, refill, index, capacity = magazineSize) {
  const rounds = ammo + (capacity - ammo) * refill
  return MathUtils.clamp(rounds * chambers / capacity - index, 0, 1)
}

// Keep the chamber on the drum and its matching rear indicator in sync.
// Neither the moving jaws nor the rotor moves the tracked aiming origin.
export function createMarrow(gun) {
  const part = (name) => gun.getObjectByName(name)
  const upper = part('UpperJaw')
  const lower = part('LowerJaw')
  const tissue = part('Tendons')
  const rotor = part('Rotor')
  const heart = part('Heart')
  const spark = part('Spark')
  const cells = Array.from({ length: chambers }, (_, i) => {
    const cell = part('Cell' + i)
    const pip = part('Pip' + i)
    cell.material = pip.material = cell.material.clone()
    return cell.material
  })
  const step = (2 * Math.PI) / chambers
  let turn = 0

  return function animate(dt, t, ammo, reload, recoil, vr, mobile = false, aspect = 1.6) {
    const refill = refillProgress(reload, vr)
    const breath = Math.sin(t * 2.8)
    const kick = Math.sin(Math.PI * recoil) * recoil * 1.65
    tissue.scale.set(1 + breath * 0.024, 1 + breath * 0.016 + kick * 0.025, 1)
    upper.rotation.x = kick * 0.044
    lower.rotation.x = -kick * 0.105 - (1 - Math.cos(reload * Math.PI * 2)) * 0.025

    // Lift first, turn the drum's side toward the camera, then settle back.
    // Move the model alone so the aim ray and the tracked VR pose stay fixed.
    const pose = vr ? 0 : reload
    const lift = MathUtils.smootherstep(pose, 0, 0.29) * (1 - MathUtils.smootherstep(pose, 0.69, 1))
    const tilt = MathUtils.smootherstep(pose, 0.05, 0.34) * (1 - MathUtils.smootherstep(pose, 0.66, 0.95))
    // On a portrait screen the resting gun is already closer to center.
    const inset = mobile ? Math.min(0.225, aspect * 0.19) : 0.225
    gun.position.x = (0.13 - inset) * lift
    gun.position.y = (mobile ? 0.12 : 0.145) * lift
    gun.rotation.set(0.7 * lift, 1.03 * tilt, -0.28 * tilt, 'YXZ')
    rotor.position.x = -0.038 * MathUtils.smootherstep(tilt, 0.35, 1)

    // Advance only after both rounds. Spin back to the home index during
    // reload, including a full revolution when all six stars are empty.
    const spent = Math.floor((magazineSize - ammo) / roundsPerStar)
    const home = spent > chambers / 2 ? 2 * chambers : chambers
    const target = (spent + (home - spent) * refill) * step
    const delta = Math.atan2(Math.sin(target - turn), Math.cos(target - turn))
    turn = dt ? (turn + delta * (1 - Math.exp(-32 * dt))) % (Math.PI * 2) : 0
    rotor.rotation.x = turn
    for (let i = 0; i < chambers; i++) {
      const charge = starCharge(ammo, refill, i)
      cells[i].emissiveIntensity = 0.025 + charge * charge * 2.2
    }
    const power = ammo ? 1 : Math.max(reload, recoil)
    heart.material.emissiveIntensity = 0.08 + power * (1.7 + breath * 0.1)
    spark.scale.setScalar(0.28 + power * (0.7 + breath * 0.06 + kick * 0.35))
    // The spine and floating star share the same plasma material. Keep
    // near-eye brightness steady in VR while retaining the physical pulse.
    spark.material.emissiveIntensity = 0.12 + power * (1.5 + (vr ? 0 : kick * 2))
  }
}
