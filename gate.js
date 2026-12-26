import * as T from 'three'

// The original seal is baked into the north wall. Grow a luminous opening
// just in front of its raised glyph, lowering the sill to floor height.
export function createGate(scene, clouds) {
  const gate = new T.Group()
  scene.add(gate)
  const time = { value: 0 }
  const disc = new T.Mesh(new T.CircleGeometry(1, 96), new T.ShaderMaterial({
    uniforms: { time, noiseMap: { value: clouds } },
    vertexShader: `
      varying vec2 p;
      void main(){
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float time;
      uniform sampler2D noiseMap;
      void main(){
        float r = length(p);
        float a = atan(p.y,p.x);
        float depth = 1. / (.26 + r);
        float spin = depth * 1.6 - time * .48;
        vec2 uv = mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p;
        uv *= depth * .12;
        float mist = texture2D(noiseMap,uv + time*.026).r;
        mist += .5 * texture2D(noiseMap,uv*2.7-time*.035).r;
        float beam = pow(.5+.5*cos(a*7.+spin*5.+mist*2.),3.);
        vec3 col = mix(vec3(.022,.035,.19),vec3(.09,.8,1.),mist*.55+beam*.28);
        col += vec3(.82,1.,1.) * (exp(-r*5.) + exp(-abs(r-.915)*46.));
        if(r>.93){
          float marks = step(.84,cos(a*48.+time*1.6));
          col = vec3(.04,.1,.23)+vec3(1.,.73,.3)*(marks+exp(-abs(r-.985)*105.));
        }
        gl_FragColor = vec4(col,1.);
      }`,
  }))
  gate.add(disc)
  const arrows = []
  const shape = new T.Shape()
  shape.moveTo(-.78, 0)
  for (const [x,y] of [[0,.5],[.78,0],[.78,-.15],[0,.2],[-.78,-.15]]) shape.lineTo(x,y)
  const geometry = new T.ShapeGeometry(shape)
  for (let i=0; i<5; i++) {
    const arrow = new T.Mesh(geometry, new T.MeshBasicMaterial({
      color: 0x92ffff, transparent: true, depthWrite: false,
    }))
    arrow.rotation.x = -Math.PI/2
    arrow.position.set(0,.022,-1-i*1.83)
    arrows.push(arrow)
    gate.add(arrow)
  }
  let elapsed = 0, ready = false, previousZ = 0
  function reset() {
    gate.visible = false
    elapsed = 0
    ready = false
    previousZ = 0
  }
  reset()
  function update(dt, head, reduced) {
    gate.visible = true
    elapsed += dt
    const open = T.MathUtils.smoothstep(elapsed, 0, reduced ? .25 : 1.65)
    time.value = reduced ? 0 : elapsed
    disc.position.set(0, 3.5-.62*open, -10.08)
    disc.scale.setScalar(3.21*open)
    arrows.forEach((arrow,i) => {
      arrow.material.opacity = open * (.7+.3*Math.cos(time.value*5-i*1.2))
    })
    const crossed = ready && previousZ > disc.position.z && head.z <= disc.position.z &&
      Math.abs(head.x) <= 2.45
    previousZ = head.z
    ready = open === 1
    return crossed
  }
  function blocks(p) {
    return p.z < -9.95 && p.z > -12.4 && Math.abs(p.x) < 3.5 && (!ready || Math.abs(p.x) > 2.45)
  }
  return { reset, update, blocks }
}
