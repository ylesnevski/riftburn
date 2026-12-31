import * as T from 'three'
// Register IWSDK's accelerated raycasts and Quest shader fix without booting physics.
import '../node_modules/@iwsdk/core/dist/runtime/three.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createBasin } from '../basin.js'
import { createSkipper } from '../skipper.js'
import { createDrivingView } from '../driving-view.js'
import { createTouchControls } from '../touch.js'
import { motion, readController, vrControls, createHolster, createTurn } from '../input.js'
import roverUrl from '../assets/Skipper.glb?url'
import gunUrl from '../assets/Corona.glb?url'
import pistolUrl from '../assets/Volt.glb?url'
import launcherUrl from '../assets/Breacher.glb?url'
import grenadeUrl from '../assets/Grenades.glb?url'
import { createWeapons } from './weapons.js'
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
const [rover, gun, pistol, launcher, shells] = await Promise.all(
  [roverUrl, gunUrl, pistolUrl, launcherUrl, grenadeUrl].map(async url => (await loader.loadAsync(url)).scene)
).catch(error => {
  $('instructions').textContent = 'Could not load expedition equipment. Refresh to retry.'
  throw error
})
rover.add(gun)
const skipper = createSkipper(scene, basin, null, rover, 0)
const ray = new T.Raycaster()
ray.firstHitOnly = true
function trace(origin, direction, reach) {
  ray.set(origin, direction)
  ray.far = reach
  const surface = ray.intersectObjects(basin.surfaces, false)[0]
  if (skipper.seated) return surface
  ray.far = surface?.distance ?? reach
  return ray.intersectObject(rover)[0] ?? surface
}
const view = createDrivingView(rover, rig, camera, trace)
const weapons = createWeapons(scene, rig, camera, skipper, trace, pistol, launcher, shells)
const holster = createHolster()
const turn = createTurn()
const keys = new Set()
const touch = createTouchControls($('touch'), togglePause, (x, y) =>
  !skipper.seated && x > innerWidth * 0.54 && y > innerHeight * 0.54)
const head = new T.Vector3(), local = new T.Vector3(), offset = new T.Vector3()
const direction = new T.Vector3(), delta = new T.Vector3(), up = new T.Vector3(0, 1, 0)
const orientation = new T.Quaternion()
const walker = { position: head, rotation: { y: 0 } }
let align = true, last = 0, previousPad, waitForCenter = true, heading = 0
let mouse = false, tapped = false, touchHeld = false, wheel = 0, height = 0, lift = 0
const taps = new Set()
const canvas = renderer.domElement
const playing = () => state.phase === 'driving'

function clearInput() {
  keys.clear()
  taps.clear()
  touch.reset()
  holster.reset()
  weapons.releaseTrigger()
  mouse = tapped = touchHeld = false
  waitForCenter = true
  wheel = last = 0
}

function showDisplay() {
  const vr = renderer.xr.isPresenting
  const mounted = skipper.seated
  const near = !mounted && skipper.nearby(head)
  const action = mounted ? 'Exit' : near ? 'Drive' : 'Jump'
  const supply = weapons.label()
  const guide = mounted ? 'E · Exit   /   C · View' :
    (near ? 'E · Drive   /   ' : '') + 'Q · Swap   /   R · Reload   /   Space · Jump'
  const controls = 'WASD · ' + (mounted ? 'Drive' : 'Walk') + '   /   Click · Fire   /   ' + guide + '   /   M · Pause'
  if ($('controls').textContent !== controls) $('controls').textContent = controls
  if ($('weapon').textContent !== supply) $('weapon').textContent = supply
  if ($('interact').textContent !== action) $('interact').textContent = action
  const movement = mounted ? 'Drive' : 'Walk'
  if ($('move').firstElementChild.textContent !== movement) $('move').firstElementChild.textContent = movement
  $('view').hidden = !mounted
  $('swap').hidden = $('reload').hidden = mounted
  $('touch').hidden = !mobile || !playing() || vr
  document.querySelector('header').hidden = state.phase === 'briefing'
  document.querySelector('footer').hidden = !playing()
  walker.rotation.y = rig.rotation.y + (vr ? heading : camera.rotation.y)
  display(mounted ? rover : walker, vr, local, heading, supply + '   /   A/X ' + action)
}

function releasePointer() {
  if (document.pointerLockElement === canvas) document.exitPointerLock()
}

function reset() {
  clearInput()
  releasePointer()
  mission.reset()
  weapons.reset()
  height = lift = 0
  if (renderer.xr.isPresenting) mission.start()
  else {
    camera.position.setScalar(0)
    camera.rotation.set(0, 0, 0, 'YXZ')
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    if (mobile) screen.orientation?.unlock?.()
  }
  skipper.reset(true, 0, 23, 0)
  align = true
  view.select(false, false, false)
  updateScene(state)
  showDisplay()
}

