import * as T from 'three'

// Keep the simulation at the seat. Move the rig only for the render pass,
// including the tracked controllers and world-space headset UI.
export function createDrivingView(rover, rig, camera, traceWall) {
  const pilot = rover.getObjectByName('Driver')
  const saddle = rover.getObjectByName('Saddle')
  pilot.removeFromParent()
  const offset = new T.Vector3(), origin = new T.Vector3(), arm = new T.Vector3()
  const saved = new T.Vector3(), probe = new T.Vector3(), right = new T.Vector3()
  let pitch = 0, distance = 0, headsetYaw = 0
  let screenChase = true, headsetChase = false, active = false

  function setActive(value) {
    if (active === value) return
    active = value
    distance = 0
    offset.setScalar(0)
    // Drop the backrest below the processor when Vesper is in the seat.
    saddle.scale.y = active ? 0.39 : 1
    if (active) rover.add(pilot)
    else pilot.removeFromParent()
  }

  function select(seated, vr, toggle) {
    if (seated && toggle) {
      if (vr) headsetChase = !headsetChase
      else screenChase = !screenChase
    }
    setActive(seated && (vr ? headsetChase : screenChase))
  }

  function update(seat, dt, vr, orientation) {
    if (!active) return
    // The rig cancels the local headset heading on boarding. Capture that
    // heading once on chase entry so the boom points behind the viewer,
    // while subsequent physical head turns remain free to look around.
    if (vr && distance === 0) {
      arm.set(0, 0, 1).applyQuaternion(orientation)
      if (Math.hypot(arm.x, arm.z) < 0.001) {
        right.set(1, 0, 0).applyQuaternion(orientation)
        headsetYaw = Math.atan2(-right.z, right.x)
      } else headsetYaw = Math.atan2(arm.x, arm.z)
    }
    const yaw = rig.rotation.y + (vr ? headsetYaw : camera.rotation.y)
    const angle = vr ? 0.19 : T.MathUtils.clamp(0.27 - camera.rotation.x, 0.08, 1.42)
    pitch = -angle
    arm.set(Math.sin(yaw) * Math.cos(angle), Math.sin(angle), Math.cos(yaw) * Math.cos(angle))
    right.set(Math.cos(yaw), 0, -Math.sin(yaw))
    origin.copy(rover.position)
    origin.y += 1.12
    const scale = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    let reach = vr ? 5.2 : Math.max(4.5, 4.35 / scale, 2.15 / (scale * camera.aspect))

    // Retract immediately against the basin or arena, then ease back out.
    // Probe both sides to keep a near-plane edge from entering the rocks.
    for (let i = -1; i <= 1; i++) {
      probe.copy(origin).addScaledVector(right, i * 0.16)
      const hit = traceWall(probe, arm, reach)
      if (hit) reach = Math.min(reach, Math.max(0.1, hit.distance - 0.22))
    }
    distance = distance && reach > distance ? T.MathUtils.damp(distance, reach, 6, dt) : reach
    offset.copy(origin).addScaledVector(arm, distance).sub(seat)
  }

  function render(renderer, scene, vr) {
    if (!active) return renderer.render(scene, camera)
    saved.copy(rig.position)
    const originalPitch = camera.rotation.x
    rig.position.add(offset)
    if (!vr) camera.rotation.x = pitch
    try {
      renderer.render(scene, camera)
    } finally {
      rig.position.copy(saved)
      if (!vr) camera.rotation.x = originalPitch
      rig.updateMatrixWorld(true)
    }
  }

  return { select, update, render, offset, get active() { return active } }
}
