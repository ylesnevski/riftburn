// Ordered starting lanes keep the first encounter ahead of the player.
const lanes = [
  [0, -9],
  [-4, -9],
  [4, -9],
  [-8, -7],
  [8, -7],
  [-9, 0],
  [9, 0],
  [-9, 7],
  [9, 7],
  [-4, 9],
  [4, 9],
  [0, 9],
  [-9, -3],
  [9, -3],
  [-9, 3],
  [9, 3],
]

// Measure clearance on the floor plane so jumping cannot change spawn safety.
const iceLanes = [[-3,-9],[6,-9],[0,-7], ...lanes.slice(3)]
export function spawnSites(head, wave, index = 0) {
  return (index === 1 ? iceLanes : lanes)
    .filter(([x, z]) => Math.hypot(head.x - x, head.z - z) >= 9)
    .slice(0, 2 * wave + 1)
}

// Only consume the kit when it can restore health. Return the updated HP.
export function collect(kit, head, hp) {
  if (kit.used || hp >= 100 || Math.hypot(head.x - kit.x, head.z - kit.z) > 1.15) return hp
  kit.used = true
  return Math.min(100, hp + 40)
}

// Keep self-damage local while letting a vase catch a group across a lane.
export const enemyBlastRadius = 10

// Full strength through the first meter, then round up to whole HP.
export function blastDamage(distance, maximum, radius = 3) {
  const strength = Math.min(1, Math.max(0, (radius - distance) / (radius - 1)))
  return Math.ceil(maximum * strength)
}
