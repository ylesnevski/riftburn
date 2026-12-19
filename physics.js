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
import cover from './assets/cover.json'

// Havok owns dynamic props. The game supplies the player pose each frame.
export function createPhysics(scene, model) {
  const world = new World({ entityCapacity: 64 })
  for (const component of [PhysicsBody, PhysicsShape, PhysicsManipulation])
    world.registerComponent(component)
  world.registerSystem(PhysicsSystem, {
    configData: { useWorker: true, updateFrequency: 60, interpolation: true },
  })
  const system = world.getSystem(PhysicsSystem)
  const { Static, Dynamic, Kinematic } = PhysicsState
  const { Box, ConvexHull, Capsules } = PhysicsShapeType

  // Attach a Three.js transform to an entity in the physics-only world.
  function body(object, state, shape, dimensions) {
    const entity = world.createEntity()
    entity.object3D = object
    entity.addComponent(PhysicsShape, {
      shape,
      dimensions,
      density: 4,
      friction: 0.57,
      restitution: 0.15,
    })
    entity.addComponent(PhysicsBody, { state, linearDamping: 0.28, angularDamping: 0.65 })
    return entity
  }

  // Simple boxes approximate the floor, walls, portal and cover.
  function box(x, y, z, w, h, d) {
    const obj = new Object3D()
    obj.position.set(x, y, z)
    body(obj, Static, Box, [w, h, d])
  }
  box(0, -0.25, 0, 24, 0.5, 24)
  for (const s of [-1, 1]) {
    box(11.65 * s, 5, 0, 1, 10, 24)
    box(0, 5, 11.65 * s, 24, 10, 1)
  }
  box(0, 3.5, -10.85, 7, 7, 0.9)
  for (const [x, z] of cover) box(x, 3.5, z, 2.6, 7, 2.6)

  // The capsule can nudge props. Havok never moves the tracked camera.
  const player = new Object3D()
  player.position.set(0, 0.82, 7)
  const proxy = body(player, Kinematic, Capsules, [0.28, 1.6, 0])

  // Index vases by their scene roots so a hit can find its physics entity.
  const props = new Map()
  for (const [x, z] of [
    [-1.6, 3],
    [2.5, 2],
    [-2.8, -3],
    [1.5, -6],
    [8, 3],
    [-8, -5],
  ]) {
    const vase = model.clone()
    vase.position.set(x, 0.56, z)
    scene.add(vase)
    const entity = body(vase, Dynamic, ConvexHull, [0, 0, 0])
    props.set(vase, { entity, home: vase.position.clone() })
  }
  const vases = [...props.keys()]

  // Reset the visible transform and clear momentum in the worker together.
  function place(entity, position) {
    const pose = { position, quaternion: [0, 0, 0, 1] }
    entity.object3D.position.copy(position)
    entity.object3D.quaternion.identity()
    system.setBodyTransform(entity, pose, { resetVelocity: true })
  }

  function reset() {
    place(proxy, new Vector3(0, 0.82, 7))
    for (const { entity, home } of props.values()) {
      if (entity.hasComponent(PhysicsManipulation)) entity.removeComponent(PhysicsManipulation)
      place(entity, home)
    }
  }

  // Return true for a vase hit so combat consumes the projectile.
  function strike(object, point, direction, strength = 1) {
    const prop = props.get(object)
    if (!prop) return false
    const { entity } = prop
    if (entity.hasComponent(PhysicsManipulation)) return true
    // PhysicsManipulation applies force at the center. Derive spin from the
    // hit offset so a glancing blow behaves differently to a central shot.
    const impulse = direction
      .clone()
      .normalize()
      .multiplyScalar(5.5 * strength)
    impulse.y = Math.max(0.9 * strength, impulse.y + 2.25 * strength)
    const spin = point
      .clone()
      .sub(object.position)
      .cross(impulse)
      .multiplyScalar(4)
      .clampLength(0, 10)
    entity.addComponent(PhysicsManipulation, {
      force: impulse.toArray(),
      angularVelocity: spin.toArray(),
    })
    return true
  }

  // Refresh world matrices before the next aiming or projectile query.
  function step(dt, t, head, height) {
    player.position.set(head.x, height + 0.82, head.z)
    world.update(dt, t)
    for (const vase of vases) vase.updateMatrixWorld(true)
  }
  return { vases, reset, strike, step }
}
