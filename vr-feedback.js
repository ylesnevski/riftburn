import * as T from 'three'
import { healthGreen } from './crown.js'

// Draw a soft peripheral tint directly in each eye. No scene copy or blur
// pass, and the central aiming area remains clear even at critical health.
function makeVignette() {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { strength: { value: new T.Vector3() } },
    vertexShader: `
      varying vec2 offset;
      void main() {
        offset = position.xy + projectionMatrix[2].xy;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      varying vec2 offset;
      uniform vec3 strength;
      void main() {
        float edge = smoothstep(0.48, 1.12, length(offset));
        float burst = max(strength.x, strength.y);
        vec3 tint = strength.y > strength.x ? vec3(0.14, 1.0, 0.4) : vec3(1.0, 0.09, 0.03);
        float opacity = burst + strength.z;
        gl_FragColor = vec4(tint * burst / max(opacity, 0.001), edge * opacity);
      }`
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  return mesh
}

function makeNotice(rig, y) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 112
  const c = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(new T.PlaneGeometry(0.48, 0.07),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }))
  mesh.renderOrder = 11
  rig.add(mesh)

  function show(eye, orientation, message, color, time) {
    mesh.visible = time > 0
    if (!mesh.visible) return
    mesh.position.set(0, y, -1.15).applyQuaternion(orientation).add(eye)
    mesh.quaternion.copy(orientation)
    mesh.material.opacity = T.MathUtils.smoothstep(time, 0, 0.35)
    if (mesh.name === message) return
    mesh.name = message
    c.clearRect(0, 0, 768, 112)
    c.font = 'bold 56px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const width = Math.min(750, c.measureText(message).width + 76)
    c.fillStyle = 'rgba(10,18,30,0.9)'
    c.beginPath()
    c.roundRect(384 - width / 2, 6, width, 100, 24)
    c.fill()
    c.fillStyle = color
    c.fillText(message, 384, 58, width - 60)
    map.needsUpdate = true
  }
  return { mesh, show }
}

export function createVrFeedback(rig) {
  const vignette = makeVignette()
  rig.add(vignette)
  const prompt = makeNotice(rig, 0.18)
  const heal = makeNotice(rig, 0.27)

  function hide() {
    vignette.visible = prompt.mesh.visible = heal.mesh.visible = false
  }
  hide()

  function update(eye, orientation, { hp, damage, healTime, gained, reloadHintTime, wave, waveAt, reduced }) {
    const flash = reduced ? 0.12 : 0.32
    const hit = flash * T.MathUtils.smoothstep(damage, 0.53, 0.85)
    const recovery = flash * T.MathUtils.smoothstep(healTime, 0.8, 1.2)
    const dim = hp <= 25 ? 0.12 + (25 - hp) * 0.006 : 0
    vignette.visible = hit + recovery + dim > 0
    vignette.material.uniforms.strength.value.set(hit, recovery, dim)
    if (healTime > 0) heal.show(eye, orientation, '+' + gained + ' HP', healthGreen, healTime)
    else heal.mesh.visible = false
    if (reloadHintTime > 0) {
      prompt.show(eye, orientation, 'POINT UP TO RELOAD', '#ffdc88', reloadHintTime)
    } else if (waveAt) {
      const seconds = (waveAt - performance.now()) / 1000
      prompt.show(eye, orientation, 'WAVE ' + wave + ' IN ' + Math.ceil(seconds) + 's', '#ffdc88', seconds)
    } else prompt.mesh.visible = false
  }
  return { hide, update, vignette, prompt: prompt.mesh, heal: heal.mesh }
}
