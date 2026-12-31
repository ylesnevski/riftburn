import * as T from 'three'
// Register IWSDK's accelerated raycasts and Quest shader fix without booting physics.
import '../node_modules/@iwsdk/core/dist/runtime/three.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createBasin } from '../basin.js'
import { createSkipper } from '../skipper.js'
import { createDrivingView } from '../driving-view.js'
import { createTouchControls } from '../touch.js'
import { motion, readController } from '../input.js'
import roverUrl from '../assets/Skipper.glb?url'
import gunUrl from '../assets/Corona.glb?url'

import { createMission } from './mission.js'
import { createSurveyScene } from './survey-scene.js'
import { createFieldDisplay } from './field-display.js'

const $ = id => document.getElementById(id)
const renderer = new T.WebGLRenderer({ antialias: true })
document.body.append(renderer.domElement)
renderer.xr.enabled = true
const scene = new T.Scene()
const rig = new T.Group()
const mobile = matchMedia('(pointer: coarse)').matches
const camera = new T.PerspectiveCamera(mobile ? 56 : 72, 1, 0.03, 160)
rig.add(camera)
scene.add(rig)
function resize() {
  if (renderer.xr.isPresenting) return
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight)
}
resize()
addEventListener('resize', resize)
scene.background = new T.Color(0xf1c6a1)
scene.fog = new T.FogExp2(0xf1c6a1, 0.018)
scene.add(new T.HemisphereLight(0xfff3e7, 0xcda9a0, 1.8))
const sun = new T.DirectionalLight(0xffdcad, 3.8)
sun.position.set(6, 5, 3)
scene.add(sun)
renderer.shadowMap.enabled = true
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
sun.castShadow = true
sun.position.multiplyScalar(10)
Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35 })
sun.shadow.mapSize.set(1024, 1024)
sun.shadow.normalBias = 0.045
const basin = createBasin(scene, { survey: true })
const mission = createMission()
const { state } = mission
const updateScene = createSurveyScene(scene, basin)
const display = createFieldDisplay(rig, state)
basin.show(true, false)
const loader = new GLTFLoader()
const [rover, gun] = await Promise.all([roverUrl, gunUrl].map(async url => (await loader.loadAsync(url)).scene))
rover.add(gun)
const skipper = createSkipper(scene, basin, null, rover, 0)
const ray = new T.Raycaster()
ray.firstHitOnly = true
const view = createDrivingView(rover, rig, camera, (origin, direction, reach) => {
  ray.set(origin, direction)
  ray.far = reach
  return ray.intersectObjects(basin.surfaces, false)[0]
})

const keys = new Set()
const touch = createTouchControls($('touch'), togglePause, () => false)
$('touch').hidden = !mobile
document.querySelector('footer').hidden = mobile
const head = new T.Vector3(), local = new T.Vector3(), offset = new T.Vector3()
const orientation = new T.Quaternion()
let align = true, last = 0, changeView = false, previousPad, waitForCenter = true
let dragging = false, heading = 0

function clearInput() {
  keys.clear()
  touch.reset()
  dragging = changeView = false
  waitForCenter = true
  last = 0
}

function reset() {
  clearInput()
  mission.reset()
  if (!renderer.xr.isPresenting) camera.rotation.set(0, 0, 0)
  skipper.reset(true, 0, 23, 0)
  align = true
  view.select(false, false, false)
  updateScene(state)
  display(rover, renderer.xr.isPresenting, local, heading)
}

function togglePause() {
  if (state.complete || state.phase === 'briefing') return
  clearInput()
  if (state.phase === 'paused') mission.start()
  else mission.pause()
  display(rover, renderer.xr.isPresenting, local, heading)
}

