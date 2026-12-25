import * as T from 'three'
import { healthGreen } from './crown.js'

// Each readout uses one depth-tested quad. Upload only when its values change.
function readout(width, height, meters) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(
    new T.PlaneGeometry(meters, meters * height / width),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false })
  )
  mesh.visible = false
  return mesh
}

function paintDial(mesh, hp, wave) {
  const map = mesh.material.map
  const c = map.image.getContext('2d')
  c.clearRect(0, 0, 256, 256)
  const start = Math.PI * 0.68
  function arc(radius, width, color, fraction = 1) {
    c.beginPath()
    c.arc(128, 128, radius, start, start + 1.64 * Math.PI * fraction)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  arc(103, 23, '#0b1919')
  arc(103, 16, '#214638')
  arc(103, 14, healthGreen, hp / 100)
  arc(108, 3, '#baffca', hp / 100)
  arc(115, 3, '#dfac66')
  for (let i = 0; i < 3; i++) {
    const x = 128 + (i - 1) * 29
    const y = i === 1 ? 232 : 228
    c.beginPath()
    c.moveTo(x, y - 16)
    c.lineTo(x + 12, y)
    c.lineTo(x, y + 16)
    c.lineTo(x - 12, y)
    c.closePath()
    c.lineWidth = 5
    c.strokeStyle = '#281924'
    c.stroke()
    c.fillStyle = i < wave ? '#ffda72' : '#735244'
    c.fill()
  }
  map.needsUpdate = true
}

function paintStats(mesh, hp, wave, kills) {
  const map = mesh.material.map
  const c = map.image.getContext('2d')
  c.clearRect(0, 0, 640, 256)
  const frame = new Path2D('M8 45 L45 8 H553 L590 45 V109 L615 128 L590 147 V211 L553 248 H45 L8 211 Z')
  c.fillStyle = 'rgba(10,18,30,.94)'
  c.fill(frame)
  c.strokeStyle = '#78f6ff'
  c.lineWidth = 6
  c.stroke(frame)
  c.textAlign = 'center'
  for (const [x, label, value, color] of [
    [109, 'HP', hp, healthGreen], [299, 'WAVE', wave + '/3', '#ffdc88'], [489, 'KILLS', kills, '#99ffff']
  ]) {
    c.fillStyle = color
    c.font = 'bold 38px sans-serif'
    c.fillText(label, x, 72)
    c.font = 'bold 88px sans-serif'
    c.fillText(value, x, 171)
  }
  c.fillStyle = '#214638'
  c.fillRect(51, 199, 496, 15)
  c.fillStyle = healthGreen
  c.fillRect(51, 199, 496 * hp / 100, 15)
  map.needsUpdate = true
}

export function createPistolHud(gun, rig) {
  const dial = readout(256, 256, 0.102)
  // Center the arc on Heart, just behind the two columns of ammo crystals.
  dial.position.set(0, 0.016, 0.091)
  gun.add(dial)
  const stats = readout(640, 256, 0.22)
  rig.add(stats)
  const right = new T.Vector3(), top = new T.Vector3(), towardEye = new T.Vector3()
  const up = new T.Vector3(0, 1, 0)
  const basis = new T.Matrix4()
  // Tight local bounds for the barrel, receiver and grip, including recoil.
  // Separate boxes avoid treating the empty space below the barrel as solid.
  const corners = []
  function bounds(xs, ys, zs) {
    for (const x of xs) for (const y of ys) for (const z of zs)
      corners.push(new T.Vector3(x, y, z))
  }
  bounds([-0.04, 0.04], [-0.08, 0.1], [-0.36, -0.14])
  bounds([-0.056, 0.056], [-0.08, 0.115], [-0.23, 0.11])
  bounds([-0.055, 0.055], [-0.23, -0.08], [-0.09, 0.1])
  const point = new T.Vector3()
  let health, stage, count, dirty = true

  function hide() {
    dial.visible = stats.visible = false
  }

  function update(aim, eye, hp, wave, kills, hand = 'right') {
    dial.visible = true
    if (health !== hp || stage !== wave) {
      paintDial(dial, hp, wave)
      health = hp
      stage = wave
      dirty = true
    }

    // The local right axis rises or falls with roll. Comparing both heights
    // removes yaw and pitch without using headset orientation.
    right.set(1, 0, 0).applyQuaternion(aim.quaternion)
    top.set(0, 1, 0).applyQuaternion(aim.quaternion)
    const roll = Math.abs(T.MathUtils.radToDeg(Math.atan2(right.y, top.y)))
    const level = Math.hypot(right.y, top.y)
    // Ignore near-vertical poses, including the 50-degree reload gesture.
    const threshold = stats.visible ? 20 : 30
    stats.visible = level > 0.66 && roll + 1e-6 >= threshold && roll < 110
    if (!stats.visible) return

    // Project the rolled gun onto the plane through the hand. Allow 38 mm
    // either side of the eye midpoint for stereo parallax at each depth.
    towardEye.subVectors(eye, aim.position)
    const distance = towardEye.length()
    if (distance < 0.2 || Math.hypot(towardEye.x, towardEye.z) < 0.08) {
      stats.visible = false
      return
    }
    towardEye.normalize()
    right.crossVectors(up, towardEye).normalize()
    const side = hand === 'left' ? 1 : -1
    let extent = 0
    for (const corner of corners) {
      point.copy(corner).applyQuaternion(aim.quaternion)
      const depth = distance - point.dot(towardEye)
      if (depth <= 0.04) continue
      const scale = distance / depth
      extent = Math.max(extent, side * point.dot(right) * scale + 0.038 * Math.abs(1 - scale))
    }
    const halfWidth = stats.geometry.parameters.width / 2
    // Pivot about the cleared edge so facing the viewer cannot swing the
    // middle of the right border back across the barrel.
    const edge = side * (extent + 0.035)
    stats.position.copy(aim.position).addScaledVector(right, edge)
    towardEye.subVectors(eye, stats.position).addScaledVector(right, -side * halfWidth).normalize()
    right.crossVectors(up, towardEye).normalize()
    stats.position.addScaledVector(right, side * halfWidth)
    top.crossVectors(towardEye, right)
    stats.quaternion.setFromRotationMatrix(basis.makeBasis(right, top, towardEye))
    if (dirty || count !== kills) {
      paintStats(stats, hp, wave, kills)
      count = kills
      dirty = false
    }
  }
  return { dial, stats, update, hide }
}
