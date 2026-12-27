import * as T from 'three'
import { blastDamage } from './balance.js'

const collapseHits = 10

// The Kiln GLB batches the two overlapping basalt sweeps in each bay with
// the pillars. Remove only those sweeps, before building the raycast BVH.
function extractBasalt(level) {
  let material
  level.getObjectByName('Ossuary').traverse(mesh => {
    if (mesh.material?.name !== 'Ossuary_Basalt') return
    const g = mesh.geometry, p = g.attributes.position
    const keep = []
    const heights = new Set([-100, 0, 849, 2900, 4951, 5750, 5800])
    for (let i = 0; i < g.index.count; i += 3) {
      const tri = g.index.array.subarray(i, i + 3)
      const perimeter = tri.every(k => heights.has(Math.round(p.getY(k) * 1000))) &&
        ['getX', 'getZ'].some(axis => [-1, 1].some(sign => tri.every(k => sign * p[axis](k) > 11.65)))
      if (!perimeter) keep.push(...tri)
    }
    g.setIndex(keep)
    material = mesh.material
  })
  return material
}

// Clip a convex polygon by the perpendicular bisectors between its seed
// and neighboring seeds. Shared edges fit together until the stone cracks.
function fracture(seed, seeds) {
  let polygon = [[-2, 0], [2, 0], [2, 5.8], [-2, 5.8]]
  for (const other of seeds) {
    const dx = other.x - seed.x, dy = other.y - seed.y
    const d2 = dx * dx + dy * dy
    if (!d2 || d2 > 4) continue
    const side = ([x, y]) => (x - seed.x) * dx + (y - seed.y) * dy - d2 / 2
    const result = []
    let a = polygon.at(-1), da = side(a)
    for (const b of polygon) {
      const db = side(b)
      if ((da < 0) !== (db < 0)) {
        const t = da / (da - db)
        result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
      if (db <= 0) result.push(b)
      a = b
      da = db
    }
    polygon = result
  }
  return polygon
}

export function createWalls(scene, level) {
  const material = extractBasalt(level)
  const positions = [], uv = [], colors = [], indices = []
  const bays = [], falling = []
  const depth = 11.84
  let seed = 327
  const random = () => T.MathUtils.seededRandom(++seed)
  for (let side = 0; side < 4; side++) {
    const normal = new T.Vector3([0,-1,0,1][side], 0, [1,0,-1,0][side])
    const right = new T.Vector3(normal.z, 0, -normal.x)
    for (let lane = -10; lane <= 10; lane += 4) {
      const center = normal.clone().multiplyScalar(-depth).addScaledVector(right, lane)
      const cells = Array.from({length: 70}, (_, i) => ({
        x: (i % 7 + .1 + .8 * random()) * 4 / 7 - 2,
        y: (Math.floor(i / 7) + .1 + .8 * random()) * .58,
        damage: 0,
      }))
      const bay = { center, normal, right, cells, hits: 0, first: indices.length }
      bays.push(bay)
      function vertex([x,y], z, shade) {
        const u = lane + x
        positions.push(right.x*u + normal.x*(z-depth), y, right.z*u + normal.z*(z-depth))
        uv.push((x+2)*.064, 1-y*.39)
        colors.push(shade,shade,shade)
      }
      const base = positions.length / 3
      for (const p of [[-2,0],[2,0],[2,5.8],[-2,5.8]]) vertex(p,0,.9)
      indices.push(base,base+1,base+2,base,base+2,base+3)
      for (const cell of cells) {
        const poly = fracture(cell, cells)
        const n = poly.length
        cell.faceStart = indices.length
        cell.start = positions.length / 3
        cell.pivot = center.clone().addScaledVector(right, cell.x)
        cell.pivot.y = cell.y
        for (const p of poly) vertex(p, 0, .9)
        for (let i = 1; i < n-1; i++) indices.push(cell.start, cell.start+i, cell.start+i+1)
        for (let i = 0; i < n; i++) {
          const a = poly[i], b = poly[(i+1)%n], j = positions.length / 3
          vertex(a, 0, 1.5)
          vertex(a, -.24, .33)
          vertex(b, -.24, .33)
          vertex(b, 0, 1.5)
          indices.push(j,j+1,j+2, j,j+2,j+3)
        }
        const back = positions.length / 3
        for (const p of poly) vertex(p,-.24,.6)
        for (let i=1; i<n-1; i++) indices.push(back,back+i+1,back+i)
        cell.faceEnd = indices.length
        cell.end = positions.length / 3
      }
      bay.last = indices.length
    }
  }
  const geo = new T.BufferGeometry()
  // The ivory crossbars are baked into the same GLB mesh as the arches.
  // Collapse their vertices to a point only for a fully opened passage.
  let ivory
  level.getObjectByName('Ossuary').traverse(mesh => {
    if (mesh.material?.name === 'Ossuary_Ivory') ivory = mesh.geometry
  })
  const trim = ivory.attributes.position
  const vertex = new T.Vector3()
  for (const bay of bays) bay.bars = []
  // Only the crossbar triangles fit entirely inside this height band.
  // Individual jamb vertices also sit at elbow height and must stay put.
  const barIndices = new Set()
  for (let i = 0; i < ivory.index.count; i += 3) {
    const tri = ivory.index.array.subarray(i, i + 3)
    if (tri.every(j => trim.getY(j) > .92 && trim.getY(j) < 1.76))
      for (const j of tri) barIndices.add(j)
  }
  for (const i of barIndices) {
    vertex.fromBufferAttribute(trim, i)
    for (const bay of bays) {
      const inset = depth + vertex.dot(bay.normal)
      if (inset >= .13 && inset <= .41 && Math.abs(vertex.dot(bay.right) - bay.center.dot(bay.right)) < 1.17)
        bay.bars.push([i, vertex.clone()])
    }
  }
  function syncBars() {
    let changed = false
    for (const bay of bays) {
      const open = bay.hits === collapseHits
      if (open === !!bay.open) continue
      bay.open = open
      for (const [i, original] of bay.bars) {
        const v = open ? bay.center : original
        trim.setXYZ(i, v.x, v.y, v.z)
      }
      changed = true
    }
    if (changed) {
      trim.needsUpdate = true
      ivory.boundsTree.refit()
    }
  }

  function blocks(p, radius) {
    const edge = Math.max(Math.abs(p.x), Math.abs(p.z))
    if (edge < 11.2 - radius || edge > 12.1 + radius) return false
    // Keep the side jambs solid, including when approaching from outside.
    return !bays.some(bay => bay.open && p.dot(bay.normal) === -edge &&
      Math.abs(p.dot(bay.right) - bay.center.dot(bay.right)) < 1.04 - radius)
  }
  const pos = new T.Float32BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  // Keep the entire perimeter in one draw. Only cracked bays need the
  // detailed fracture geometry in the visible and shadow passes.
  const faces = geo.index.array.slice()
  function rebuild() {
    let count = 0
    for (const bay of bays) {
      if (bay.cleared) continue
      const start = bay.hits ? bay.first+6 : bay.first
      const end = bay.hits ? bay.last : bay.first+6
      geo.index.array.set(faces.subarray(start,end),count)
      count += end-start
    }
    geo.setDrawRange(0,count)
    geo.index.clearUpdateRanges()
    if (count) geo.index.addUpdateRange(0,count)
    geo.index.needsUpdate = true
  }
  rebuild()
  material.side = T.DoubleSide
  const wall = new T.Mesh(geo, material)
  wall.name = 'Fractured basalt'
  wall.castShadow = wall.receiveShadow = true
  scene.add(wall)
  // Leave small remnants at the foot of the arch, clear of the play area.
  const chips = new T.IcosahedronGeometry(1)
  chips.setAttribute('color', new T.BufferAttribute(new Float32Array(chips.attributes.position.count * 3).fill(1),3))
  const rubble = new T.InstancedMesh(chips, material, bays.length * 24)
  rubble.name = 'Basalt rubble'
  rubble.count = 0
  rubble.castShadow = rubble.receiveShadow = true
  rubble.frustumCulled = false
  scene.add(rubble)
  const stone = new T.Object3D()
  function settle(cell) {
    const bay = cell.bay
    if (bay.rubble >= 24) return
    bay.rubble++
    const size = .09 + random()*.2
    stone.position.copy(cell.pivot).addScaledVector(bay.normal,.17 + random()*.49)
    // Keep a footpath between the piles when the last stones fall.
    const across = cell.pivot.dot(bay.right) - bay.center.dot(bay.right)
    if (Math.abs(across) < .99) stone.position.addScaledVector(bay.right, (across < 0 ? -1 : 1)*.99 - across)
    stone.position.y = size*.33
    stone.scale.set(size*1.35, size*.64, size)
    stone.rotation.set(.5*random(), random()*6.28, .4*random())
    stone.updateMatrix()
    rubble.setMatrixAt(rubble.count++,stone.matrix)
    rubble.instanceMatrix.needsUpdate = true
  }
  const rest = pos.array.slice()
  const normals = geo.attributes.normal, restNormals = normals.array.slice()
  const point = new T.Vector3(), rotation = new T.Quaternion(), shift = new T.Vector3()

  function move(cell, scale, angle) {
    const {start, end, pivot} = cell
    if (angle) rotation.setFromAxisAngle(cell.axis, angle)
    for (let j = start; j < end; j++) {
      point.fromArray(rest, j*3).sub(pivot).multiplyScalar(scale)
      if (angle) point.applyQuaternion(rotation)
      point.add(pivot).add(shift)
      pos.setXYZ(j, point.x, point.y, point.z)
      if (angle) {
        point.fromArray(restNormals, j*3).applyQuaternion(rotation)
        normals.setXYZ(j,point.x,point.y,point.z)
      }
    }
    pos.addUpdateRange(start*3, (end-start)*3)
    pos.needsUpdate = true
    if (angle) {
      normals.addUpdateRange(start*3, (end-start)*3)
      normals.needsUpdate = true
    }
  }

  // A breach still has a destructible rim. Let sustained fire break back
  // nearby edges, but pass through a cleared bay without an invisible hit.
  function trace(origin, dir, limit) {
    let hit
    for (const bay of bays) {
      if (bay.hits >= collapseHits) continue
      const speed = -dir.dot(bay.normal)
      if (Math.abs(speed) < 1e-7) continue
      const distance = (depth + origin.dot(bay.normal)) / speed
      if (distance < 0 || distance >= limit) continue
      point.copy(origin).addScaledVector(dir, distance).sub(bay.center)
      if (Math.abs(point.dot(bay.right)) > 2 || point.y < 0 || point.y > 5.8) continue
      hit = {bay, distance}
      limit = distance
    }
    return hit
  }

  function strike(bay, impact) {
    if (bay.hits >= collapseHits) return false
    bay.hits++
    if (bay.hits === collapseHits) syncBars()
    if (bay.hits === 1) {
      bay.rubble = 0
      rebuild()
    }
    const intact = bay.cells.filter(c => c.damage < 1)
    intact.sort((a,b) => a.pivot.distanceToSquared(impact) - b.pivot.distanceToSquared(impact))
    // When firing into an existing gap, sparks come from the breaking rim.
    if (intact[0].pivot.distanceToSquared(impact) > .25) impact.copy(intact[0].pivot)
    // Reserve stone for every remaining hit, including on the half-open bay.
    const share = Math.ceil(intact.length / (collapseHits - bay.hits + 1))
    let count = bay.hits === 1 ? 0 : Math.min(2 + bay.hits, share)
    if (bay.hits === collapseHits) count = intact.length
    for (let i = 0; i < Math.min(intact.length, count + 9); i++) {
      const c = intact[i]
      if (i < count) {
        c.damage = 1
        c.bay = bay
        c.age = -random() * .1
        c.velocity = bay.normal.clone().multiplyScalar(.38 + random()*.84)
          .addScaledVector(bay.right, random()-.5)
        c.velocity.y = .3 + random()*1.8
        c.axis = new T.Vector3().randomDirection()
        falling.push(c)
      } else {
        c.damage = Math.min(.9, c.damage + .35 + random()*.3)
        shift.copy(bay.normal).multiplyScalar(-c.damage*.12)
        move(c, 1-c.damage*.12, 0)
      }
    }
    return true
  }

  function blast(origin, radius) {
    for (const bay of bays) {
      if (bay.hits >= collapseHits) continue
      // Measure to the nearest point on the panel so a corner blast can
      // catch both walls. strike may move the impact to the surviving rim.
      const offset = point.subVectors(origin, bay.center).dot(bay.right)
      const impact = bay.center.clone().addScaledVector(bay.right, T.MathUtils.clamp(offset, -2, 2))
      impact.y = T.MathUtils.clamp(origin.y, 0, 5.8)
      const damage = blastDamage(origin.distanceTo(impact), collapseHits / 2, radius)
      const hits = Math.min(damage, collapseHits - bay.hits)
      for (let i = 0; i < hits; i++) strike(bay, impact)
    }
  }

  function update(dt) {
    for (let i = falling.length-1; i >= 0; i--) {
      const c = falling[i]
      const t = (c.age += dt)
      if (t <= 0) continue
      shift.copy(c.velocity).multiplyScalar(t)
      shift.y -= 6*t*t
      const drop = Math.max(0, .15-c.pivot.y-shift.y)
      shift.y += drop
      const size = .94 * (1-T.MathUtils.smoothstep(drop, 0, 4))
      move(c, size, t*5)
      if (!size) {
        falling.splice(i,1)
        settle(c)
        if (c.bay.hits === collapseHits && !falling.some(other => other.bay === c.bay)) {
          c.bay.cleared = true
          rebuild()
        }
      }
    }
  }

  function reset(arena) {
    if (arena == null && !bays.some(bay => bay.hits)) return
    rubble.count = 0
    falling.length = 0
    for (const bay of bays) {
      if (!bay.hits) continue
      bay.hits = 0
      bay.cleared = false
      for (const c of bay.cells) c.damage = 0
    }
    pos.array.set(rest)
    normals.array.set(restNormals)
    // Start with settled debris, without replaying impacts or falling pieces.
    if (arena != null) {
      for (const bay of bays) {
        // Frostspire's offset pillars hide the Ossuary's side windows.
        const selected = arena === 1
          ? bay.normal.z === 1 && (bay.center.x === -6 || bay.center.x === 10)
          : bay.center.z === -6 && bay.normal.x !== 0
        if (!selected) continue
        bay.cleared = bay.center.x < 0
        bay.hits = bay.cleared ? collapseHits : collapseHits / 2
        bay.rubble = 0
        const cells = [...bay.cells].sort((a,b) => b.y - a.y)
        const removed = bay.cleared ? cells.length : cells.length / 2
        for (const cell of cells.slice(0, removed)) {
          cell.damage = 1
          cell.bay = bay
          if (!bay.cleared) {
            shift.set(0,0,0)
            move(cell, 0, 0)
          }
          settle(cell)
        }
      }
    }
    // Reset uploads the entire buffer, including any previously broken bays.
    pos.clearUpdateRanges()
    pos.needsUpdate = true
    normals.clearUpdateRanges()
    normals.needsUpdate = true
    syncBars()
    rebuild()
  }
  // Project only onto surviving cells, never across a breach or falling stone.
  function panelTriangles(bay, add) {
    for (const cell of bay.cells) {
      if (cell.damage >= 1) continue
      for (let i = cell.faceStart; i < cell.faceEnd; i += 3)
        add(pos, faces[i], faces[i + 1], faces[i + 2])
    }
  }
  return { trace, strike, blast, update, reset, blocks, panelTriangles }
}
