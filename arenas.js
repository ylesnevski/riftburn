import * as T from 'three'
import cover from './assets/cover.json'

export const arenas = [
  {
    cover,
    kits: [[-2.9,2.4],[2.9,-2.4]],
    vases: [[-1.6,3],[2.5,2],[-2.8,-3],[1.5,-6],[8,3],[-8,-5]],
  },
  {
    cover: [[-3.4,4.9],[-6.3,-2.4],[6.3,2.4],[3.4,-4.9]],
    kits: [[-7,4.5],[7,-4.5]],
    vases: [[-5,1.5],[4,-1],[-2,-6.5],[2,4.5],[8,6],[-8,-6]],
  },
]

// The GLB batches all four piers by material. Keep original coordinates
// for replay and refit the raycast trees only when switching arenas.
function pierTransforms(level) {
  const moves = []
  level.getObjectByName('Ossuary').traverse(({ geometry }) => {
    if (!geometry) return
    const p = geometry.attributes.position
    const vertices = []
    for (let i=0; i<p.count; i++) {
      const x = p.getX(i), z = p.getZ(i)
      const pier = cover.findIndex(([a,b]) => Math.abs(x-a)<1.6 && Math.abs(z-b)<1.6)
      if (pier !== -1) vertices.push([i,x,z,pier])
    }
    if (!vertices.length) return
    moves.push(layout => {
      for (const [i,x,z,j] of vertices) {
        p.setX(i,x + (layout[j][0]-cover[j][0]))
        p.setZ(i,z + (layout[j][1]-cover[j][1]))
      }
      p.needsUpdate = true
      geometry.boundsTree.refit()
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
    })
  })
  return moves
}

function iceGarden() {
  const group = new T.Group()
  const shards = new T.InstancedMesh(new T.OctahedronGeometry(),
    new T.MeshStandardMaterial({ color: 0x79cfff, emissive: 0x143896, roughness: .23 }), 72)
  const pose = new T.Object3D()
  let index = 0
  for (const sign of [-1,1]) {
    for (let lane=-10; lane<=10; lane+=4) {
      for (const side of [-1,0,1]) {
        for (const back of [false,true]) {
          const x = lane+side*.65
          const y = 6.6 + Math.cos(lane)*.6
          pose.position.set(back ? x : sign*11.7, y, back ? sign*11.7 : x)
          pose.rotation.set(back ? 0 : -side*.36, .57, back ? side*.36 : 0)
          pose.scale.set(.55, side ? 1.65 : 3.2, .55)
          pose.updateMatrix()
          shards.setMatrixAt(index++, pose.matrix)
        }
      }
    }
  }
  group.add(shards)
  const light = new T.MeshBasicMaterial({ color: 0x6feaff })
  for (const [x,z] of arenas[1].cover) {
    const ring = new T.Mesh(new T.RingGeometry(1.63,1.7,8),light)
    ring.rotation.x = -Math.PI/2
    ring.position.set(x,.015,z)
    group.add(ring)
  }
  return group
}

export function createArenas(scene, level, models) {
  const moves = pierTransforms(level)
  const ice = iceGarden()
  scene.add(ice)
  ice.visible = false
  const palette = {
    Ossuary_Ivory: 0x86caff, Ossuary_Sinew: 0xbc87ff, Ossuary_Brass: 0x85eaff,
    Ossuary_Limestone: 0x708bbe, Ossuary_Fossil: 0x96edff, Ossuary_Basalt: 0x756aaa,
    Amber: 0x11cfff, Sun: 0xc2ffff, Predator: 0xc7a3ff, Bloom: 0x91ceff,
    Relic_Ivory: 0xa2deff, Relic_Patina: 0xcb82ff, Marrow_Ivory: 0xbadaff,
    Marrow_Patina: 0xcc88ff, Marrow_Sinew: 0x9780ff,
  }
  const originals = new Map()
  for (const model of [level,...models]) model.traverse(({material:m}) => {
    if (m && palette[m.name] && !originals.has(m))
      originals.set(m, [m.color.clone(),m.emissive.clone()])
  })
  return index => {
    const frozen = index === 1
    if (ice.visible === frozen) return
    ice.visible = frozen
    for (const move of moves) move(arenas[index].cover)
    for (const [m,[color,glow]] of originals) {
      m.color.copy(color)
      m.emissive.copy(glow)
      if (frozen) {
        m.color.setHex(palette[m.name])
        if (m.name === 'Amber' || m.name === 'Sun') m.emissive.copy(m.color)
      }
    }
  }
}
