import * as T from 'three'

// Five sections around the vessel, each split into foot, belly and neck.
// The radius and height pairs follow the turned profile in art/pickups.py.
const sections = 5
const gold = new T.Color(0xf6ad32)
const glaze = new T.Color(0x08798a)
const clay = new T.Color(0xd89766)
const ivory = new T.Color(0xf2d5af)
const bands = [
  [
    [0.24, -0.54, gold],
    [0.24, -0.505, ivory],
    [0.19, -0.39, gold],
    [0.205, -0.36, glaze],
    [0.332, -0.2],
  ],
  [
    [0.332, -0.2, glaze],
    [0.373, -0.08, glaze],
    [0.384, -0.032, gold],
    [0.384, 0, glaze],
    [0.37, 0.078, glaze],
    [0.31, 0.2],
  ],
  [
    [0.31, 0.2, glaze],
    [0.15, 0.315, glaze],
    [0.135, 0.422, gold],
    [0.253, 0.481, gold],
    [0.235, 0.54],
  ],
]

// Build curved shell pieces once, including the raw ceramic on broken edges.
function makeShard(profile) {
  const vertices = [],
    colors = []
  function quad(a, b, c, d, color) {
    for (const p of [a, b, c, a, c, d]) {
      vertices.push(...p)
      colors.push(color.r, color.g, color.b)
    }
  }
  const rows = profile.map(([radius, y], row) =>
    Array.from({ length: 5 }, (_, i) => {
      const angle = ((i - 2) * Math.PI) / (2 * sections) + Math.sin(row * 2.8) * 0.065
      const height = y + (Math.abs(y) === 0.2 ? [0, 0.056, -0.042, 0.025, 0][i] : 0)
      return [radius, radius - 0.035].map((r) => [
        r * Math.sin(angle),
        height,
        r * Math.cos(angle),
      ])
    })
  )
  for (let j = 0; j < rows.length - 1; j++) {
    for (let i = 0; i < 4; i++) {
      const [a, ai] = rows[j][i],
        [b, bi] = rows[j][i + 1]
      const [c, ci] = rows[j + 1][i + 1],
        [d, di] = rows[j + 1][i]
      quad(a, b, c, d, profile[j][2])
      quad(bi, ai, di, ci, clay)
      if (i === 0) quad(ai, a, d, di, clay)
      if (i === 3) quad(b, bi, ci, c, clay)
      if (j === 0) quad(ai, bi, b, a, clay)
      if (j === rows.length - 2) quad(d, c, ci, di, clay)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  const center = geometry.boundingBox.getCenter(new T.Vector3())
  geometry.center()
  return { geometry, center }
}

export function createShards(scene, createBody, launch, retire) {
  const templates = bands.map(makeShard)
  const up = new T.Vector3(0, 1, 0)
  const groups = []
  const lifetime = 2.6

  // Allocate on demand, then reuse the meshes and ECS slots. Only visible
  // shards have bodies in the worker. Each band is drawn in one call.
  function allocate() {
    const material = new T.MeshLambertMaterial({ vertexColors: true, transparent: true })
    const pieces = []
    const meshes = templates.map(({ geometry, center }) => {
      const mesh = new T.InstancedMesh(geometry, material, sections)
      mesh.name = 'Ceramic shards'
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(mesh)
      for (let i = 0; i < sections; i++) {
        const rotation = new T.Quaternion().setFromAxisAngle(up, (2 * Math.PI * i) / sections)
        const offset = center.clone().applyQuaternion(rotation)
        const object = new T.Object3D()
        pieces.push({ mesh, i, rotation, offset, object, entity: createBody(object) })
      }
      return mesh
    })
    const group = { meshes, material, pieces, age: 0 }
    groups.push(group)
    return group
  }

  function release(group) {
    for (const p of group.pieces) retire(p.entity)
    for (const mesh of group.meshes) mesh.visible = false
    group.age = lifetime
  }

  const matrix = new T.Matrix4()
  const scale = new T.Vector3()
  function draw(group) {
    const fade = T.MathUtils.smoothstep(group.age, 1.25, lifetime)
    group.material.opacity = 1 - fade
    for (const { object, mesh, i } of group.pieces) {
      scale.setScalar(1 - fade * 0.55)
      mesh.setMatrixAt(i, matrix.compose(object.position, object.quaternion, scale))
    }
    for (const mesh of group.meshes) mesh.instanceMatrix.needsUpdate = true
  }

  function shatter(vase, point, direction, velocity) {
    let group = groups.find((g) => g.age >= lifetime)
    if (!group && groups.length < 3) group = allocate()
    if (!group) {
      group = groups.reduce((a, b) => (a.age > b.age ? a : b))
      release(group)
    }
    group.age = 0
    for (const mesh of group.meshes) mesh.visible = true
    const push = direction.clone().normalize().multiplyScalar(1.7)
    for (const { offset, rotation, object, entity } of group.pieces) {
      const radial = offset.clone().applyQuaternion(vase.quaternion)
      object.position.copy(vase.position).add(radial)
      object.position.y = Math.max(object.position.y, 0.2)
      object.quaternion.copy(vase.quaternion).multiply(rotation)
      const speed = 1.7 + Math.random() + 1 / (0.45 + object.position.distanceTo(point))
      const scatter = radial.normalize().multiplyScalar(speed).add(push).add(velocity)
      scatter.y = Math.max(0.65, scatter.y + 2.1)
      launch(
        entity,
        scatter,
        new T.Vector3().randomDirection().multiplyScalar(6 + Math.random() * 8)
      )
    }
    draw(group)
  }

  function update(dt) {
    for (const group of groups) {
      if (group.age >= lifetime) continue
      group.age += dt
      if (group.age >= lifetime) release(group)
      else draw(group)
    }
  }

  function reset() {
    for (const group of groups) if (group.age < lifetime) release(group)
  }
  return { shatter, update, reset }
}
