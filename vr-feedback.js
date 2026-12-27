import * as T from 'three'
import { healthGreen } from './crown.js'
import { createHeartbeat } from './heartbeat.js'

// Align the peripheral effects to view rays in both eyes. Soft discs give
// a bokeh effect without needing to copy and blur the scene on Quest.
function makeVignette() {
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { strength: { value: new T.Vector3() }, pulse: { value: 0 } },
    vertexShader: `
      varying vec2 offset;
      void main() {
        offset = (position.xy + projectionMatrix[2].xy)
          / vec2(projectionMatrix[0].x, projectionMatrix[1].y);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: `
      varying vec2 offset;
      uniform vec3 strength;
      uniform float pulse;
      float softDisc(vec2 center, float radius) {
        return 1.0 - smoothstep(0.48, 1.0, length(offset - center) / radius);
      }
      void main() {
        float edge = smoothstep(0.24, 0.88, length(offset));
        float burst = max(strength.x, strength.y);
        vec3 tint = strength.y > strength.x ? vec3(0.14, 1.0, 0.4) : vec3(1.0, 0.09, 0.03);
        vec3 critical = vec3(0.12, 0.005, 0.01);
        if (strength.z > 0.0) {
          float bokeh = softDisc(vec2(-0.56, 0.24), 0.16)
                      + softDisc(vec2(-0.68, 0.08), 0.09)
                      + softDisc(vec2(-0.42, -0.49), 0.18)
                      + softDisc(vec2(0.38, 0.47), 0.13)
                      + softDisc(vec2(0.56, 0.53), 0.19)
                      + softDisc(vec2(0.65, -0.16), 0.17)
                      + softDisc(vec2(0.52, -0.28), 0.08);
          critical += vec3(0.48, 0.055, 0.04) * bokeh;
          critical.r += 0.52 * pulse;
        }
        float dim = (strength.z + 0.12 * pulse) * (1.0 - burst);
        float opacity = burst + dim;
        gl_FragColor = vec4((tint * burst + critical * dim) / max(opacity, 0.001), edge * opacity);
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
  const health = makeNotice(rig, 0.27)
  const heartbeat = createHeartbeat()
  let low = false, warningTime = 0

  function hide() {
    heartbeat.stop()
    vignette.material.uniforms.pulse.value = 0
    vignette.visible = prompt.mesh.visible = health.mesh.visible = false
    low = false
    warningTime = 0
  }
  hide()

  function update(eye, orientation, { dt, audio, haptic, hp, damage, healTime, gained, reloadHintTime, pickupTime, wave, waveAt, reduced }) {
    const flash = reduced ? 0.24 : 0.65
    const hit = flash * T.MathUtils.smoothstep(damage, 0.3, 0.78)
    const recovery = flash * T.MathUtils.smoothstep(healTime, 0.55, 1.1)
    if (hp <= 25 && !low) warningTime = 2
    else warningTime = Math.max(0, warningTime - dt)
    low = hp <= 25
    vignette.material.uniforms.pulse.value = heartbeat.update(dt, hp, audio, haptic) * (reduced ? 0.25 : 1)
    const dim = low ? 0.42 + (25 - hp) * 0.009 : 0
    vignette.visible = hit + recovery + dim > 0
    vignette.material.uniforms.strength.value.set(hit, recovery, dim)
    if (low) health.show(eye, orientation, 'LOW HEALTH', '#ff7968', warningTime)
    else if (healTime > 0) health.show(eye, orientation, '+' + gained + ' HP', healthGreen, healTime)
    else health.mesh.visible = false
    if (reloadHintTime > 0) {
      prompt.show(eye, orientation, 'POINT UP TO RELOAD', '#ffdc88', reloadHintTime)
    } else if (pickupTime > 0) {
      prompt.show(eye, orientation, 'GRIP   HIP · PISTOL   /   SHOULDER · GL', '#70ffff', pickupTime)
    } else if (waveAt) {
      const seconds = (waveAt - performance.now()) / 1000
      prompt.show(eye, orientation, 'WAVE ' + wave + ' IN ' + Math.ceil(seconds) + 's', '#ffdc88', seconds)
    } else prompt.mesh.visible = false
  }
  return { hide, update, vignette, prompt: prompt.mesh, health: health.mesh }
}
