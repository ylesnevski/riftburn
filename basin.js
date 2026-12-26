import * as T from 'three'

// Layer periodic value noise into one mipmapped tile, with finer wind streaks
// across the larger patches of iron dust.
function dustMap(rand) {
  const size = 512
  const pixels = new Uint8Array(size*size*4).fill(255)
  const field = new Float32Array(size*size)
  for (let n=8; n<=size; n*=2) {
    const noise = Float32Array.from({length:n*n}, () => rand()-.5)
    const weight = 55 - Math.log2(n)*2
    for (let y=0; y<size; y++) {
      const v = y*n/size, j = Math.floor(v), b = v-j
      const row = j*n, next = (j+1)%n*n
      for (let x=0; x<size; x++) {
        const u = x*n/size, i = Math.floor(u), a = u-i, k = (i+1)%n
        field[y*size+x] += weight*((noise[row+i]*(1-a)+noise[row+k]*a)*(1-b) +
          (noise[next+i]*(1-a)+noise[next+k]*a)*b)
      }
    }
  }
  for (let i=0; i<field.length; i++) {
    const value = T.MathUtils.clamp(162+field[i]+(rand()-.5)*53, 0, 255)
    pixels.fill(value,i*4,i*4+3)
  }
  const texture = new T.DataTexture(pixels,size,size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// A dry impact basin around the arena. All elevations are in world space,
// so rubble, crater rims and the distant escarpment have different parallax.
export function createBasin(scene) {
  let seed = 629
  const rand = () => T.MathUtils.seededRandom(++seed)
  const {sin, cos, hypot, abs, exp, max} = Math
  const smooth = T.MathUtils.smoothstep
  const craters = []
  for (let i=0; i<16; i++) {
    const a = i * Math.PI/8 + rand()*.2, r = 21+rand()*12
    craters.push([r*cos(a), r*sin(a), 2.4+rand()*4])
  }
  function height(x,z) {
    const r = hypot(x,z), a = Math.atan2(z,x)
    const foothills = sin(x*.46+sin(z))*.35 + sin(z*.83+x*.22)*.23 + cos(z*.43)*.45
    let h = -1 + foothills + .12*sin(2*x+z)*cos(3*z)
    for (const [cx,cz,size] of craters) {
      const d = hypot(x-cx,z-cz)/size
      if (d<1.6) h += size*(.19*exp(-((d-1)**2)*25) - .32*(1-smooth(d,0,1)))
    }
    const ridge = abs(sin(a*11+sin(a*17)*.7)) + .4*sin(29*a) + .22*sin(61*a)
    h += (6 + ridge*6) * exp(-((r-52-4*sin(7*a))**2)/75)
    return -.23 + smooth(max(abs(x),abs(z)),11.8,16)*(h+.23)
  }

  const ground = new T.PlaneGeometry(128,128,160,160).rotateX(-Math.PI/2)
  const p = ground.attributes.position
  const colors = [], color = new T.Color(), highland = new T.Color(0x532c49)
  for (let i=0; i<p.count; i++) {
    const x = p.getX(i) + (rand()-.5)*.49, z = p.getZ(i) + (rand()-.5)*.49
    const h = height(x,z)
    p.setXYZ(i,x,h,z)
    ground.attributes.uv.setXY(i,x*.18,z*.25)
    color.setHex(0xbe704e).lerp(highland,smooth(h,0,7))
      .multiplyScalar(.82+.21*rand()+.14*sin(x*.31+sin(z*.42)))
    colors.push(color.r,color.g,color.b)
  }
  ground.setAttribute('color', new T.Float32BufferAttribute(colors,3))
  ground.computeVertexNormals()
  const map = dustMap(rand)
  const soil = new T.MeshLambertMaterial({vertexColors:true,map})
  const terrain = new T.Mesh(ground,soil)
  terrain.name = 'Caldera'
  scene.add(terrain)

  // Eroded stacks with offset ledges, narrowing to broken summits.
  const rock = new T.IcosahedronGeometry(1,0)
  const basalt = new T.MeshLambertMaterial({map})
  const boulders = new T.InstancedMesh(rock, basalt, 2400)
  const pose = new T.Object3D()
  const shadeField = new Float32Array(p.count).fill(1)
  // Bake contact shadows into the terrain instead of adding shadow casters.
  function shadeGround(x,z,w,h) {
    const range = Math.ceil(2*w+h*.5)
    const cx = Math.round((x+64)*1.25), cz = Math.round((z+64)*1.25)
    for (let j=cz-range; j<=cz+range; j++) {
      for (let i=cx-range; i<=cx+range; i++) {
        const k = j*161+i
        const d = hypot(p.getX(k)-x+h*.24, p.getZ(k)-z-h*.18)
        shadeField[k] = Math.min(shadeField[k],.18+.82*smooth(d,w*.45,w*1.55+.45))
      }
    }
  }
  let count = 0
  function stone(x,y,z,w,h,d,shade,tilt) {
    pose.position.set(x,y,z)
    pose.rotation.set(tilt,rand()*6.28,tilt*.6)
    pose.scale.set(w,h,d)
    pose.updateMatrix()
    boulders.setMatrixAt(count,pose.matrix)
    boulders.setColorAt(count++,color.setHex(shade).multiplyScalar(.65+.55*rand()))
  }
  for (let i=0; i<56; i++) {
    const a = i*2.4, r = 25+rand()*19, x = r*cos(a), z = r*sin(a)
    const width = 1+rand()*2.9, tall = 2+rand()*7, base = height(x,z)-1
    shadeGround(x,z,width*1.4,tall)
    for (let j=0; j<7; j++) {
      const w = width*(1-j*.11)
      stone(x+j*.13,base+tall*j/7,z,w*1.35,tall*.24,w, j%3 ? 0x873f32 : 0x583243,.05)
    }
  }
  for (let i=0; i<1650; i++) {
    const a = rand()*Math.PI*2
    const r = 12.6/max(abs(cos(a)),abs(sin(a))) + rand()**1.5*25
    const x = r*cos(a), z = r*sin(a)
    const w = Math.min((Math.max(abs(x),abs(z))-11.95)*.6,.08+rand()**5*1.5)
    const h = w*(.45+rand()*.9)
    stone(x,height(x,z)+h*.18,z,w,h,w*.81,rand()<.65 ? 0x4c2933 : 0x9e4930,rand()*.8)
    if (w>.24) shadeGround(x,z,w,h)
  }
  const tint = ground.attributes.color
  for (let i=0; i<p.count; i++) color.fromBufferAttribute(tint,i).multiplyScalar(shadeField[i]).toArray(tint.array,i*3)
  boulders.count = count
  scene.add(boulders)
  terrain.visible = boulders.visible = false
  return (visible, frozen) => {
    soil.color.setHex(frozen ? 0x66caff : 0xffffff)
    basalt.color.copy(soil.color)
    terrain.visible = boulders.visible = visible
  }
}
