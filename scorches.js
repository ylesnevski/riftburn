import * as T from 'three'
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js'

// A dense charred centre, a noisy soot halo and thin radial streaks.
// All impacts share one alpha texture, rotated independently.
function soot() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (i % size - 128) / 128
    const y = (Math.floor(i / size) - 128) / 128
    const a = Math.atan2(y, x)
    const r = Math.hypot(x, y)
    const grain = T.MathUtils.seededRandom(901 + i)
    const rim = 0.69 + 0.075 * Math.sin(7 * a) + 0.06 * Math.sin(19 * a + 1)
    const streak = Math.max(0, Math.sin(43 * a + 3 * Math.sin(11 * a))) ** 8
    const d = r / (rim + 0.21 * streak + 0.1 * (grain - 0.5))
    const alpha = (1 - T.MathUtils.smoothstep(d, 0.2, 1.12)) *
      (0.65 + 0.35 * grain) * (1 - T.MathUtils.smoothstep(r, 0.87, 1))
    pixels[4 * i + 3] = 255 * alpha
  }
  const map = new T.DataTexture(pixels, size, size)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function createScorches(scene, walls) {
  const map = soot()
  const marks = []
  const source = new T.Mesh(new T.BufferGeometry())
  const projector = new T.Object3D()
  const vertices = []
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const sphere = new T.Sphere()
  const inverse = new T.Matrix4()

  function addTriangle(p, i, j, k) {
    append(a.fromBufferAttribute(p, i), b.fromBufferAttribute(p, j), c.fromBufferAttribute(p, k))
  }

  function append(v1, v2, v3) {
    vertices.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z)
  }

  function project(slot) {
    const { mesh, bay, surface, point, size, rotation } = slot
    vertices.length = 0
    if (bay) {
      slot.hits = bay.hits
      source.matrixWorld.identity()
      if (!bay.open) walls.panelTriangles(bay, addTriangle)
    } else {
      // DecalGeometry clips every input face. Limit it to a local patch
      // even when a single mesh contains the entire crater or arena.
      source.matrixWorld.copy(surface.matrixWorld)
      inverse.copy(source.matrixWorld).invert()
      sphere.set(point, size.x * 0.75).applyMatrix4(inverse)
      // glTF splits one surface by material, including gold lines over floor tiles.
      const parts = surface.parent?.isGroup ? surface.parent.children : [surface]
      const query = {
        intersectsBounds: box => sphere.intersectsBox(box),
        intersectsTriangle: tri => {
          if (sphere.containsPoint(tri.closestPointToPoint(sphere.center, a))) append(tri.a, tri.b, tri.c)
        },
      }
      for (const part of parts) {
        if (part.matrixWorld.equals(surface.matrixWorld)) part.geometry?.boundsTree?.shapecast(query)
      }
    }
    mesh.geometry.dispose()
    if (!vertices.length) {
      mesh.visible = false
      return
    }
    source.geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    mesh.geometry = new DecalGeometry(source, point, rotation, size)
    if (slot.vase) mesh.geometry.applyMatrix4(inverse)
    mesh.visible = mesh.geometry.attributes.position.count > 0
  }

  function mark(hit, point, direction, vase = null) {
    if (hit.bay?.open) return
    let slot = marks.find(m => !m.mesh.visible)
    if (!slot && marks.length < 18) {
      const material = new T.MeshBasicMaterial({
        map, transparent: true, depthWrite: false, polygonOffset: true,
        polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: T.DoubleSide,
      })
      material.forceSinglePass = true
      const mesh = new T.Mesh(new T.BufferGeometry(), material)
      mesh.name = 'Grenade scorch'
      mesh.matrixAutoUpdate = false
      scene.add(mesh)
      slot = { mesh, point: new T.Vector3(), rotation: new T.Euler(), size: new T.Vector3() }
      marks.push(slot)
    }
    slot ??= marks.reduce((old, m) => m.age > old.age ? m : old)
    slot.surface = hit.object
    slot.vase = vase
    slot.bay = hit.bay
    slot.age = 0
    slot.mesh.material.opacity = 1
    slot.point.copy(point)
    const normal = hit.bay ? hit.bay.normal.clone()
      : hit.face.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(hit.object.matrixWorld))
    if (normal.dot(direction) > 0) normal.negate()
    if (hit.bay && normal.dot(hit.bay.normal) < 0) slot.point.addScaledVector(normal, 0.24)
    projector.lookAt(normal)
    projector.rotateZ(Math.random() * Math.PI * 2)
    slot.rotation.copy(projector.rotation)
    const diameter = vase ? 0.75 : hit.bay ? 5 : 2.8
    slot.size.set(diameter, diameter, vase ? 0.28 : hit.bay ? 0.36 : 0.7)
    slot.mesh.matrix.identity()
    if (vase) slot.mesh.matrix.copy(hit.object.matrixWorld)
    slot.mesh.matrixWorldNeedsUpdate = true
    project(slot)
  }

  function update(dt) {
    for (const slot of marks) {
      const { mesh, bay, vase } = slot
      if (!mesh.visible) continue
      slot.age += dt
      if (slot.age >= 12 || bay?.open || (vase && !vase.parent)) {
        mesh.visible = false
        continue
      }
      if (bay && slot.hits !== bay.hits) project(slot)
      if (vase) {
        mesh.matrix.copy(slot.surface.matrixWorld)
        mesh.matrixWorldNeedsUpdate = true
      }
      mesh.material.opacity = 1 - T.MathUtils.smoothstep(slot.age, 6, 12)
    }
  }

  function reset() {
    for (const { mesh } of marks) mesh.visible = false
  }

  return { mark, update, reset }
}
