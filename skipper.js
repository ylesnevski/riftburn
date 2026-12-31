import * as T from 'three'

export function createSkipper(scene, basin, hint, root, arenaExtent = 14.1) {
  root.name = 'Skipper'
  const wheels = ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight'].map(name => {
    const hub = root.getObjectByName(name)
    const { x, y: radius, z } = hub.position
    return { x, z, radius, hub, wheel: hub.getObjectByName(name + 'Tire') }
  })
  basin.wheelOffset.set(Math.abs(wheels[0].x), Math.abs(wheels[0].z))
  const bounds = new T.Box3().setFromObject(root, true)
  const halfWidth = bounds.max.x
  const halfLength = Math.max(bounds.max.z, -bounds.min.z)
  const yoke = root.getObjectByName('Yoke')
  const swivel = root.getObjectByName('CoronaYaw')
  const cannon = root.getObjectByName('CoronaBarrel')
  const muzzle = root.getObjectByName('CoronaMuzzle')
  const sight = new T.Vector3()

  function pointCorona(target, origin, direction) {
    // Work in chassis space so the traverse follows banked terrain.
    swivel.parent.worldToLocal(sight.copy(target))
    const { x, y, z } = sight
    swivel.rotation.y = T.MathUtils.clamp(Math.atan2(-x, -z), -1.1, 1.1)
    cannon.rotation.x = T.MathUtils.clamp(Math.atan2(y, Math.hypot(x, z)), -0.19, 0.95)
    muzzle.getWorldPosition(origin)
    muzzle.getWorldDirection(direction).negate()
  }

  scene.add(root)
  const position = root.position, seat = new T.Vector3()
  const candidate = new T.Vector3(), seatOrigin = new T.Vector3()
  let seated = false, speed = 0, yaw = 0

  // Keep the Quest instructions on the vehicle, with normal depth testing.
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 72
  const ctx = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const sign = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
  scene.add(sign)
  function prompt(near, vr, mobile, chase) {
    if (!hint) return
    sign.visible = vr && near
    if (hint.hidden !== (vr || !near)) hint.hidden = vr || !near
    if (!near) return
    const action = seated ? 'Exit' : 'Drive'
    const text = seated && vr ? 'A/X exit   ·   Grip + A/X view' :
      (vr ? 'A / X' : mobile ? 'Jump' : 'E') + '  ·  ' + action + ' Skipper' +
      (seated && !mobile ? '     /     C  ·  View' : '')
    if (hint.textContent !== text) {
      hint.textContent = text
      ctx.fillStyle = '#211821'
      ctx.fillRect(0, 0, 512, 72)
      ctx.fillStyle = '#ffe4a0'
      ctx.font = 'bold 42px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(text, 256, 51, 484)
      map.needsUpdate = true
    }
    if (sign.visible) {
      const width = chase ? 2 : seated ? 0.45 : 1.45
      sign.scale.set(width, width * 72 / 512, 1)
      if (chase) {
        sign.position.copy(position)
        sign.position.y += 2.25
      } else {
        sign.position.set(0, seated ? 1.16 : 1.96, seated ? -0.8 : 0)
          .applyQuaternion(root.quaternion).add(position)
      }
    }
  }

  // Fit a plane to the four contact points. The axles absorb the residual
  // height difference, while the camera stays level on the slopes.
  function settle(distance, steer) {
    let total = 0, across = 0, along = 0
    const c = Math.cos(yaw), s = Math.sin(yaw)
    basin.roverShadow.set(position.x, position.z, c, -s)
    for (const w of wheels) {
      const { x, z } = w
      w.ground = basin.elevation(position.x + c * x + s * z, position.z - s * x + c * z)
      total += w.ground
      across += w.ground / x
      along += w.ground / z
    }
    position.y = total / 4
    root.rotation.set(-Math.atan(along / 4), yaw, Math.atan(across / 4), 'YXZ')
    for (const { x, z, radius, ground, hub, wheel } of wheels) {
      const travel = ground - position.y - (across * x + along * z) / 4
      hub.position.set(x, radius + travel, z)
      hub.rotation.y = z < 0 ? -steer * 0.4 : 0
      wheel.rotation.x -= distance / radius
    }
    root.updateMatrixWorld(true)
  }

  function reset(visible, x = -19.2, z = -3.35, heading = -Math.PI + 0.67) {
    root.visible = visible
    seated = false
    swivel.rotation.y = cannon.rotation.x = 0
    yoke.rotation.x = 0
    speed = 0
    prompt(false)
    if (!visible) {
      basin.roverShadow.set(100, 100, 1, 0)
      return
    }
    position.set(x, 0, z)
    yaw = heading
    for (const { wheel } of wheels) wheel.rotation.x = 0
    settle(0, 0)
  }

  function nearby(head) {
    return root.visible && Math.hypot(head.x - position.x, head.z - position.z) <= 2.8
  }

  function blocks(p, r) {
    if (!root.visible || seated) return false
    const x = p.x - position.x, z = p.z - position.z
    const c = Math.cos(yaw), s = Math.sin(yaw)
    return Math.abs(x * c - z * s) < halfWidth + r && Math.abs(z * c + x * s) < halfLength + r
  }

  function toggle(head, rig, local, q) {
    speed = 0
    if (!seated) {
      seatOrigin.copy(local)
      candidate.set(0, 0, -1).applyQuaternion(q)
      rig.rotation.y = yaw + Math.atan2(candidate.x, -candidate.z)
      // Lower the steering column into reach, clear of the weapon.
      yoke.rotation.x = 0.46
      seated = true
      return
    }
    // Try both sides, then the ends, without putting the player inside rocks.
    for (const angle of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const a = yaw + angle
      const step = (Math.abs(Math.sin(angle)) > 0.5 ? halfLength : halfWidth) + 0.43
      candidate.set(position.x + step * Math.cos(a), 0, position.z - step * Math.sin(a))
      if (basin.blocks(candidate, 0.28)) continue
      head.copy(candidate)
      seated = false
      swivel.rotation.y = cannon.rotation.x = 0
      yoke.rotation.x = 0
      return
    }
  }

  function drive(dt, throttle, steer, rig, local, head) {
    const turn = -steer * dt * 1.65
    yaw += turn
    rig.rotation.y += turn
    speed = T.MathUtils.damp(speed, throttle * (throttle < 0 ? 4 : 8), throttle ? 3 : 6, dt)
    if (Math.abs(speed) < 0.01) speed = 0
    const d = speed * dt
    candidate.set(position.x - Math.sin(yaw) * d, 0, position.z - Math.cos(yaw) * d)
    // A circular footprint lets the rover pivot away even when wedged.
    if (!speed || Math.max(Math.abs(candidate.x), Math.abs(candidate.z)) < arenaExtent ||
        basin.blocks(candidate, 1.9)) speed = 0
    else position.copy(candidate)
    if (speed || turn || wheels[0].hub.rotation.y) settle(speed * dt, steer)
    seat.set(0, 1.55, 0.32).applyQuaternion(root.quaternion).add(position)
    head.copy(local).sub(seatOrigin).applyQuaternion(rig.quaternion).add(seat)
  }

  return { root, seat, reset, nearby, blocks, prompt, toggle, drive, pointCorona, get seated() { return seated } }
}
