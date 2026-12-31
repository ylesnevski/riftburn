import * as T from 'three'

const tau = Math.PI * 2
const cyan = 0x14eaff
const fire = 0xff4609
const basic = (options) => new T.MeshBasicMaterial({ side: T.DoubleSide, ...options })

// Sweep a ridged blade along the flight axis (-Z). Each station gives its
// distance from the axis, longitudinal position, half-width and spine height.
function blades(stations, count, palette, twist = 0) {
  const pos = [],
    uv = [],
    colors = [],
    indices = []
  const facets = palette.map((hex) => new T.Color(hex))
  const n = facets.length
  for (let k = 0; k < count; k++) {
    for (let i = 0; i < stations.length; i++) {
      const [radius, z, w, h] = stations[i]
      const theta = (tau * k) / count + (twist * i) / (stations.length - 1)
      for (let j = 0; j < n; j++) {
        const a = (tau * j) / n
        uv.push(0.5 + 0.5 * Math.cos(a), i / (stations.length - 1))
        const x = w * Math.sin(a),
          y = radius + h * Math.cos(a)
        pos.push(
          x * Math.cos(theta) - y * Math.sin(theta),
          x * Math.sin(theta) + y * Math.cos(theta),
          z,
        )
        const tint = facets[j].clone().multiplyScalar(0.9 + 0.1 * Math.cos(i * 3 + j))
        colors.push(tint.r, tint.g, tint.b)
        if (i) {
          const u = pos.length / 3 - 1,
            v = j === n - 1 ? u - j : u + 1
          indices.push(u - n, v - n, u, v - n, v, u)
        }
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function paintedTexture(size, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.translate(size / 2, size / 2)
  ctx.scale(size / 2, size / 2)
  draw(ctx)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function radial(ctx, stops) {
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [at, color] of stops) grad.addColorStop(at, color)
  ctx.fillStyle = grad
  ctx.fillRect(-1, -1, 2, 2)
}

// The eye is mapped onto a curved front cap so the slit stays centered
// when the projectile is seen head-on, even as the claws move around it.
function iris() {
  const map = paintedTexture(256, (c) => {
    radial(c, [
      [0, '#ffffae'],
      [0.32, '#ffb308'],
      [0.6, '#ff4c00'],
      [0.81, '#940f04'],
      [1, '#33060a'],
    ])
    c.save()
    for (let i = 0; i < 340; i++) {
      c.rotate(2.4)
      c.fillStyle = i % 2 ? '#ffeb593e' : '#58010a44'
      c.fillRect(0.12 + Math.random() * 0.42, 0, 0.52, 0.008 + Math.random() * 0.02)
    }
    c.restore()
    c.beginPath()
    c.moveTo(0, -0.8)
    c.quadraticCurveTo(0.25, 0, 0, 0.8)
    c.quadraticCurveTo(-0.25, 0, 0, -0.8)
    c.fillStyle = '#190304'
    c.shadowBlur = 12
    c.shadowColor = '#ffffb4'
    c.fill()
    c.strokeStyle = '#ffed81'
    c.lineWidth = 0.028
    c.stroke()
  })
  const g = new T.SphereGeometry(0.154, 32, 12, 0, tau, 0, Math.PI / 2)
  g.rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++)
    g.attributes.uv.setXY(i, 0.5 - p.getX(i) / 0.308, 0.5 + p.getY(i) / 0.308)
  const eye = new T.Mesh(g, basic({ map }))
  eye.scale.set(0.84, 1, 0.48)
  eye.position.z = -0.122
  return eye
}

function coal() {
  // Bake glowing fissures in spherical coordinates so there's no seam at the poles.
  const sites = Array.from({ length: 42 }, () => new T.Vector3().randomDirection())
  const map = paintedTexture(256, (ctx) => {
    const pixels = ctx.createImageData(256, 256)
    const p = new T.Vector3()
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const phi = (Math.PI * y) / 256,
          theta = (tau * x) / 256
        p.setFromSphericalCoords(1, phi, theta)
        const noise = Math.sin(p.x * 39 + p.z * 25) * Math.sin(p.y * 44 - p.z * 41)
        p.x += 0.048 * Math.sin(p.z * 14 + p.y * 11) + 0.01 * noise
        p.y += 0.04 * Math.sin(p.x * 16 + p.z * 9)
        let closest = Infinity,
          second = Infinity
        for (const site of sites) {
          const d = p.distanceToSquared(site)
          if (d < closest) {
            second = closest
            closest = d
          } else if (d < second) second = d
        }
        const edge = second - closest
        const heat = Math.exp(-edge * 37)
        const lava = Math.exp(-edge * 160)
        const grain = 12 * Math.random() + 6 * noise
        const i = (256 * y + x) * 4
        pixels.data[i] = 28 + grain + 310 * heat
        pixels.data[i + 1] = grain + 23 * heat + 205 * lava
        pixels.data[i + 2] = 8 + grain + 56 * lava
        pixels.data[i + 3] = 255
      }
    ctx.putImageData(pixels, 0, 0)
  })
  return new T.Mesh(new T.IcosahedronGeometry(0.176, 3), basic({ map }))
}

export function createProjectiles(halo, playerOnly = false) {
  const grain = paintedTexture(256, (c) => {
    c.fillStyle = '#fff9ee'
    c.fillRect(-1, -1, 2, 2)
    for (let i = 0; i < 1300; i++) {
      const x = Math.random() * 2 - 1,
        y = Math.random() * 2.5 - 1.6
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 0.045, y + 0.24, x + 0.025, y + Math.random() * 0.7)
      c.lineWidth = 0.002 + Math.random() * 0.009
      c.strokeStyle = i % 7 ? '#60361f29' : '#53220c77'
      c.stroke()
    }
  })
  const bone = [0xfff6d9, 0xc48554, 0xffddb4, 0x87523b, 0x46201c, 0xa56643, 0xffe6bc, 0xc29d79]
  const ivory = new T.MeshStandardMaterial({
    map: grain,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.65,
    flatShading: true,
  })
  const lit = basic({ vertexColors: true, map: grain })
  const ribbon = basic({
    vertexColors: true,
    transparent: true,
    opacity: 0.81,
    depthWrite: false,
    forceSinglePass: true,
  })
  const bolt = new T.Group()
  bolt.name = 'Marrowfang'
  const jewel = blades(
    [
      [0, -0.32, 0, 0],
      [0, -0.04, 0.082, 0.082],
      [0, 0.12, 0.049, 0.049],
      [0, 0.18, 0, 0],
    ],
    1,
    [0xffffff, 0x00cdea, 0x025787, 0x39faff, 0xf2ffff, 0x00eaff, 0x017994, 0x59fbff],
  ).toNonIndexed()
  const facets = jewel.attributes.color
  for (let i = 0; i < facets.count; i += 3) {
    const shade = 0.14 + 0.86 * Math.sin(i * 4) ** 2
    for (let j = i; j < i + 3; j++)
      facets.setXYZ(j, facets.getX(j) * shade, facets.getY(j) * shade, facets.getZ(j) * shade)
  }
  const crystal = new T.Mesh(jewel, basic({ vertexColors: true }))
  bolt.add(crystal)
  crystal.add(
    new T.Mesh(
      blades(
        [
          [0.146, -0.15, 0, 0],
          [0.112, -0.07, 0.024, 0.016],
          [0.099, 0.028, 0.041, 0.035],
          [0.08, 0.096, 0.037, 0.023],
          [0.046, 0.15, 0.021, 0.011],
          [0.04, 0.16, 0, 0],
        ],
        3,
        bone,
        0.25,
      ),
      ivory,
    ),
  )
  const collar = new T.Mesh(
    new T.TorusGeometry(0.051, 0.013, 6, 16),
    new T.MeshStandardMaterial({
      color: 0xffb459,
      metalness: 0.45,
      roughness: 0.4,
    }),
  )
  collar.position.z = 0.14
  crystal.add(collar)
  const streams = Array.from({ length: 24 }, (_, i) => {
    const u = i / 23
    return [0.013 + 0.06 * Math.sin(u * Math.PI), 0.14 + u * 1.17, 0.019 * (1 - u), 0.009 * (1 - u)]
  })
  const wake = new T.Mesh(blades(streams, 2, [0xa6ffff, cyan, 0x00aeda, cyan], 8), ribbon)
  wake.name = 'Twin filaments'
  crystal.add(wake)
  halo(bolt, 0, 0, 0, 0.5, cyan).material.opacity = 0.46
  if (playerOnly) return { bolt }

  const predator = new T.Group()
  predator.name = 'Cinder'
  const ember = coal()
  predator.add(ember)
  ember.add(
    new T.Mesh(
      blades(
        [
          [0.334, 0.04, 0, 0],
          [0.31, -0.021, 0.028, 0.016],
          [0.275, -0.068, 0.046, 0.026],
          [0.208, -0.111, 0.07, 0.046],
          [0.143, -0.147, 0.043, 0.025],
          [0.068, -0.19, 0, 0],
        ],
        3,
        bone,
        0.89,
      ),
      ivory,
    ),
  )
  halo(predator, 0, 0, -0.172, 0.76, fire).material.opacity = 0.55

  const bloom = new T.Group()
  bloom.name = 'Blood Bloom'
  const flesh = new T.Mesh(
    blades(
      [
        [0, -0.16, 0, 0],
        [0.093, -0.126, 0.065, 0.09],
        [0.127, -0.048, 0.08, 0.07],
        [0.09, 0.094, 0.055, 0.064],
        [0.032, 0.22, 0.022, 0.021],
        [0, 0.35, 0, 0],
      ],
      8,
      [0xf04014, 0x7d100e, 0x330408, 0x4b080c, 0x5b0104, 0x37040a, 0x931a15, 0xc52310],
      0.8,
    ),
    lit,
  )
  bloom.add(flesh, iris())
  const claw = blades(
    [
      [0, 0.05, 0, 0],
      [0.026, -0.036, 0.067, 0.028],
      [0.022, -0.102, 0.058, 0.027],
      [-0.013, -0.179, 0.035, 0.02],
      [-0.09, -0.228, 0, 0],
    ],
    1,
    bone,
    0.6,
  )
  for (let i = 0; i < 5; i++) {
    const hinge = new T.Group()
    hinge.rotation.z = (i * tau) / 5
    const tooth = new T.Mesh(claw, ivory)
    tooth.position.y = 0.164
    hinge.add(tooth)
    flesh.add(hinge)
  }
  const tendrils = streams.map(([r, z, w, h]) => [0.07 + r, z - 0.08, w * 2, h])
  bloom.add(new T.Mesh(blades(tendrils, 3, [0xff2e0a, 0x911009, 0xff5311, 0x9f0011], 4), ribbon))
  halo(bloom, 0, 0, -0.13, 0.77, fire)
  return { bolt, predator, bloom }
}

export function animateShot(shot, dt, age) {
  const body = shot.children[0]
  if (shot.name !== 'Blood Bloom') {
    body.rotation.z += dt * (shot.name === 'Marrowfang' ? 16 : 4.5)
    if (shot.name === 'Marrowfang' && shot.distanceFlown !== undefined) {
      // Grow the trail from the muzzle. A full-length trail at launch
      // would extend backwards through the gun and across the near plane.
      const wake = body.getObjectByName('Twin filaments')
      const length = T.MathUtils.clamp((shot.distanceFlown - 0.14) / 1.17, 0, 1)
      wake.visible = length > 0
      wake.scale.set(Math.sqrt(length), Math.sqrt(length), length)
      wake.position.z = 0.14 * (1 - length)
    }
    return
  }
  const pulse = Math.sin(age * 8)
  body.rotation.z = age * 0.86
  for (const hinge of body.children)
    hinge.children[0].rotation.x = -0.19 + 0.71 * T.MathUtils.smoothstep(age, 0, 1.3) + 0.09 * pulse
  shot.children[1].scale.x = 0.86 + 0.1 * pulse
  shot.children[2].rotation.z = age * 4
}

// A billboard keeps the black disk circular from either eye. Its corona
// is baked once, including thin prominences outside the incandescent rim.
function eclipseMap() {
  return paintedTexture(384, (c) => {
    radial(c, [
      [0, '#100508'],
      [0.396, '#321008'],
      [0.407, '#fffccd'],
      [0.43, '#ffb41b'],
      [0.5, '#ff520096'],
      [0.75, '#ff7b0020'],
      [1, '#ff500000'],
    ])
    for (let i = 0; i < 600; i++) {
      c.rotate(2.4)
      c.beginPath()
      c.moveTo(0.415, 0)
      c.quadraticCurveTo(0.48, 0.04, 0.47 + Math.random() ** 3 * 0.36, 0.08)
      c.strokeStyle = i % 2 ? '#fff69766' : '#ff780059'
      c.lineWidth = 0.003
      c.stroke()
    }
  })
}

export function createBursts(scene, halo) {
  const smooth = T.MathUtils.smoothstep
  const corona = eclipseMap()
  const petal = blades(
    [
      [0, 0, 0, 0],
      [0.26, 0.08, 0.077, 0.04],
      [0.58, 0.22, 0.114, 0.043],
      [0.86, 0.13, 0.087, 0.033],
      [1.04, -0.04, 0.034, 0.02],
      [1.14, -0.26, 0, 0],
    ],
    6,
    [0xfff983, 0xff7903, 0xbc1107, 0xff4a04, 0xffed51, 0xff5d00, 0xb91009, 0xff910a],
    0.98,
  )
  const ticks = new T.BufferGeometry()
  const vertices = []
  for (let i = 0; i < 60; i++) {
    const a = (i * tau) / 60
    for (const r of [0.88, i % 5 ? 0.96 : 1.06]) vertices.push(Math.cos(a) * r, Math.sin(a) * r, 0)
  }
  ticks.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const ring = new T.RingGeometry(0.968, 1, 64)
  const pool = []
  function make(kind) {
    const group = new T.Group()
    group.name = kind
    const glow = halo(group, 0, 0, 0, 1, kind === 'Impact' ? cyan : fire)
    const parts = []
    function add(mesh) {
      mesh.material.transparent = true
      mesh.material.depthWrite = false
      group.add(mesh)
      parts.push(mesh)
    }
    if (kind === 'Eclipse') add(new T.Sprite(new T.SpriteMaterial({ map: corona })))
    if (kind === 'Rupture') {
      add(new T.Mesh(petal, basic({ vertexColors: true })))
      add(new T.Mesh(petal, basic({ vertexColors: true, blending: T.AdditiveBlending })))
      parts[1].rotation.set(0.6, 0.5, 0.4)
    }
    if (kind === 'Impact') {
      add(new T.Mesh(ring, basic({ color: 0xffcb65 })))
      add(new T.LineSegments(ticks, new T.LineBasicMaterial({ color: 0xffb637 })))
    }
    scene.add(group)
    const effect = { kind, group, glow, parts, age: 0 }
    pool.push(effect)
    return effect
  }
  function play(kind, point, normal) {
    let slot,
      count = 0
    for (const e of pool) {
      if (e.kind !== kind) continue
      count++
      if (!e.group.visible) {
        slot = e
        break
      }
      if (!slot || e.age > slot.age) slot = e
    }
    if ((!slot || slot.group.visible) && count < 8) slot = make(kind)
    slot.age = 0
    const g = slot.group
    g.position.copy(point)
    if (kind === 'Eclipse' || kind === 'Grenade') g.position.y += 0.42
    if (normal) {
      g.position.addScaledVector(normal, 0.024)
      g.quaternion.setFromUnitVectors(forward, normal)
    }
    g.visible = true
    g.scale.setScalar(0)
  }
  const forward = new T.Vector3(0, 0, 1)
  // Two permanent, shadowless lights. Give nearby flashes priority over
  // distant shots without changing shader permutations on every trigger pull.
  const lights = [new T.PointLight(cyan, 0, 3.8), new T.PointLight(fire, 0, 5)]
  scene.add(...lights)
  function illuminate(index, point, power, color, head) {
    const lamp = lights[index]
    const score = power / (4 + head.distanceToSquared(point))
    if (score <= lamp.userData.score) return
    lamp.userData.score = score
    lamp.color.setHex(color)
    lamp.position.copy(point)
    lamp.intensity = power
  }
  function darken() {
    for (const lamp of lights) lamp.intensity = lamp.userData.score = 0
  }
  function update(dt, head, bolts, shots, vr) {
    darken()
    for (const bolt of bolts) {
      const power = 6 * bolt.scale.x * smooth(head.distanceTo(bolt.position), 0.95, 1.85)
      illuminate(0, bolt.position, power, cyan, head)
    }
    for (const shot of shots) illuminate(1, shot.position, 9 * shot.scale.x, fire, head)
    for (const e of pool) {
      const { kind, group, parts, glow } = e
      if (!group.visible) continue
      const age = (e.age += dt)
      const impact = kind === 'Impact',
        blast = kind === 'Eclipse' || kind === 'Grenade',
        death = kind === 'Rupture'
      const u = Math.min(1, age / (impact ? 0.31 : blast ? 0.78 : death ? 0.58 : 0.26))
      const near = smooth(head.distanceTo(group.position), vr ? 0.85 : 0.35, vr ? 1.8 : 1)
      group.visible = u < 1
      const fade = 1 - smooth(u, 0.32, 1)
      const spread = 1 - (1 - u) ** 3
      group.scale.setScalar(near)
      for (const part of parts) part.material.opacity = fade
      if (impact) {
        parts[0].scale.setScalar(0.04 + 0.54 * spread)
        parts[1].scale.setScalar(0.04 + 0.45 * spread)
        parts[1].rotation.z = u * 0.8
      } else if (kind === 'Eclipse') {
        parts[0].scale.setScalar((1.15 + 0.6 * Math.sin(u * Math.PI)) * Math.sqrt(fade))
        parts[0].material.rotation = age * 1.6
      } else if (death) {
        group.lookAt(head)
        group.rotateZ(age * 1.9)
        parts[0].scale.setScalar(spread)
        parts[1].scale.setScalar(spread * 0.78)
      }
      glow.scale.setScalar((blast ? 2.4 : death ? 2.3 : 1.04) * (0.65 + spread))
      glow.material.opacity = (1 - u) ** 2 * (vr ? 0.65 : 1)
      illuminate(
        impact ? 0 : 1,
        group.position,
        near * (1 - u) ** 2 * (blast ? 35 : death ? 24 : 12),
        impact ? cyan : blast ? 0xffab1a : fire,
        head,
      )
    }
    if (vr) for (const lamp of lights) lamp.intensity *= 0.55
  }
  function reset() {
    darken()
    for (const e of pool) e.group.visible = false
  }
  return { play, update, reset }
}
