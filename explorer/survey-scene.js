import * as T from 'three'
import { distance, lander, seams } from './mission.js'

// All props persist across restarts. The static terrain and props share one
// shadow pass. The moving rover already has a contact shadow on the ground.
export function createSurveyScene(scene, basin) {
  const materials = new Map()
  const box = new T.BoxGeometry()
  const stone = new T.DodecahedronGeometry(1)
  const shard = new T.OctahedronGeometry()
  const ivory = 0xffe6bc, steel = 0x42343a, orange = 0xe46425, brass = 0xe8a440
  const obstacles = []
  function base(x, z, radius) {
    const group = new T.Group()
    group.position.set(x, basin.elevation(x, z), z)
    scene.add(group)
    obstacles.push({ x, z, radius })
    return group
  }
  function part(parent, geometry, color, x, y, z, w = 1, h = 1, d = 1) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.62 }))
    const mesh = new T.Mesh(geometry, materials.get(color))
    mesh.position.set(x, y, z)
    mesh.scale.set(w, h, d)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function tower(parent, top, bottom, height, y, color) {
    return part(parent, new T.CylinderGeometry(top, bottom, height, 8), color, 0, y, 0)
  }

  const home = base(lander.x, lander.z, 3)
  tower(home, 2.15, 1.65, 0.7, 1.2, steel)
  tower(home, 2.15, 2.15, 1.45, 2.27, ivory)
  tower(home, 2.17, 2.17, 0.26, 1.7, orange)
  tower(home, 1.85, 2.16, 0.52, 3.25, 0x223342)
  tower(home, 1.3, 1.93, 0.55, 3.78, ivory)
  tower(home, 0.68, 0.79, 0.21, 4.12, steel)
  tower(home, 0.045, 0.11, 1.65, 4.95, brass)
  tower(home, 0.17, 0.17, 0.44, 5.85, orange)
  const beacon = tower(home, 0.16, 0.16, 0.3, 6.2, 0xfff0ac)
  beacon.material.emissive.setHex(0xff942e)
  home.rotation.y = Math.PI / 8
  for (let i = 0; i < 4; i++) {
    const leg = new T.Group()
    home.add(leg)
    leg.rotation.y = i * Math.PI / 2 + Math.PI / 8
    part(leg, box, steel, 2.06, 1, 0, 0.32, 2.32, 0.36).rotation.z = 0.68
    part(leg, box, brass, 2.29, 0.78, 0, 0.15, 1.42, 0.15).rotation.z = 0.58
    part(leg, box, steel, 2.77, 0, 0, 0.79, 0.32, 0.79)
    part(leg, box, steel, 2.03, 2.24, 0, 0.16, 1.44, 1.15)
    part(leg, box, orange, 2.13, 2.24, 0, 0.08, 1.25, 0.98)
    part(leg, box, ivory, 2.18, 2.52, 0, 0.08, 0.13, 0.65)
  }

  const prism = base(0, -16, 2.5)
  for (let i = -2; i <= 2; i++) {
    const h = 5.6 - Math.abs(i) * 1.48
    const gem = part(prism, shard, i % 2 ? 0x198b88 : 0x80e4cf, i, h * 0.44, i % 2, 1.1, h, 0.92)
    gem.rotation.z = -i * 0.19
    gem.material.metalness = 0.35
  }
  const floater = new T.Group()
  scene.add(floater)
  const bell = part(floater, new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    0xb685ed, 0, 0, 0, 1.22, 0.92, 1.22)
  bell.material.transparent = true
  bell.material.opacity = 0.85
  bell.material.emissive.setHex(0x592374)
  const ring = new T.TorusGeometry(1.2, 0.046, 6, 32)
  part(floater, ring, 0xd8fdff, 0, 0, 0).rotation.x = Math.PI / 2
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    const points = [0, 1, 2, 3, 4].map(j =>
      new T.Vector3(0.65 * Math.cos(a) + 0.12 * Math.sin(j + a), -j * (0.32 + i * 0.02), 0.64 * Math.sin(a)))
    part(floater, new T.TubeGeometry(new T.CatmullRomCurve3(points), 12, 0.024, 5), 0xffc7fb, 0, 0, 0)
  }
  for (const mesh of floater.children) mesh.castShadow = false

  const markers = seams.map((site, index) => {
    const group = base(site.x, site.z, 1.85)
    for (let i = -2; i <= 2; i++) {
      const h = 0.85 + 0.26 * Math.cos(3 * i + index)
      part(group, stone, i % 2 ? 0x674139 : 0x93604a, i * 0.68, 0.15, 0, 0.85, h, 0.87)
      const vein = part(group, shard, site.color, i * 0.68, 0.38, 0.18, 0.43, h + 0.44, 0.86)
      vein.rotation.z = -0.33
      vein.material.emissive.setHex(site.color).multiplyScalar(0.24)
    }
    const marker = part(group, shard, site.color, 0, 2.65, 0, 0.32, 0.55, 0.32)
    marker.castShadow = false
    return marker
  })

  const blocked = basin.blocks
  basin.blocks = (p, radius) => blocked(p, radius) ||
    obstacles.some(o => distance(p, o) < radius + o.radius)
  // Use solid surfaces for the chase camera, excluding the moving wildlife.
  for (const prop of [home, prism, ...markers.map(m => m.parent)]) {
    for (const child of prop.children) if (child.isMesh && child.castShadow) basin.surfaces.push(child)
  }
  scene.getObjectByName('Caldera').receiveShadow = true
  return state => {
    const t = state.elapsed
    floater.position.set(2.6 * Math.sin(t * 0.5), 4.1 + 0.38 * Math.sin(2 * t), -4)
    floater.rotation.z = 0.13 * Math.cos(t)
    beacon.material.emissiveIntensity = 1 + 3 * Math.max(0, Math.cos(4 * t))
    for (let i = 0; i < markers.length; i++) {
      markers[i].visible = !state.discoveries.has(seams[i].name)
      markers[i].rotation.y = t
    }
  }
}