function capturePointer() {
  if (mobile || document.pointerLockElement || renderer.xr.isPresenting) return
  canvas.requestPointerLock?.()?.catch(() => {})
}

async function startScreen() {
  weapons.unlock()
  clearInput()
  mission.start()
  showDisplay()
  // Fullscreen consumes user activation. Ask for the mouse first.
  capturePointer()
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    try {
      await document.documentElement.requestFullscreen(mobile ? { navigationUI: 'hide' } : {})
    } catch { /* Continue in the browser window. */ }
  }
  if (mobile && playing()) {
    try {
      await screen.orientation?.lock?.('landscape')
    } catch { /* Portrait and unlocked screens remain playable. */ }
  }
}

function togglePause(inHeadset = false) {
  if (state.complete || state.phase === 'briefing') return
  if (state.phase === 'paused' && !inHeadset) return startScreen()
  clearInput()
  if (state.phase === 'paused') mission.start()
  else {
    mission.pause()
    releasePointer()
  }
  showDisplay()
}

$('start').textContent = mobile ? 'Play mobile' : 'Play desktop'
$('start').disabled = false
$('instructions').textContent = mobile ? 'Drive and aim with both thumbs. Tap Exit to explore on foot.' :
  'WASD to move · Mouse to aim · Click to fire · E to exit or board'
$('reset').onclick = reset
$('start').onclick = startScreen
$('pause').onclick = $('resume').onclick = () => togglePause()
$('journal').oncancel = event => {
  event.preventDefault()
  if (state.phase === 'paused') togglePause()
}
reset()
function suspend() {
  if (!renderer.xr.isPresenting && playing()) togglePause()
}
addEventListener('blur', suspend)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
})
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement) suspend()
})
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) suspend()
})
addEventListener('keydown', e => {
  if (e.repeat || renderer.xr.isPresenting) return
  if (e.code === 'KeyM' || (e.code === 'Escape' && !$('journal').open)) {
    e.preventDefault()
    togglePause()
    return
  }
  if (!playing()) return
  keys.add(e.code)
  taps.add(e.code)
})
addEventListener('keyup', e => keys.delete(e.code))
function look(dx, dy) {
  camera.rotation.y -= dx
  camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - dy, -1.4, view.active ? 0.19 : 1.4)
}
canvas.onmousedown = e => {
  if (mobile || !playing() || renderer.xr.isPresenting) return
  if (e.button === 0) {
    capturePointer()
    mouse = tapped = true
  }
  if (e.button === 2) taps.add('Space')
}
canvas.oncontextmenu = e => e.preventDefault()
addEventListener('mouseup', e => { if (!e.button) mouse = false })
addEventListener('mousemove', e => {
  if (!mobile && playing() && !renderer.xr.isPresenting && (document.pointerLockElement === canvas || e.target === canvas))
    look(e.movementX * 0.0024, e.movementY * 0.0024)
})
addEventListener('wheel', e => {
  if (!playing() || skipper.seated || !e.deltaY) return
  if (e.timeStamp - wheel > 160 || !wheel) taps.add('KeyQ')
  wheel = e.timeStamp
})

function readScreen() {
  const c = touch.read()
  c.x ||= Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
  c.y ||= Number(keys.has('KeyS')) - Number(keys.has('KeyW'))
  c.fire ||= mouse || tapped
  c.reload ||= taps.has('KeyR')
  c.view ||= taps.has('KeyC')
  const pressed = c.jump && !touchHeld
  touchHeld = c.jump
  c.interact = pressed || taps.has('KeyE')
  c.jump = pressed || taps.has('Space')
  c.swap ||= taps.has('KeyQ')
  if (taps.has('Digit1')) c.drawLauncher = false
  if (taps.has('Digit2')) c.drawLauncher = true
  tapped = false
  taps.clear()
  return c
}

const vrButton = $('vr')
if (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) {
  vrButton.hidden = false
  vrButton.onclick = async () => {
    try {
      weapons.unlock()
      const session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] })
      await renderer.xr.setSession(session)
    } catch {
      vrButton.textContent = 'Retry VR'
    }
  }
}
function recenter() {
  previousPad = null
  reset()
  resize()
}
renderer.xr.addEventListener('sessionstart', recenter)
renderer.xr.addEventListener('sessionend', recenter)

