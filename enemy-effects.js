import * as T from 'three'
import { createBursts } from './projectiles.js'

// Keep every splash and ember in one draw call. Reuse the oldest slots
// during sustained fire so the particle budget stays fixed in VR.
export function createEnemyEffects(scene, halo) {
  const bursts = createBursts(scene, halo)
  const capacity = 320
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
  drops.name = 'Enemy particles'
  drops.frustumCulled = false
  drops.visible = false
  scene.add(drops)

  const particles = Array.from({ length: capacity }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    life: 0,
  }))
  const colors = [0x930019, 0xee0732, 0xff293a, 0xff5644, 0xffaf52].map((c) => new T.Color(c))
  const gold = [0xffc400, 0xffed26, 0xfffa91].map((c) => new T.Color(c))
  const stamp = new T.Object3D()
  const up = new T.Vector3(0, 1, 0)
  const axis = new T.Vector3()
  const dying = []
  let cursor = 0

  // A thin ground ripple shows enemy reach without shading the entire disk.
  const rim = new T.RingGeometry(0.955, 1, 64)
  const waves = Array.from({ length: 3 }, () => {
    const ring = new T.Mesh(rim, new T.MeshBasicMaterial({
      color: 0xffb21e,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }))
    ring.name = 'Vase shockwave'
    ring.rotation.x = -Math.PI / 2
    scene.add(ring)
    const glow = halo(scene, 0, 0, 0, 1, 0xffad27)
    ring.visible = glow.visible = false
    return { ring, glow, age: 0, radius: 0 }
  })
  let nextWave = 0

  function vaseBurst(origin, radius, ground = 0) {
    bursts.play('Eclipse', origin)
    const wave = waves[nextWave++ % waves.length]
    wave.age = 0
    wave.radius = radius
    wave.ring.position.set(origin.x, ground + 0.045, origin.z)
    wave.ring.visible = true
    wave.glow.position.copy(origin)
    wave.glow.position.y += 0.35
    for (let i = 0; i < 56; i++) {
      const spark = particles[cursor++ % capacity]
      const angle = i * 2.4
      const spread = 1.5 + Math.random() * 5.5
      spark.p.copy(origin)
      spark.v.set(Math.cos(angle) * spread, 2.5 + Math.random() * 6, Math.sin(angle) * spread)
      spark.ember = false
      spark.life = spark.duration = 0.5 + Math.random() * 0.35
      spark.size = 0.009 + Math.random() * 0.016
      spark.color = gold[i % gold.length]
    }
  }

  const crystal = [0x00c5e8, 0x7affff, 0xe9ffff, 0xffd69a].map(c => new T.Color(c))
  const ivory = new T.Color(0xffddb5)
  function impact(point, normal, hostile = false) {
    bursts.play(hostile ? 'Scorch' : 'Impact', point, normal)
    for (let i = 0; i < 21; i++) {
      const spark = particles[cursor++ % capacity]
      spark.p.copy(point).addScaledVector(normal, .04)
      spark.v.randomDirection()
      if (spark.v.dot(normal) < 0) spark.v.negate()
      spark.v.addScaledVector(normal, .32).multiplyScalar(1.3 + Math.random() * 4)
      spark.ember = i % 3 === 0
      spark.size = spark.ember ? .009 : .019
      spark.life = spark.duration = spark.ember ? .55 + Math.random() * .32 : .19 + Math.random() * .16
      spark.color = hostile ? colors[2+i%3] : crystal[i%4]
    }
  }

  function cinders(shot, dt) {
    shot.untilSpark = (shot.untilSpark ?? 0) - dt
    if (shot.untilSpark > 0) return
    shot.untilSpark += .045
    const spark = particles[cursor++ % capacity]
    spark.p.copy(shot.position)
    spark.v.randomDirection().multiplyScalar(.45).addScaledVector(shot.userData.velocity, -.3)
    spark.ember = true
    spark.size = .021
    spark.life = spark.duration = .39
    spark.color = colors[4]
  }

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
      drop.size = (embers ? 0.01 : 0.018) + Math.random() * 0.024
      drop.color = embers && i % 4 === 0 ? ivory : colors[(embers ? 2 : 0) + (i % 3)]
    }
  }

  // One draw for the white cores and their blue halos, including overlapping
  // interceptions. Keep the starting point fixed as the dying shell recoils.
  const segments = 20
  const arcs = Array.from({ length: 8 }, () => ({
    start: new T.Vector3(),
    jitter: Array.from({ length: segments + 1 }, () => new T.Vector3()),
    owner: null,
  }))
  const lightning = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 6, 1, true),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    arcs.length * segments * 2
  )
  lightning.name = 'Arc lightning'
  lightning.instanceMatrix.setUsage(T.DynamicDrawUsage)
  lightning.frustumCulled = false
  lightning.visible = false
  scene.add(lightning)
  const previous = new T.Vector3(), next = new T.Vector3(), bend = new T.Vector3()
  const arcColor = new T.Color()
  let nextArc = 0

  function fireballBurst(point, owner) {
    bursts.play('Rupture', point)
    burst(point, null, 36)
    if (!owner) return
    const arc = arcs[nextArc++ % arcs.length]
    arc.start.copy(point)
    arc.owner = owner
    arc.steps = Math.min(segments, Math.max(5, Math.ceil(point.distanceTo(owner.position) * 2)))
    arc.age = 0
    arc.phase = -1
  }

  function updateLightning(dt, head) {
    let count = 0
    for (const arc of arcs) {
      if (!arc.owner) continue
      const age = (arc.age += dt)
      if (age >= 0.36) {
        arc.owner = null
        continue
      }
      const end = arc.owner.position
      const length = arc.start.distanceTo(end)
      const n = arc.steps
      // Bow out so even a shot straight toward the camera reveals its source.
      bend.subVectors(end, arc.start).cross(up).normalize()
      const phase = Math.floor(age * 18)
      if (phase !== arc.phase) {
        arc.phase = phase
        for (let i = 1; i < n; i++) arc.jitter[i].randomDirection()
      }
      const fade = 1 - T.MathUtils.smoothstep(age, 0.16, 0.36)
      previous.copy(arc.start)
      for (let i = 1; i <= n; i++) {
        const t = i / n
        next.lerpVectors(arc.start, end, t)
        if (i < n) {
          next.addScaledVector(bend, Math.sin(Math.PI * t) * Math.min(0.75, length * 0.12))
          next.addScaledVector(arc.jitter[i], Math.min(0.29, length * 0.055))
        }
        stamp.position.lerpVectors(previous, next, 0.5)
        const distance = head.distanceTo(stamp.position)
        const strength = fade * T.MathUtils.smoothstep(distance, 0.6, 1.3)
        const span = axis.subVectors(next, previous).length()
        stamp.quaternion.setFromUnitVectors(up, axis.normalize())
        const width = Math.max(0.012, distance * 0.0026)
        for (let layer = 0; layer < 2; layer++) {
          const radius = width * (layer ? 3 : 1)
          stamp.scale.set(radius, span + radius, radius)
          stamp.updateMatrix()
          lightning.setMatrixAt(count, stamp.matrix)
          lightning.setColorAt(count++, arcColor.setHex(layer ? 0x126bff : 0xcaffff).multiplyScalar(strength))
        }
        previous.copy(next)
      }
    }
    lightning.visible = count > 0
    lightning.count = count
    if (count) {
      lightning.instanceMatrix.needsUpdate = true
      lightning.instanceColor.needsUpdate = true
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

  function update(dt, head, bolts = [], shots = [], vr = false) {
    for (const wave of waves) {
      const { ring, glow, radius } = wave
      if (!ring.visible) continue
      const age = (wave.age += dt)
      const u = Math.min(1, age / 0.85)
      ring.scale.setScalar(radius * (1 - (1 - u) ** 2))
      ring.material.opacity = 1 - T.MathUtils.smoothstep(u, 0.48, 1)
      ring.visible = u < 1
      // Fade the core near the headset, including when leaning over a vase.
      const near = T.MathUtils.smoothstep(head.distanceTo(glow.position), 1.3, 3)
      glow.visible = age < 0.48 && near > 0
      if (glow.visible) {
        glow.scale.setScalar(2 + age * 8)
        glow.material.opacity = .42 * near * (1 - age / 0.48)
      }
    }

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
      const fade = T.MathUtils.smoothstep(age, 0.24, 0.82)
      e.position.copy(d.origin).addScaledVector(d.kick, 1 - (1 - u) ** 4)
      e.position.y = Math.max(0.35, d.origin.y + 1.6 * age - 2.9 * age * age)
      e.quaternion.copy(d.orientation)
      e.rotateZ(d.sign * (u * 3.8 + Math.sin(age * 29) * 0.2 * (1 - u)))
      e.rotateX(-u * 1.7)
      e.scale.setScalar(d.size * (1 + 0.08 * Math.sin(u * Math.PI * 2) - 0.92 * T.MathUtils.smoothstep(age, 0.19, 0.49)))
      e.shadowDisk.position.set(e.position.x, 0.023, e.position.z)
      e.shadowDisk.scale.setScalar(1 - fade)
      for (const { mat, opacity } of d.materials) mat.opacity = opacity * (1 - fade)
      if (!d.released && age >= 0.45) {
        bursts.play('Rupture', e.position)
        burst(e.position, null, 30)
        d.released = true
      }
    }

    updateLightning(dt, head)
    bursts.update(dt, head, bolts, shots, vr)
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
      stamp.scale.set(r, r * (1 + drop.v.length() * 0.88), r)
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
    nextWave = 0
    for (const arc of arcs) arc.owner = null
    lightning.visible = false
    bursts.reset()
    for (const { ring, glow } of waves) ring.visible = glow.visible = false
    while (dying.length) removeShell(dying.length - 1)
    for (const drop of particles) drop.life = 0
    drops.visible = false
  }

  return { impact, cinders, hit, flinch, vaseBurst, fireballBurst, update, reset }
}
