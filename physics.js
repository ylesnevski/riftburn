import { Object3D, Vector3 } from 'three'
import { World } from 'elics'
// IWSDK 1.2's physics entry avoids booting a second renderer and XR input system.
import {
  PhysicsSystem,
  PhysicsBody,
  PhysicsShape,
  PhysicsManipulation,
  PhysicsState,
  PhysicsShapeType,
} from './node_modules/@iwsdk/core/dist/physics/index.js'
import { arenas } from './arenas.js'
import { createShards } from './vase-shards.js'

// Havok owns dynamic props. The game supplies the player pose each frame.
export function createPhysics(scene, model, gun, onShatter) {
  const world = new World({ entityCapacity: 64 })
  for (const component of [PhysicsBody, PhysicsShape, PhysicsManipulation])
    world.registerComponent(component)
  world.registerSystem(PhysicsSystem, {
    configData: { useWorker: true, updateFrequency: 60, interpolation: true },
  })
  const system = world.getSystem(PhysicsSystem)
  const { Static, Dynamic, Kinematic } = PhysicsState
  const { Box, ConvexHull, Capsules } = PhysicsShapeType

  // Shards keep their shape between bursts but only simulate while active.
  function collider(object, shape, dimensions) {
    const entity = world.createEntity()
    entity.object3D = object
    entity.addComponent(PhysicsShape, {
      shape,
      dimensions,
      density: 4,
      friction: 0.57,
      restitution: 0.15,
    })
    return entity
  }

  function activate(entity, state) {
    entity.addComponent(PhysicsBody, { state, linearDamping: 0.28, angularDamping: 0.65 })
    return entity
  }

  function body(object, state, shape, dimensions) {
    return activate(collider(object, shape, dimensions), state)
  }

  function retire(entity) {
    if (entity.hasComponent(PhysicsManipulation)) entity.removeComponent(PhysicsManipulation)
    entity.removeComponent(PhysicsBody)
  }

  // 10 arena boxes, player, two pistol parts, six vases and up to 45 shards.
  const shards = createShards(
    scene,
    (object) => collider(object, Box, [0.29, 0.28, 0.095]),
    (entity, velocity, spin) => {
      activate(entity, Dynamic)
      entity.addComponent(PhysicsManipulation, {
        linearVelocity: velocity.toArray(),
        angularVelocity: spin.toArray(),
      })
    },
    retire
  )

  // Simple boxes approximate the floor, walls, portal and cover.
  function box(x, y, z, w, h, d) {
    const obj = new Object3D()
    obj.position.set(x, y, z)
    return body(obj, Static, Box, [w, h, d])
  }
  box(0, -0.25, 0, 24, 0.5, 24)
  for (const s of [-1, 1]) {
    box(11.65 * s, 5, 0, 1, 10, 24)
    box(0, 5, 11.65 * s, 24, 10, 1)
  }
  box(0, 3.5, -10.85, 7, 7, 0.9)
  const piers = arenas[0].cover.map(([x,z]) => box(x, 3.5, z, 2.6, 7, 2.6))

  // The capsule can nudge props. Havok never moves the tracked camera.
  const player = new Object3D()
  player.position.set(0, 0.82, 7)
  const proxy = body(player, Kinematic, Capsules, [0.28, 1.6, 0])

  // The barrel points along local -Z. Children of the pistol follow the
  // controller, rig turns and recoil without a second copy of the aim math.
  function pistolPart(dimensions, y, z, tilt = 0) {
    const part = new Object3D()
    part.position.set(0, y, z)
    part.rotation.x = tilt
    gun.add(part)
    return collider(part, Box, dimensions)
  }
  const pistol = [
    pistolPart([0.095, 0.095, 0.455], 0, -0.135),
    pistolPart([0.058, 0.18, 0.085], -0.105, 0.04, -0.25),
  ]

  // Recreate at the next valid pose instead of sweeping from a stale position
  // across the arena when tracking returns or a run restarts.
  function disablePistol() {
    for (const part of pistol) {
      if (part.hasComponent(PhysicsBody)) retire(part)
    }
  }

  // Index vases by their scene roots so a hit can find its physics entity.
  const props = new Map()
  for (const [x, z] of arenas[0].vases) {
    const vase = model.clone()
    // Both faces share the same four seals. Only their glow varies per vase.
    const seals = []
    vase.traverse((part) => {
      const match = /^Seal([0-3])$/.exec(part.material?.name)
      if (match) {
        const index = Number(match[1])
        seals[index] ??= part.material.clone()
        part.material = seals[index]
      }
    })
    vase.position.set(x, 0.56, z)
    scene.add(vase)
    const entity = body(vase, Dynamic, ConvexHull, [0, 0, 0])
    props.set(vase, { entity, hits: 0, seals })
  }
  const vases = [...props.keys()]

  // Reset the visible transform and clear momentum in the worker together.
  function place(entity, position) {
    const pose = { position, quaternion: [0, 0, 0, 1] }
    entity.object3D.position.copy(position)
    entity.object3D.quaternion.identity()
    system.setBodyTransform(entity, pose, { resetVelocity: true })
  }

  function reset(arena = arenas[0]) {
    arena.cover.forEach(([x,z],i) => {
      const pier = piers[i]
      if (pier.object3D.position.x !== x || pier.object3D.position.z !== z) {
        retire(pier)
        pier.object3D.position.set(x,3.5,z)
        activate(pier, Static)
      }
    })
    disablePistol()
    shards.reset()
    place(proxy, new Vector3(0, 0.82, 7))
    vases.length = 0
    for (const [vase, prop] of props) {
      const { entity } = prop
      const [x,z] = arena.vases[vases.length]
      const home = new Vector3(x,.56,z)
      prop.hits = 0
      for (const seal of prop.seals) seal.emissiveIntensity = 2.1
      vases.push(vase)
      if (!entity.hasComponent(PhysicsBody)) {
        scene.add(vase)
        activate(entity, Dynamic)
      }
      if (entity.hasComponent(PhysicsManipulation)) entity.removeComponent(PhysicsManipulation)
      place(entity, home)
    }
  }

  // Return true for a vase hit so combat consumes the projectile.
  function strike(object, point, direction, strength = 1) {
    const prop = props.get(object)
    if (!prop) return false
    const { entity } = prop
    if (prop.hits >= 4) return false
    prop.seals[prop.hits].emissiveIntensity = 0.015
    if (++prop.hits === 4) {
      const velocity = new Vector3().fromArray(
        entity.getVectorView(PhysicsBody, '_linearVelocity')
      )
      retire(entity)
      scene.remove(object)
      vases.splice(vases.indexOf(object), 1)
      shards.shatter(object, point, direction, velocity)
      onShatter(object.position)
      return true
    }
    push(entity, point.clone().sub(object.position), direction, strength)
    return true
  }

  function push(entity, offset, direction, strength) {
    if (entity.hasComponent(PhysicsManipulation)) return
    // PhysicsManipulation applies force at the center. Derive spin from the
    // hit offset so a glancing blow behaves differently to a central shot.
    const impulse = direction
      .clone()
      .normalize()
      .multiplyScalar(5.5 * strength)
    impulse.y = Math.max(0.9 * strength, impulse.y + 2.25 * strength)
    const spin = offset.cross(impulse)
      .multiplyScalar(4)
      .clampLength(0, 10)
    entity.addComponent(PhysicsManipulation, {
      force: impulse.toArray(),
      angularVelocity: spin.toArray(),
    })
  }

  // Apply pressure above the center so a ground blast tips the vase outward.
  // Direct hits already have a pending impulse and keep their own spin.
  function pushVases(origin, radius) {
    for (const vase of vases) {
      const outward = vase.position.clone().sub(origin)
      const distance = outward.length()
      if (distance >= radius) continue
      outward.y = 0
      if (outward.lengthSq() < 1e-6) outward.x = 1
      push(props.get(vase).entity, new Vector3(0, 0.17, 0), outward, 0.92 * (1 - distance / radius))
    }
  }

  // Refresh world matrices before the next aiming or projectile query.
  function step(dt, t, head, height, handheld = true) {
    player.position.set(head.x, height + 0.82, head.z)
    if (!handheld) disablePistol()
    else for (const part of pistol) {
      if (!part.hasComponent(PhysicsBody)) activate(part, Kinematic)
    }
    world.update(dt, t)
    shards.update(dt)
    for (const vase of vases) vase.updateMatrixWorld(true)
  }
  return { vases, reset, strike, pushVases, step, disablePistol, clearShards: shards.reset }
}
