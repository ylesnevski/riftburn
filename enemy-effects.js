import * as T from 'three'

// Keep every splash and ember in one draw call. Reuse the oldest slots
// during sustained fire so the particle budget stays fixed in VR.
export function createEnemyEffects(scene) {
  const capacity = 192
  // Bake a bright leading edge into the shared droplet mesh.
  const geometry = new T.IcosahedronGeometry(1, 0)
  const positions = geometry.attributes.position
  const shades = new Float32Array(positions.count * 3)
  for (let i = 0; i < positions.count; i++) {
    const brightness = 0.8 + positions.getY(i) * 0.62
    shades.fill(brightness, i * 3, i * 3 + 3)
  }
  geometry.setAttribute('color', new T.BufferAttribute(shades, 3))
  const drops = new T.InstancedMesh(
    geometry,
    new T.MeshBasicMaterial({ vertexColors: true }),
    capacity
  )
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage)
  drops.frustumCulled = false
  drops.visible = false
  scene.add(drops)

  const particles = Array.from({ length: capacity }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    life: 0,
  }))
  const colors = [0x930019, 0xee0732, 0xff293a, 0xff5644, 0xffaf52].map((c) => new T.Color(c))
  const stamp = new T.Object3D()
  const up = new T.Vector3(0, 1, 0)
  const axis = new T.Vector3()
  const dying = []
  let cursor = 0

  function burst(origin, incoming, count) {
    const embers = !incoming
    for (let i = 0; i < count; i++) {
      const drop = particles[cursor++ % capacity]
      const angle = i * 2.4 + Math.random() * 0.4
      const speed = 1.4 + Math.random() * 3.2
      drop.p.copy(origin)
      drop.ember = embers
      if (embers) {
        // A broken halo of hot fragments rises as the shell collapses.
        drop.v.set(Math.cos(angle), 0, Math.sin(angle))
        drop.p.addScaledVector(drop.v, 0.24)
        drop.v.multiplyScalar(speed * 0.55)
        drop.v.y = 0.6 + Math.random() * 2.8
      } else {
        // Spray back from the actual impact point, biased away from the surface.
        drop.v.randomDirection().multiplyScalar(speed)
        drop.v.addScaledVector(incoming, -1.7)
        drop.v.y += 1.8
      }
      drop.life = drop.duration = 0.33 + Math.random() * 0.32
      drop.size = (embers ? 0.028 : 0.045) + Math.random() * 0.045
      drop.color = colors[(embers ? 2 : 0) + (i % 3)]
    }
  }

  function hit(enemy, point, incoming) {
    const d = enemy.userData
    const side = point.x - enemy.position.x
    const sign = Math.sign(side * incoming.z - (point.z - enemy.position.z) * incoming.x) || 1
    d.flinch = 0.32
    d.roll = sign * (d.heavy ? 0.22 : 0.34)
    burst(point, incoming, d.hp ? 18 : 32)
    if (d.hp) return

    // The enemy is already out of combat. Only its visual shell remains.
    // Clones share materials, so isolate opacity changes from living enemies.
    const materials = []
    enemy.traverse((part) => {
      if (!part.material) return
      part.castShadow = false
      const mat = (part.material = part.material.clone())
      mat.transparent = true
      // Keep teeth and armor in front of the skull as it rolls.
      mat.depthWrite = part.isMesh === true
      materials.push({ mat, opacity: mat.opacity })
    })
    dying.push({
      enemy,
      materials,
      sign,
      age: 0,
      released: false,
      origin: enemy.position.clone(),
      orientation: enemy.quaternion.clone(),
      kick: incoming.clone().multiplyScalar(d.heavy ? 0.42 : 0.7),
      size: enemy.scale.x,
    })
  }

  // Called after lookAt restores the base orientation each frame.
  function flinch(enemy, dt) {
    const d = enemy.userData
    if (!d.flinch) return
    d.flinch = Math.max(0, d.flinch - dt)
    const u = 1 - d.flinch / 0.32
    const decay = (1 - u) ** 2
    enemy.rotateZ(d.roll * Math.sin(4 * Math.PI * u) * decay)
    enemy.rotateX(-0.25 * Math.sin(2 * Math.PI * u) * decay)
  }

  function removeShell(index) {
    const { enemy, materials } = dying[index]
    scene.remove(enemy, enemy.shadowDisk)
    for (const { mat } of materials) mat.dispose()
    dying.splice(index, 1)
  }

  function update(dt, head) {
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i]
      const e = d.enemy
      const age = (d.age += dt)
      if (age >= 1.1) {
        removeShell(i)
        continue
      }
      // Kick back, lose lift and corkscrew into a shower of embers.
      const u = age / 1.1
      const fade = T.MathUtils.smoothstep(age, 0.34, 1.1)
      e.position.copy(d.origin).addScaledVector(d.kick, 1 - (1 - u) ** 4)
      e.position.y = Math.max(0.35, d.origin.y + 1.6 * age - 2.9 * age * age)
      e.quaternion.copy(d.orientation)
      e.rotateZ(d.sign * (u * 3.8 + Math.sin(age * 29) * 0.2 * (1 - u)))
      e.rotateX(-u * 1.7)
      e.scale.setScalar(d.size * (1 + 0.08 * Math.sin(u * Math.PI * 2) - 0.72 * fade))
      e.shadowDisk.position.set(e.position.x, 0.023, e.position.z)
      e.shadowDisk.scale.setScalar(1 - fade)
      for (const { mat, opacity } of d.materials) mat.opacity = opacity * (1 - fade)
      if (!d.released && age >= 0.45) {
        burst(e.position, null, 30)
        d.released = true
      }
    }

    let count = 0
    for (const drop of particles) {
      if (drop.life <= 0 || (drop.life -= dt) <= 0) continue
      drop.v.y -= dt * (drop.ember ? 2 : 11)
      drop.p.addScaledVector(drop.v, dt)
      if (drop.p.y < 0) {
        drop.life = 0
        continue
      }
      // Suppress near-eye particles, especially when firing at point blank.
      const near = T.MathUtils.smoothstep(head.distanceTo(drop.p), 0.65, 1.3)
      if (!near) continue
      const r = drop.size * Math.sqrt(drop.life / drop.duration) * near
      stamp.position.copy(drop.p)
      stamp.quaternion.setFromUnitVectors(up, axis.copy(drop.v).normalize())
      stamp.scale.set(r, r * (1 + drop.v.length() * 0.38), r)
      stamp.updateMatrix()
      drops.setMatrixAt(count, stamp.matrix)
      drops.setColorAt(count++, drop.color)
    }
    drops.count = count
    drops.visible = count > 0
    if (count) {
      drops.instanceMatrix.needsUpdate = true
      drops.instanceColor.needsUpdate = true
    }
  }

  function reset() {
    while (dying.length) removeShell(dying.length - 1)
    for (const drop of particles) drop.life = 0
    drops.visible = false
  }

  return { hit, flinch, update, reset }
}