function readVR(frame) {
  const pads = Array.from(frame.session.inputSources).filter(s => s.gamepad && !s.hand).map(readController)
  const hand = pads.some(p => p.source.handedness === 'right') ? 'right' : 'left'
  const pad = vrControls(pads, { hand, hands: 2 })
  if (pad) pad.settings = pads.some(p => p.settings)
  const prior = previousPad
  previousPad = pad
  if (!pad || prior?.source !== pad.source) {
    waitForCenter = true
    holster.reset()
    return { x: 0, y: 0 }
  }
  if (pad.settings && !prior.settings) togglePause(true)
  else if (state.phase === 'paused' || state.complete) {
    if (pad.fire && !prior.fire) reset()
    else if (pad.jump && !prior.jump) frame.session.end()
    return { x: 0, y: 0 }
  }
  const ref = renderer.xr.getReferenceSpace()
  const source = pad.source
  const pose = source.targetRaySpace && frame.getPose(source.targetRaySpace, ref)
  if (pose) {
    weapons.aim.position.copy(pose.transform.position)
    weapons.aim.quaternion.copy(pose.transform.orientation)
    if (!skipper.seated) {
      const grip = source.gripSpace && frame.getPose(source.gripSpace, ref)
      pad.atHolster = holster.sample(pad, local, orientation, grip?.transform.position ?? weapons.aim.position)
    }
  } else holster.reset()
  if (Math.hypot(pad.x, pad.y) < 0.15) waitForCenter = false
  const jump = pad.jump && !prior.jump
  const view = skipper.seated && pad.squeeze && jump
  return {
    ...pad, tracked: !!pose, swap: pad.swap && !prior.swap, view,
    jump: jump && !view, interact: jump && !view,
    x: waitForCenter ? 0 : pad.x, y: waitForCenter ? 0 : pad.y,
    grip: !skipper.seated && pad.grip,
  }
}

function walk(dt, controls, jump, vr) {
  const { side, advance } = motion(controls)
  if (vr) rig.rotation.y += turn(controls.turnAxis ?? 0, 'snap', dt)
  if (jump && !height) lift = 4.2
  height = Math.max(0, height + lift * dt - 6 * dt * dt)
  lift = height ? lift - 12 * dt : 0
  direction.set(0, 0, -1).applyQuaternion(orientation).applyQuaternion(rig.quaternion)
  direction.y = 0
  direction.normalize()
  delta.crossVectors(direction, up).multiplyScalar(side).addScaledVector(direction, advance).multiplyScalar(dt)
  for (const axis of ['x', 'z']) {
    const before = head[axis]
    head[axis] += delta[axis]
    if (basin.blocks(head, 0.28) || skipper.blocks(head, 0.28)) head[axis] = before
  }
  head.y = local.y + basin.elevation(head.x, head.z) + height
}

function update(dt, controls, vr) {
  if (!vr) {
    look(controls.swipeX + controls.yaw * dt * 2, controls.swipeY + controls.pitch * dt * 2)
    orientation.copy(camera.quaternion)
    local.copy(camera.position)
  }
  if (align) {
    skipper.toggle(head, rig, local, orientation)
    align = false
  }
  if (skipper.seated) heading = rover.rotation.y - rig.rotation.y
  head.copy(local).applyQuaternion(rig.quaternion).add(rig.position)
  const interact = !height && controls.interact && (skipper.seated || skipper.nearby(head))
  if (interact) {
    if (!vr && !skipper.seated) {
      camera.rotation.set(-0.07, 0, 0)
      orientation.copy(camera.quaternion)
    }
    skipper.toggle(head, rig, local, orientation)
    if (!vr) {
      camera.position.y = skipper.seated ? 0 : 1.6
      local.copy(camera.position)
    }
    if (skipper.seated) heading = rover.rotation.y - rig.rotation.y
    holster.reset()
    weapons.cancel()
  } else if (controls.swap || controls.drawLauncher !== undefined) {
    weapons.swap(controls.drawLauncher)
  }
  const switchView = skipper.seated && controls.view
  if (switchView && !vr) camera.rotation.set(0, 0, 0)
  view.select(skipper.seated, vr, switchView)
  if (skipper.seated) {
    const { advance, side } = motion(controls, 1)
    skipper.drive(dt, advance, side, rig, local, head)
  } else walk(dt, controls, controls.jump && !interact, vr)
  rig.position.copy(head).sub(offset.copy(local).applyQuaternion(rig.quaternion))
  rig.updateMatrixWorld(true)
  view.update(skipper.seat, dt, vr, orientation)
  mission.update(dt, skipper.seated ? rover.position : head)
  if (state.complete) {
    clearInput()
    releasePointer()
    weapons.cancel()
  } else weapons.update(dt, state.elapsed, controls, head, view.offset, vr, mobile)
  updateScene(state)
}

renderer.setAnimationLoop((ms, frame) => {
  const dt = last ? Math.min(0.05, Math.max(0, ms - last) / 1000) : 0
  last = ms
  const vr = renderer.xr.isPresenting
  if (!vr && !playing()) return
  let controls
  if (vr) {
    const pose = frame?.getViewerPose(renderer.xr.getReferenceSpace())
    if (!pose) {
      clearInput()
      weapons.cancel()
      return
    }
    local.copy(pose.transform.position)
    orientation.copy(pose.transform.orientation)
    controls = readVR(frame)
  } else controls = readScreen()
  if (playing()) update(dt, controls, vr)
  showDisplay()
  view.render(renderer, scene, vr)
})