$('reset').onclick = reset
$('start').onclick = mission.start
$('pause').onclick = $('resume').onclick = togglePause
$('journal').oncancel = event => {
  event.preventDefault()
  if (state.phase === 'paused') togglePause()
}
reset()
function suspend() {
  clearInput()
  if (!renderer.xr.isPresenting && state.phase === 'driving') togglePause()
}
addEventListener('blur', suspend)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
})
addEventListener('keydown', e => {
  if (e.repeat || renderer.xr.isPresenting) return
  if (e.code === 'KeyM' || (e.code === 'Escape' && !$('journal').open)) {
    e.preventDefault()
    togglePause()
    return
  }
  if (state.complete || state.phase === 'paused') return
  if (e.code === 'KeyC') changeView = true
  keys.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
function look(dx, dy) {
  camera.rotation.order = 'YXZ'
  camera.rotation.y -= dx
  camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - dy, -0.75, 0.6)
}
renderer.domElement.onpointerdown = e => {
  if (e.button === 0) dragging = true
}
renderer.domElement.onpointermove = e => {
  if (dragging && e.buttons === 1 && !renderer.xr.isPresenting) look(e.movementX * 0.004, e.movementY * 0.004)
}
addEventListener('pointerup', () => { dragging = false })

const vrButton = $('vr')
if (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) {
  vrButton.hidden = false
  vrButton.onclick = async () => {
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] })
      await renderer.xr.setSession(session)
    } catch {
      vrButton.textContent = 'Retry VR'
    }
  }
}
function recenter() {
  clearInput()
  align = true
  previousPad = null
  camera.position.setScalar(0)
  camera.rotation.set(0, 0, 0)
  resize()
}
renderer.xr.addEventListener('sessionstart', recenter)
renderer.xr.addEventListener('sessionend', recenter)

function readVR(frame) {
  const sources = Array.from(frame.session.inputSources).filter(s => s.gamepad && !s.hand)
  const source = sources.find(s => s.handedness === 'left') || sources[0]
  const pad = source && readController(source)
  const prior = previousPad
  previousPad = pad
  if (!pad || prior?.source !== source) {
    waitForCenter = true
    return { x: 0, y: 0 }
  }
  if (pad.settings && !prior.settings) togglePause()
  else if (state.phase === 'paused' || state.complete) {
    if (pad.fire && !prior.fire) reset()
    else if (pad.jump && !prior.jump) frame.session.end()
  } else changeView = pad.jump && !prior.jump
  if (Math.hypot(pad.x, pad.y) < 0.15) waitForCenter = false
  return waitForCenter ? { x: 0, y: 0 } : pad
}

renderer.setAnimationLoop((ms, frame) => {
  const dt = last ? Math.min(0.05, Math.max(0, ms - last) / 1000) : 0
  last = ms
  const vr = renderer.xr.isPresenting
  if (!vr && (state.phase === 'paused' || state.complete)) return
  let controls
  if (vr) {
    const pose = frame?.getViewerPose(renderer.xr.getReferenceSpace())
    if (!pose) {
      clearInput()
      return
    }
    local.copy(pose.transform.position)
    orientation.copy(pose.transform.orientation)
    controls = readVR(frame)
  } else {
    local.setScalar(0)
    orientation.identity()
    controls = touch.read()
    controls.x ||= Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    controls.y ||= Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
    changeView ||= controls.view
    look(controls.swipeX + controls.yaw * dt * 2, controls.swipeY + controls.pitch * dt * 2)
  }
  if (align) {
    if (skipper.seated) skipper.reset(true, rover.position.x, rover.position.z, rover.rotation.y)
    skipper.toggle(head, rig, local, orientation)
    heading = rover.rotation.y - rig.rotation.y
    align = false
  }
  if (changeView && !vr) camera.rotation.set(0, 0, 0)
  view.select(true, vr, changeView)
  changeView = false
  const { advance, side } = motion({ x: controls.x, y: controls.y }, 1)
  if (state.phase === 'briefing' && (advance || side)) mission.start()
  const driving = state.phase === 'driving'
  skipper.drive(driving ? dt : 0, driving ? advance : 0, driving ? side : 0, rig, local, head)
  rig.position.copy(head).sub(offset.copy(local).applyQuaternion(rig.quaternion))
  rig.updateMatrixWorld(true)
  view.update(skipper.seat, dt, vr, orientation)
  mission.update(dt, rover.position)
  if (driving && state.complete) clearInput()
  updateScene(state)
  display(rover, vr, local, heading)
  view.render(renderer, scene, vr)
})
