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
export function createBasin(scene, { survey = false } = {}) {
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
    if (survey) {
      // Smooth sand under all four wheels. Start the escarpment beyond
      // the 45 m boundary, including the margin for triangle interpolation.
      const sand = .33*sin(.12*x + .04*z) + .28*cos(.14*z) + .12*sin(.19*x - .13*z)
      const rim = 7 + 4*sin(11*a + sin(5*a)) + 2*cos(23*a)
      return sand + smooth(r, 47, 55)*rim
    }
    const foothills = sin(x*.46+sin(z))*.35 + sin(z*.83+x*.22)*.23 + cos(z*.43)*.45
    let h = -1 + foothills + .12*sin(2*x+z)*cos(3*z)
    for (const [cx,cz,size] of craters) {
      const d = hypot(x-cx,z-cz)/size
      if (d<1.6) h += size*(.19*exp(-((d-1)**2)*25) - .32*(1-smooth(d,0,1)))
    }
    const ridge = abs(sin(a*11+sin(a*17)*.7)) + .4*sin(29*a) + .22*sin(61*a)
    h += (6 + ridge*6) * exp(-((r-52-4*sin(7*a))**2)/75)
    // Meet the floor around the whole arena without z-fighting its tiles.
    return -.008 + smooth(max(abs(x),abs(z)),12.25,17)*(h+.008)
  }

  const ground = new T.PlaneGeometry(128,128,160,160).rotateX(-Math.PI/2)
  const p = ground.attributes.position
  const colors = [], color = new T.Color(), highland = new T.Color(0x532c49)
  for (let i=0; i<p.count; i++) {
    const jitter = survey ? 0 : .49
    const x = p.getX(i) + (rand()-.5)*jitter, z = p.getZ(i) + (rand()-.5)*jitter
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
  // The rover travels beyond the arena shadow camera. Project its contact
  // shadow onto the actual crater triangles, even across a ridge.
  const roverShadow = new T.Vector4(100, 100, 1, 0)
  const wheelOffset = new T.Vector2()
  soil.onBeforeCompile = shader => {
    shader.uniforms.roverShadow = { value: roverShadow }
    shader.uniforms.wheelOffset = { value: wheelOffset }
    shader.vertexShader = 'varying vec2 groundXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ngroundXZ = position.xz;')
    shader.fragmentShader = 'varying vec2 groundXZ; uniform vec4 roverShadow; uniform vec2 wheelOffset;\n' +
      shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 d = groundXZ - roverShadow.xy;
        vec2 axis = roverShadow.zw;
        vec2 p = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x)));
        float shade = 0.58 * (1.0 - smoothstep(0.25, 1.87, length(p * vec2(1.23, 0.88))));
        shade += 0.73 * (1.0 - smoothstep(0.1, 0.59, length(abs(p) - wheelOffset)));
        diffuseColor.rgb *= 1.0 - shade;
      `)
  }
  const terrain = new T.Mesh(ground,soil)
  ground.computeBoundsTree()
  terrain.name = 'Caldera'
  scene.add(terrain)

  // Eroded stacks with offset ledges, narrowing to broken summits.
  const rock = new T.IcosahedronGeometry(1,0)
  const basalt = new T.MeshLambertMaterial({map})
  const boulders = new T.InstancedMesh(rock, basalt, 2400)
  const pose = new T.Object3D()
  const obstacles = []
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
    const a = i*2.4, r = survey ? 46+rand()*6 : 25+rand()*19, x = r*cos(a), z = r*sin(a)
    const width = 1+rand()*2.9, tall = 2+rand()*7, base = height(x,z)-1
    obstacles.push({x,z,radius:width*1.14})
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
    // Keep a clear apron around every exit, even at the arena corners.
    const w = survey ? .025 + rand()**4*.085 :
      Math.min(max(.08,(max(abs(x),abs(z))-16)*.6),.08+rand()**5*1.5)
    const h = w*(.45+rand()*.9)
    if (h > .38) obstacles.push({x,z,radius:w*.9})
    stone(x,height(x,z)+h*.18,z,w,h,w*.81,rand()<.65 ? 0x4c2933 : 0x9e4930,rand()*.8)
    if (w>.24) shadeGround(x,z,w,h)
  }
  const tint = ground.attributes.color
  for (let i=0; i<p.count; i++) color.fromBufferAttribute(tint,i).multiplyScalar(shadeField[i]).toArray(tint.array,i*3)
  boulders.count = count
  scene.add(boulders)
  // Keep the instanced draw, but batch the fixed rock triangles into one
  // spatial index for shots instead of raycasting 2,000 instances per frame.
  const vertices = rock.attributes.position
  const points = new Float32Array(count * vertices.count * 3)
  const v = new T.Vector3()
  for (let i=0; i<count; i++) {
    boulders.getMatrixAt(i,pose.matrix)
    for (let j=0; j<vertices.count; j++)
      v.fromBufferAttribute(vertices,j).applyMatrix4(pose.matrix).toArray(points,(i*vertices.count+j)*3)
  }
  const collision = new T.BufferGeometry()
  collision.setAttribute('position',new T.BufferAttribute(points,3))
  collision.computeBoundsTree()
  const rockSurface = new T.Mesh(collision, basalt)
  terrain.visible = boulders.visible = false
  function show(visible, frozen) {
    soil.color.setHex(frozen ? 0x66caff : 0xffffff)
    basalt.color.copy(soil.color)
    terrain.visible = boulders.visible = visible
  }

  // Sample the rendered triangles, including the jittered crater edges.
  const down = new T.Raycaster(new T.Vector3(), new T.Vector3(0,-1,0))
  down.firstHitOnly = true
  function elevation(x,z) {
    const edge = max(abs(x),abs(z))
    if (!survey && edge <= 12) return 0
    down.ray.origin.set(x,30,z)
    const surface = down.intersectObject(terrain, false)[0]?.point.y ?? height(x,z)
    return survey ? surface : surface * smooth(edge,12,12.4)
  }

  function blocks(position, radius) {
    const {x,z} = position
    if (max(abs(x),abs(z)) < 14) return false
    if (x*x + z*z > (45-radius)**2) return true
    return obstacles.some(o => (o.x-x)**2 + (o.z-z)**2 < (o.radius+radius)**2)
  }

  return { show, elevation, blocks, roverShadow, wheelOffset, surfaces: [terrain, rockSurface] }
}
