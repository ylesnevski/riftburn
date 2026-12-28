// Riftburn entry point. Scene setup runs once. The animation loop at the end
// calls update() for gameplay and renders both desktop and headset views.
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { motion, readController, vrControls, createTurn, createHolster, vibrate } from './input.js'
import { createSettings, createVrSettings, createFpsCounter } from './settings.js'
import { createTouchControls } from './touch.js'
import { spawnSites, collect, blastDamage, enemyBlastRadius } from './balance.js'
import { createPhysics } from './physics.js'
import { createEnemyEffects } from './enemy-effects.js'
import { createMarrow, magazineSize, refillProgress } from './marrow.js'
import { createPistolHud } from './pistol-hud.js'
import { createVrFeedback } from './vr-feedback.js'
import { arenas, createArenas } from './arenas.js'
import { createWalls } from './walls.js'
import { createBasin } from './basin.js'
import { createSkipper } from './skipper.js'
import { createDrivingView } from './driving-view.js'
import { createGate } from './gate.js'
import { createCrown, healthGreen } from './crown.js'
import { createProjectiles, animateShot } from './projectiles.js'
import { createBreacher, createGrenade, grenadeCapacity, grenadeInterval } from './breacher.js'
import { createScorches } from './scorches.js'
import './style.css'

// Renderer and player rig
// The rig moves through the arena. Headset and controller poses are local to it.
const $ = (id) => document.getElementById(id)
const V = T.Vector3,
  up = new V(0, 1, 0),
  scene = new T.Scene(),
  rig = new T.Group()
const renderer = new T.WebGLRenderer({ antialias: true })
document.body.append(renderer.domElement)
renderer.xr.enabled = true
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.shadowMap.autoUpdate = false
const camera = new T.PerspectiveCamera(72, 1, 0.035, 150)
scene.add(rig)
rig.add(camera)

function resize() {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight)
  // Resizing clears the drawing buffer even when the game loop is paused.
  if ($('pause').open) drivingView.render(renderer, scene, vr)
}
window.onresize = resize
resize()

// Arena lighting, sky and drifting sparks
scene.fog = new T.FogExp2(0xe9b99a, 0.022)
scene.add(new T.HemisphereLight(0xfff1e7, 0xc3b7c9, 1.67))
const sun = new T.DirectionalLight(0xffddb5, 3.7)
sun.position.set(12, 24, -9)
sun.castShadow = true
// At 34 m across, 1536 gives about 2.2 cm per shadow texel. Keep the
// filter narrow enough to preserve the outline of the pistol's grip.
sun.shadow.mapSize.set(1536, 1536)
Object.assign(sun.shadow.camera, {
  left: -17,
  right: 17,
  top: 17,
  bottom: -17,
  near: 1,
  far: 52,
})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.014
sun.shadow.bias = -0.00015
sun.shadow.radius = 0.85
scene.add(sun)
const furnace = new T.PointLight(0xff410c, 60, 10)
furnace.position.set(0, 2.8, -8.6)
scene.add(furnace)
// Use a small repeating noise field for the high clouds. Sample along the
// view direction so the eclipse stays at infinity in both headset eyes.
const clouds = new T.DataTexture(
  Uint8Array.from({ length: 256 * 256 }, () => Math.random() * 256),
  256, 256, T.RedFormat
)
clouds.wrapS = clouds.wrapT = T.RepeatWrapping
clouds.magFilter = clouds.minFilter = T.LinearFilter
clouds.needsUpdate = true
const sky = new T.Mesh(
  new T.SphereGeometry(90, 32, 24),
  new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { ice: { value: false }, clouds: { value: clouds } },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D clouds;
      uniform bool ice;
      void main() {
        vec3 d = normalize(ray);
        vec2 uv = d.xz / max(.09,d.y+.06) * .029;
        float mist = 0.;
        float weight = .53;
        for(int i=0;i<5;i++){
          mist += weight * texture2D(clouds,uv).r;
          uv = mat2(1.63,1.24,-1.24,1.63)*uv;
          weight *= .52;
        }
        vec3 col = mix(vec3(1.,.809,.67),vec3(.39,.335,.455),smoothstep(.06,.91,d.y));
        col += (mist-.46)*vec3(.33,.31,.25);
        float r = length(d-normalize(vec3(.085,.565,-1.)));
        col += vec3(.34,.18,.062)*exp(-r*7.);
        col = mix(vec3(.46,.29,.315)+.33*mist,col,smoothstep(.062,.065,r));
        col += vec3(.93,.65,.36)*exp(-abs(r-.065)*220.);
        // A low banded giant and its smaller satellite beyond the crater rim.
        vec3 axis = normalize(vec3(.18,.32,1.));
        vec3 q = (d-axis)/.164;
        float radius = length(q);
        if(radius<1.) {
          float z = sqrt(max(0.,1.-radius*radius));
          float band = q.y+.28*q.x+.12*z+.035*texture2D(clouds,q.xy*.012).r;
          float strata = .62*texture2D(clouds,vec2(q.x*.003,band*.047)).r
                       + .25*texture2D(clouds,vec2(q.x*.006,band*.13)).r
                       + .13*texture2D(clouds,vec2(q.x*.03,band*.24)).r;
          vec3 gas = mix(vec3(.21,.17,.34),vec3(1.,.75,.56),strata);
          float light = smoothstep(-.35,.55,dot(vec3(q.xy,z),vec3(-.69,.55,.3)));
          gas *= .48+light*.83;
          gas += vec3(.52,.38,.29)*pow(1.-z,2.);
          col = mix(col,gas,.88*(1.-smoothstep(.985,1.,radius)));
        }
        float moon = length(d-normalize(vec3(-.11,.26,1.)));
        col = mix(col,vec3(.45,.31,.4)+.27*mist,1.-smoothstep(.04,.042,moon));
        if(ice) col = col.bgr * vec3(.54,.77,1.1);
        gl_FragColor = vec4(col,1.);
      }`,
  })
)
scene.add(sky)
const ash = new T.BufferGeometry()
ash.setAttribute(
  'position',
  new T.Float32BufferAttribute(
    Array.from({ length: 2100 }, (_, i) => Math.random() * 26 - (i % 3 === 1 ? 10 : 13)),
    3
  )
)
const sparks = new T.Points(ash, new T.PointsMaterial({ color: 0xffe6bf, size: 0.018 }))
scene.add(sparks)

// Blender assets and collision geometry
const loader = new GLTFLoader()
const files = import.meta.glob('./assets/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
})
const [level, gun, launcher, imp, warden, aid, vaseModel, shells, rover, corona] = await Promise.all(
  ['Kiln', 'Volt', 'Breacher', 'Imp', 'Warden', 'Aid', 'Vase', 'Grenades', 'Skipper', 'Corona'].map(
    async (name) => (await loader.loadAsync(files['./assets/' + name + '.glb'])).scene
  )
).catch((e) => {
  $('status').textContent = 'Level loading failed. ' + e.message
  throw e
})
const walls = createWalls(scene, level)
const basin = createBasin(scene)
rover.add(corona)
const skipper = createSkipper(scene, basin, $('ride'), rover)
const drivingView = createDrivingView(rover, rig, camera, traceWall)
const scorches = createScorches(scene, walls)
// Preserve etched detail on surfaces viewed at an oblique angle.
const filtering = Math.min(4, renderer.capabilities.getMaxAnisotropy())
for (const model of [level, gun, launcher, imp, warden, aid, vaseModel, rover])
  model.traverse((mesh) => {
    if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true
    if (mesh.isMesh && (model === level || model === vaseModel))
      mesh.geometry.computeBoundsTree()
    if (mesh.material?.map) mesh.material.map.anisotropy = filtering
    if (mesh.material?.normalMap) mesh.material.normalMap.anisotropy = filtering
  })

// The menu uses a separate Warden clone so gameplay can reset independently.
const physics = createPhysics(scene, vaseModel, gun, vaseBlast)
const aim = new T.Group(),
  hero = warden.clone()
rig.add(aim)
aim.add(gun, launcher)
aim.visible = false
hero.position.set(1.6, 2, -1)
hero.rotation.set(0.08, -0.42, -0.14)
hero.scale.setScalar(1.85)
scene.add(level, hero)
const gate = createGate(scene, clouds)
const switchArena = createArenas(scene, level, [gun, launcher, imp, warden, aid, vaseModel])
let arenaIndex = 0

// Lamp halos
// Additive light spill without a fullscreen bloom pass.
const gradient = document.createElement('canvas')
gradient.width = gradient.height = 128
const brush = gradient.getContext('2d')
const fade = brush.createRadialGradient(64, 64, 0, 64, 64, 64)
fade.addColorStop(0, 'white')
fade.addColorStop(0.42, '#ffffff60')
fade.addColorStop(1, '#ffffff00')
brush.fillStyle = fade
brush.fillRect(0, 0, 128, 128)
const soft = new T.CanvasTexture(gradient)
const enemyEffects = createEnemyEffects(scene, halo)

function halo(parent, x, y, z, size, color) {
  const light = new T.Sprite(
    new T.SpriteMaterial({
      map: soft,
      color,
      opacity: 0.43,
      blending: T.AdditiveBlending,
      depthWrite: false,
    })
  )
  light.position.set(x, y, z)
  light.scale.setScalar(size)
  parent.add(light)
  return light
}
for (const model of [hero, warden, imp])
  halo(model, 0, -0.12, 0.25, 0.48, 0xff530e)

// The four blade origins are their hinges. Fold forward, then inward,
// keeping the upper pair above the lower pair during the sweep.
function foldBloom(model, fold) {
  for (const blade of model.children) {
    const upper = blade.name.startsWith('Upper')
    if (!upper && !blade.name.startsWith('Lower')) continue
    const side = Math.sign(blade.position.x)
    blade.rotation.set(0, -side * fold * (upper ? 1.55 : 1.5),
      side * fold * (upper ? -1.82 : 0.22), 'YXZ')
  }
}
const riftGlow = halo(scene, 0, 3.5, -10.1, 8, 0xff3905)
const shade = new T.Mesh(
  new T.PlaneGeometry(2.6, 2.6),
  new T.MeshBasicMaterial({
    map: soft,
    color: 0x000000,
    transparent: true,
    opacity: 0.77,
    depthWrite: false,
  })
)
shade.rotation.x = -Math.PI / 2

// Health kits
// Group the model and its floor glow so both disappear on collection.
const kits = arenas[0].kits.map(([x, z]) => {
  const body = aid.clone()
  body.position.set(x, 0.85, z)
  halo(body, 0, 0, 0, 1.75, healthGreen)
  const pool = shade.clone()
  pool.material = shade.material.clone()
  pool.material.color.setHex(0x18ff51)
  pool.material.blending = T.AdditiveBlending
  pool.position.set(x, 0.025, z)
  const group = new T.Group()
  group.add(body, pool)
  return { x, z, body, group, used: false }
})
let healTime = 0,
  gained = 0
let healthCue = null

function pickups(dt, t) {
  healTime = Math.max(0, healTime - dt)
  for (const k of kits) {
    if (k.used) continue
    const next = collect(k, head, hp)
    if (next > hp) {
      scene.remove(k.group)
      renderer.shadowMap.needsUpdate = true
      gained = next - hp
      hp = next
      healTime = 1.2
      healthCue = 'heal'
      sound(980, 0.34, 0.06)
      continue
    }
    k.body.position.y = 0.87 + 0.085 * Math.sin(2.6 * t)
    k.body.rotation.y = Math.atan2(head.x - k.x, head.z - k.z)
  }
}

// Weapon lighting and aiming dot
// Keep light counts stable across menu, VR tracking loss and each shot.
const flash = new T.PointLight(0x56eaff, 0, 5.5)
scene.add(flash)
const coronaFlare = halo(scene, 0, 0, 0, 0.32, 0x37eeff)
coronaFlare.visible = false
const flare = halo(aim, 0, 0, -0.415, 0.28, 0x40eaff)
const core = new T.Mesh(
  new T.OctahedronGeometry(1),
  new T.MeshBasicMaterial({ color: 0xe9ffff })
)
core.position.z = -0.417
aim.add(core)
const pulseRing = new T.Mesh(
  new T.RingGeometry(.86, 1, 24),
  new T.MeshBasicMaterial({
    color: 0x41efff, side: T.DoubleSide, transparent: true, depthWrite: false,
  })
)
pulseRing.position.z = -.445
aim.add(pulseRing)

function muzzle(intensity) {
  coronaFlare.visible = false
  if (vr) {
    // Keep near-field geometry dark. A steady downrange light replaces
    // the per-shot strobe when the trigger is held.
    flare.visible = core.visible = pulseRing.visible = false
    flash.intensity = intensity
    return
  }
  flash.intensity = 3.2 * intensity
  flare.visible = core.visible = pulseRing.visible = intensity > 0
  if (intensity > 0) {
    flash.position.set(0, 0.075, -0.48).applyMatrix4(aim.matrixWorld)
    flare.material.opacity = .68 * intensity
    pulseRing.scale.setScalar(.024 + .053 * (1 - intensity))
    pulseRing.material.opacity = .68 * Math.sqrt(intensity)
    core.scale.set(0.043 * intensity, 0.043 * intensity, 0.098 * intensity)
  }
}
const dot = new T.Mesh(
  new T.SphereGeometry(1, 12, 8),
  new T.MeshBasicMaterial({ color: 0x68ffff, fog: false })
)
halo(dot, 0, 0, 0, 6, 0x00eaff)
scene.add(dot)
dot.visible = false

// Desktop draws directly to the same canvas used by the XR panel.
const display = $('crown')
const paintCrown = createCrown(display)
const texture = new T.CanvasTexture(display)
texture.colorSpace = T.SRGBColorSpace
texture.generateMipmaps = false
texture.minFilter = T.LinearFilter
const panel = new T.Mesh(
  new T.PlaneGeometry(1.35, 1.35 * display.height / display.width),
  new T.MeshBasicMaterial({ map: texture, transparent: true, depthTest: true, depthWrite: false })
)
const feedback = createVrFeedback(rig)
let reloadHintTime = 0
panel.renderOrder = 10
panel.visible = false
rig.add(panel)
let label = ''

function ui(message, mode = 'info', countdown = 0) {
  if (label !== message) {
    label = message
    $('stats').textContent = message
  }
  if (vr && mode === 'playing') return
  const changed = paintCrown({
    message, mode, hp, wave, kills, mounted: skipper.seated, ammo, capacity: capacity(), reload: refillProgress(reloadTime / reloadSeconds(), vr),
    heal: healTime, damage, countdown, vr
  })
  if (changed && vr) texture.needsUpdate = true
}

// Synthesized sound effects
let audio

function sound(freq, duration, volume = 0.07) {
  if (!audio) return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime
  o.type = 'sawtooth'
  o.frequency.value = freq
  o.frequency.exponentialRampToValueAtTime(freq * 0.16, t + duration)
  g.gain.value = volume
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(t + duration)
}

function enableAudio() {
  audio ??= new AudioContext()
  audio.resume()
}

// Short metallic clicks and a rising slide distinguish an empty chamber
// from the start and end of a reload, even without looking at the HUD.
function mechanism(from, to, duration, delay = 0) {
  if (!audio) return
  const t = audio.currentTime + delay
  const oscillator = audio.createOscillator()
  const gain = audio.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(from, t)
  oscillator.frequency.exponentialRampToValueAtTime(to, t + duration)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(0.12, t + 0.003)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(t)
  oscillator.stop(t + duration)
}

function emptyClick() {
  mechanism(2400, 380, 0.045)
  mechanism(780, 140, 0.06, 0.035)
}

const animateMarrow = createMarrow(gun)
const pistolHud = createPistolHud(gun, rig)
halo(gun.getObjectByName('Spark'), 0, 0, 0, 0.11, 0x00eaff)
const breacher = createBreacher(launcher, scene, basin, halo)
let unlocked = false
let launching = false
let stowed = grenadeCapacity
let stowedCooldown = 0
let pickupTime = 0
let swapHeld = false
let wheelDirection = 0
let lastWheel = 0
let waitForRelease = false

function capacity() {
  return launching ? grenadeCapacity : magazineSize
}

function equip(next) {
  launching = next
  launcher.visible = next
  gun.visible = !next
  const { dial } = pistolHud
  if (next) launcher.add(dial)
  else gun.add(dial)
  dial.position.set(0, next ? 0 : 0.016, next ? 0.096 : 0.091)
  dial.scale.setScalar(next ? 1.42 : 1)
  core.position.z = flare.position.z = next ? -0.5 : -0.417
  pulseRing.position.z = next ? -0.52 : -0.445
  reloadTime = reloadHintTime = cool = 0
  dryClickPending = raisedAfterReload = reloadRequested = false
  muzzle(0)
}

function switchWeapon(next = !launching) {
  if (skipper.seated || !unlocked || (state !== 'playing' && state !== 'exit') || next === launching) return
  const previousAmmo = ammo
  const previousCooldown = cool
  ammo = stowed
  stowed = previousAmmo
  equip(next)
  cool = stowedCooldown
  stowedCooldown = Math.max(0, previousCooldown)
  waitForRelease = held || mouse
  mechanism(230, 790, 0.14)
  return true
}

const coronaInterval = 0.1
let coronaCooldown = 0
const shotInterval = 0.145
function reloadSeconds() {
  return vr ? 0.45 : launching ? 1.4 : 0.9
}

const reloadAngle = Math.sin(T.MathUtils.degToRad(50))
let ammo = magazineSize
let reloadTime = 0
let reloadRequested = false
let dryClickPending = false
let raisedAfterReload = false

// Run and wave state
// shots holds enemy fireballs. bolts holds player projectiles. Frame deltas
// are seconds, while waveAt and retryAt are performance.now() deadlines in ms.
const enemies = [],
  shots = [],
  bolts = [],
  head = new V(),
  keys = new Set()
let height = 0,
  lift = 0,
  jumpHeld = false,
  rideRequested = false,
  viewRequested = false
let state = 'menu',
  hp,
  wave,
  kills,
  cool = 0,
  damage = 0,
  mouse = false,
  held = false,
  vr = false
let alignOnFirstView = false
let waveAt = 0,
  retryAt = 0,
  result = ''

// Between waves, keep unused kits and the current positions of the vases.
function clear() {
  for (const a of [enemies, shots, bolts]) {
    for (const obj of a) {
      scene.remove(obj)
      if (obj.grenade) grenadePool.push(obj)
      if (obj.shadowDisk) scene.remove(obj.shadowDisk)
    }
    a.length = 0
  }
  dot.visible = false
  muzzle(0)
  damage = cool = stowedCooldown = coronaCooldown = 0
  gun.position.z = 0
  if (state !== 'playing') for (const k of kits) scene.remove(k.group)
}

function queueWave() {
  clear()
  wave++
  hp = Math.min(100, hp + 25)
  waveAt = performance.now() + 5000
  showStats()
}

let blastNotice = '', blastUntil = 0

function showStats() {
  const remaining = Math.max(1, Math.ceil((waveAt - performance.now()) / 1000))
  const status = waveAt
    ? 'STARTS IN ' + remaining + 's'
    : healTime
      ? 'HEALTH +' + gained
      : 'KILLS ' + kills
  const notice = performance.now() < blastUntil ? blastNotice : ''
  const reloadHint = vr ? 'POINT UP TO RELOAD' : mobile ? 'TAP RELOAD' : 'PRESS R TO RELOAD'
  const intro = waveAt && wave === 1 ? (arenaIndex ? 'LEVEL 2 · FROSTSPIRE' : 'LEVEL 1 · OSSUARY') : ''
  const hint = skipper.seated ? (notice.startsWith('BREACHER') ? '' : notice)
    : reloadTime > 0 ? 'RELOADING…' : ammo === 0 ? reloadHint : notice || intro
  const supply = skipper.seated ? 'CORONA ∞' : 'AMMO ' + ammo + '/' + capacity()
  const stats = `HP ${hp}  /  WAVE ${wave} of 3  /  ${status}  /  ${supply}`
  ui(hint ? stats + '\n' + hint : stats, 'playing', waveAt ? remaining : 0)
}

// Pick spawn sites after the countdown because the player can move during it.
function spawn() {
  waveAt = 0
  const spots = spawnSites(head, wave, arenaIndex)
  for (let i = 0; i < spots.length; i++) {
    const heavy = i < wave - 1
    const e = (heavy ? warden : imp).clone()
    const [x, z] = spots[i]
    e.position.set(x, 1.6, z)
    e.scale.setScalar(heavy ? 1.4 : 1)
    e.userData = { heavy, hp: heavy ? 10 : 4, timer: 3.8 + i * 0.85, phase: i }
    e.shadowDisk = shade.clone()
    e.shadowDisk.position.set(x, 0.023, z)
    scene.add(e, e.shadowDisk)
    enemies.push(e)
  }
  sound(140, 0.5)
}

// The logo is straight down the arena's -Z axis from spawn. Cancel only
// headset yaw, leaving pitch, roll and tracked height under the player's control.
function placeAtSpawn(local, orientation) {
  rig.position.set(0, 0, 7)
  rig.rotation.set(0, 0, 0)
  if (!local) return

  const forward = new V(0, 0, -1).applyQuaternion(orientation)
  if (Math.hypot(forward.x, forward.z) > 0.001) {
    rig.rotation.y = Math.atan2(forward.x, -forward.z)
  }
  // Rotate the tracking offset too, so the head stays on the centerline.
  const offset = local.clone().applyQuaternion(rig.quaternion)
  rig.position.x -= offset.x
  rig.position.z -= offset.z
}

function selectArena(index, playing = true) {
  walls.reset(playing ? index : null)
  basin.show(playing, index)
  gate.reset()
  arenaIndex = index
  switchArena(index)
  sky.material.uniforms.ice.value = !!index
  scene.fog.color.setHex(index ? 0x798cca : 0xe9b99a)
  sun.color.setHex(index ? 0x99caff : 0xffddb5)
  sparks.material.color.setHex(index ? 0xaeffff : 0xffe6bf)
  furnace.color.setHex(index ? 0x19bbff : 0xff410c)
  riftGlow.material.color.setHex(index ? 0x19bbff : 0xff3905)
  renderer.shadowMap.needsUpdate = true
}

const coarse = matchMedia('(pointer: coarse)')
const pauseDialog = $('pause')
// Test only on touch-down, against the current pose and field of view.
const weaponRay = new T.Raycaster()
const screenPoint = new T.Vector2()
function touchesWeapon(x, y) {
  if (!unlocked || !aim.visible || (state !== 'playing' && state !== 'exit')) return false
  screenPoint.set(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight)
  weaponRay.setFromCamera(screenPoint, camera)
  return weaponRay.intersectObject(launching ? launcher : gun)
    .some(hit => hit.object.isMesh && hit.object.visible)
}

const touch = createTouchControls($('touch'), pauseGame, touchesWeapon)
const holster = createHolster()
const settings = createSettings()
const prefs = settings.prefs
const vrSettings = createVrSettings(rig, settings)
const fps = createFpsCounter(rig)
const turnVr = createTurn()
let pausedAt = 0, releaseTrigger = false
let pausedMs = 0
let mobile = false, gameFullscreen = false, landscapeLocked = false
let viewScale = 1

function applyScreenView() {
  camera.fov = mobile ? prefs.mobileFov : prefs.desktopFov
  camera.updateProjectionMatrix()
  // Relative size of the visible plane at the original 72° gun distance.
  viewScale = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) / Math.tan(T.MathUtils.degToRad(36))
}

function selectDrivingView(toggle = false) {
  drivingView.select(skipper.seated, vr, toggle)
  $('driveView').hidden = !mobile || !skipper.seated || state === 'over'
  $('reload').hidden = skipper.seated
  viewRequested = false
}

function start(local, orientation, index = 0, continuing = false) {
  holster.reset()
  turnVr(0, prefs.turn, 0)
  healthCue = null
  pistolHud.hide()
  feedback.hide()
  panel.visible = false
  reloadHintTime = 0
  selectArena(index)
  blastUntil = 0
  enemyEffects.reset()
  clear()
  $('menu').hidden = true
  $('hud').hidden = vr
  hero.visible = false
  placeAtSpawn(local, orientation)
  height = lift = 0
  jumpHeld = false
  rideRequested = false
  skipper.reset(index === 0)
  selectDrivingView()
  physics.reset(arenas[index])
  camera.position.set(0, 1.65, 0)
  camera.rotation.set(0, 0, 0, 'YXZ')
  head.set(0, local?.y ?? 1.65, 7)
  healTime = 0
  scorches.reset()
  unlocked = continuing && unlocked
  equip(unlocked && launching)
  pickupTime = 0
  wheelDirection = 0
  waitForRelease = swapHeld = false
  ammo = capacity()
  stowed = launching ? magazineSize : grenadeCapacity
  breacher.pickup.visible = false
  if (!unlocked) breacher.place(index)
  animateMarrow(0, 0, magazineSize, 0, 0, vr)
  reloadRequested = false
  dryClickPending = raisedAfterReload = false
  hp = 100
  wave = kills = 0
  state = 'playing'
  for (const [i,kit] of kits.entries()) {
    const [x,z] = arenas[index].kits[i]
    kit.x = x
    kit.z = z
    for (const part of kit.group.children) {
      part.position.x = x
      part.position.z = z
    }
    kit.used = false
    scene.add(kit.group)
  }
  queueWave()
}

function menu() {
  skipper.reset(false)
  selectDrivingView()
  unlocked = false
  equip(false)
  breacher.pickup.visible = false
  pauseDialog.close()
  vrSettings.mesh.visible = false
  releaseTrigger = false
  touch.reset()
  if (landscapeLocked) screen.orientation.unlock()
  landscapeLocked = false
  mobile = false
  $('touch').hidden = true
  document.body.classList.remove('touch')
  if (gameFullscreen && document.fullscreenElement) document.exitFullscreen().catch(() => {})
  gameFullscreen = false
  selectArena(0, false)
  enemyEffects.reset()
  scorches.reset()
  physics.disablePistol()
  physics.clearShards()
  state = 'menu'
  clear()
  keys.clear()
  mouse = false
  hero.visible = true
  panel.visible = aim.visible = false
  feedback.hide()
  pistolHud.hide()
  $('menu').hidden = false
  $('hud').hidden = true
  rig.position.set(0, 0, 0)
  rig.rotation.set(0, 0, 0)
  camera.position.set(0, 1.8, 5)
  camera.rotation.set(0.12, 0, 0, 'YXZ')
  camera.fov = 56
  camera.updateProjectionMatrix()
  $('play').disabled = false
  $('play').textContent = coarse.matches ? 'PLAY MOBILE' : 'PLAY DESKTOP'
}

menu()

function resetInput() {
  viewRequested = false
  rideRequested = false
  wheelDirection = 0
  touch.reset()
  mouse = false
  reloadRequested = false
  keys.clear()
}

function pauseGame() {
  if (vr || state === 'menu' || pauseDialog.open) return
  pausedAt = performance.now()
  resetInput()
  $('touch').hidden = true
  fps(pausedAt, false, false)
  pauseDialog.showModal()
  if (document.pointerLockElement) document.exitPointerLock()
}

function shiftDeadlines() {
  const elapsed = performance.now() - pausedAt
  if (waveAt) waveAt += elapsed
  if (retryAt) retryAt += elapsed
  if (blastUntil) blastUntil += elapsed
  return elapsed
}

function resumeGame() {
  if (!pauseDialog.open) return
  pausedMs += shiftDeadlines()
  pauseDialog.close()
  applyScreenView()
  if (mobile) $('touch').hidden = false
  else renderer.domElement.requestPointerLock?.()?.catch(() => {})
}

$('resume').onclick = resumeGame
$('pauseOptions').onclick = () => settings.open(mobile ? 'mobile' : 'desktop')
$('quit').onclick = menu
pauseDialog.oncancel = (e) => {
  e.preventDefault()
  resumeGame()
}

function finish(win) {
  if (win && arenaIndex === 0) {
    state = 'exit'
    furnace.color.setHex(0x44caff)
    riftGlow.material.color.setHex(0x44caff)
    clear()
    result = 'LEVEL 1 CLEAR  /  ' + kills + ' KILLS  /  Enter the gate'
    ui(result, 'win')
    sound(760, 0.9)
    return
  }
  state = 'over'
  selectDrivingView()
  retryAt = performance.now() + 800
  clear()
  result =
    (win ? 'RIFT SEALED' : 'YOU FELL') +
    '  /  ' +
    kills +
    ' KILLS  /  ' +
    (vr ? 'Trigger' : mobile ? 'Tap' : 'Click') +
    (win ? ' to play again' : ' to retry')
  ui(result, win ? 'win' : 'loss')
  sound(win ? 760 : 88, 0.9)
}

// Fullscreen must be requested during the click. Some browsers allow
// orientation lock only once the fullscreen transition has finished.
$('play').onclick = async (event) => {
  mobile = coarse.matches || event.pointerType === 'touch'
  $('touch').hidden = !mobile
  document.body.classList.toggle('touch', mobile)
  enableAudio()
  start()
  applyScreenView()
  // Request pointer lock first. Fullscreen consumes the click's activation.
  if (!mobile) renderer.domElement.requestPointerLock?.()?.catch(() => {})
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    gameFullscreen = true
    try {
      await document.documentElement.requestFullscreen(mobile ? { navigationUI: 'hide' } : {})
    } catch {
      gameFullscreen = false
    }
  }
  if (mobile && screen.orientation?.lock) {
    try {
      await screen.orientation.lock('landscape')
      if (mobile) landscapeLocked = true
      else screen.orientation.unlock()
    } catch {
      // Keep playing in the current orientation if rotation is unavailable.
    }
  }
}
renderer.domElement.onclick = () => {
  if (!vr && !mobile && state !== 'menu' && !document.pointerLockElement)
    renderer.domElement.requestPointerLock?.()?.catch(() => {})
}
document.onpointerlockchange = () => {
  if (!vr && !mobile && !pauseDialog.open && !document.pointerLockElement && state !== 'menu') menu()
}
document.onfullscreenchange = () => {
  if (gameFullscreen && !document.fullscreenElement) {
    gameFullscreen = false
    if (pauseDialog.open) return
    if (document.pointerLockElement) document.exitPointerLock()
    menu()
  }
}
window.onkeydown = (e) => {
  if (settings.dialog.open) return
  if (e.code === 'KeyM' && !vr && state !== 'menu') {
    if (!e.repeat) pauseDialog.open ? resumeGame() : pauseGame()
    return
  }
  if (pauseDialog.open) return
  if (!vr && !mobile && !e.repeat) {
    if (e.code === 'KeyE') rideRequested = true
    if (e.code === 'KeyC' && skipper.seated) viewRequested = true
    if (e.code === 'KeyQ') switchWeapon()
    if (e.code === 'Digit1') switchWeapon(false)
    if (e.code === 'Digit2') switchWeapon(true)
  }
  keys.add(e.code)
  if (!vr && state === 'playing' && e.code === 'KeyR' && !e.repeat) reloadRequested = true
  if (e.code === 'Escape' && !vr) menu()
}
window.onkeyup = (e) => keys.delete(e.code)
window.onblur = resetInput

// Standard browser Back/Forward buttons use 3/4. Also accept extra buttons 5/6.
function desktopButton(e) {
  if (vr || mobile || pauseDialog.open || state === 'menu') return
  const down = e.type === 'mousedown'
  if (e.button === 0) mouse = down
  if (e.button < 2 || e.button > 6) return
  e.preventDefault()
  const key = 'Mouse' + e.button
  if (down) keys.add(key)
  else keys.delete(key)
}
window.onmousedown = window.onmouseup = desktopButton
window.addEventListener('wheel', (e) => {
  if (vr || mobile || !unlocked || pauseDialog.open || settings.dialog.open ||
      (state !== 'playing' && state !== 'exit') || !e.deltaY || e.ctrlKey || e.metaKey) return
  e.preventDefault()
  // One flick can send many events. Reversing direction switches back immediately.
  const direction = Math.sign(e.deltaY)
  if (direction !== wheelDirection || e.timeStamp - lastWheel >= 150) switchWeapon()
  wheelDirection = direction
  lastWheel = e.timeStamp
}, { passive: false })
window.oncontextmenu = window.onauxclick = (e) => {
  if (!vr && state !== 'menu') e.preventDefault()
}
window.onmousemove = (e) => {
  if (!vr && !pauseDialog.open && state !== 'menu' && document.pointerLockElement) {
    camera.rotation.y -= e.movementX * 0.002
    camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - e.movementY * 0.002, -1.45, 1.45)
  }
}

// Quest session setup
const supported = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)
// A desktop browser can support WebXR too. Only default to VR settings
// before entering a session when running in a headset browser.
const headsetBrowser = supported && /OculusBrowser|Quest|PicoBrowser|Wolvic/i.test(navigator.userAgent)
$('options').disabled = false
$('options').onclick = event => {
  const touchPlay = coarse.matches || event.pointerType === 'touch'
  settings.open(headsetBrowser ? 'vr' : touchPlay ? 'mobile' : 'desktop')
}
$('vr').disabled = !supported
$('vr').textContent = supported ? 'ENTER VR' : 'VR UNAVAILABLE'
if (!headsetBrowser && !coarse.matches) {
  if (!supported) $('status').textContent = 'For VR, open in Quest Browser over HTTPS or localhost.'
  $('layout').textContent = 'DESKTOP'
  $('controls').textContent =
    'WASD or Mouse 5/6  Move   /   Left click  Fire   /   Right click or Space  Jump   /   R  Reload   /   Wheel or Q  Swap   /   M  Pause   /   Esc  Menu'
}
if (coarse.matches && !headsetBrowser) {
  $('layout').textContent = 'MOBILE'
  $('controls').textContent = 'Drag left half to move  /  Swipe right half to aim  /  Tap to fire'
  $('status').textContent = ''
  $('vr').hidden = !supported
}
$('vr').onclick = async () => {
  try {
    enableAudio()
    const session = await navigator.xr.requestSession('immersive-vr', {
      requiredFeatures: ['local-floor'],
    })
    session.addEventListener(
      'end',
      () => {
        vr = false
        menu()
      },
      { once: true }
    )
    await renderer.xr.setSession(session)
    vr = true
    alignOnFirstView = true
    state = 'ready'
    clear()
    held = true
    hero.visible = false
    $('menu').hidden = true
  } catch (e) {
    $('status').textContent = e.message
  }
}

// Horizontal movement and cover
// Resolve X and Z separately so the player can slide along walls.
function inCover(p, r) {
  return arenas[arenaIndex].cover.some(([x, z]) => Math.abs(p.x - x) < 1.3 + r && Math.abs(p.z - z) < 1.3 + r)
}

function blocked(p, r) {
  return Math.max(Math.abs(p.x), Math.abs(p.z)) > 11.2 - r || inCover(p, r)
}

function slide(p, delta, r) {
  for (const axis of ['x', 'z']) {
    const prev = p[axis]
    p[axis] += delta[axis]
    const obstructed = p === head
      ? inCover(p,r) || gate.blocks(p) || walls.blocks(p,r) || basin.blocks(p,r) || skipper.blocks(p, r)
      : blocked(p,r)
    if (obstructed) p[axis] = prev
  }
}

// Aiming and hit detection
// Reuse the raycaster. Each query sets its own origin, direction and range.
const ray = new T.Raycaster(),
  barrel = new V(),
  direction = new V(),
  target = new V()
ray.camera = camera
ray.firstHitOnly = true
let wallDistance = 0

function movingHit(origin, dir, range, propsOnly = false) {
  ray.set(origin, dir)
  ray.far = range
  const hits = ray.intersectObjects(physics.vases)
  if (!propsOnly) ray.intersectObjects(enemies, true, hits)
  return hits.find((h) => h.object.isMesh)
}

const wallNormal = new V()
let wallBay
function traceWall(origin, dir, range) {
  ray.set(origin, dir)
  ray.far = range
  const hit = ray.intersectObject(level)[0]
  const panel = walls.trace(origin, dir, hit?.distance ?? range)
  const nearest = panel ?? hit
  if (Math.max(Math.abs(origin.x),Math.abs(origin.z)) < 11 && nearest) return nearest
  ray.far = nearest?.distance ?? range
  const surface = ray.intersectObjects(basin.surfaces, false)[0] ?? nearest
  if (!skipper.root.visible || skipper.seated) return surface
  ray.far = surface?.distance ?? range
  return ray.intersectObject(skipper.root)[0] ?? surface
}

function wallHit(origin, dir) {
  const hit = traceWall(origin, dir, 36)
  wallBay = hit?.bay
  if (wallBay) {
    wallNormal.copy(wallBay.normal)
    if (wallNormal.dot(dir) > 0) wallNormal.negate()
  }
  else if (hit) wallNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
  else wallNormal.set(0, 0, 0)
  return hit?.distance ?? 36
}

function wallImpact(bay, point, normal, hostile = false) {
  if (bay && !walls.strike(bay, point)) return
  enemyEffects.impact(point, normal, hostile)
  if (bay) sound(130, .24, .065)
}

const boltSpeed = 24
const relative = new V(), offset = new V()
// Sweep against the solid core and claws, ignoring the transparent glow.
// For a moving bolt, subtract the fireball's motion per meter of bolt travel.
function fireballHit(origin, dir, range, moving = false, speed = boltSpeed) {
  let nearest
  for (const shot of shots) {
    relative.copy(dir)
    if (moving) relative.addScaledVector(shot.userData.velocity, -1 / speed)
    offset.subVectors(shot.position, origin)
    const radius = shot.name === 'Blood Bloom' ? 0.32 : 0.27
    const a = relative.lengthSq()
    const b = offset.dot(relative)
    const c = offset.lengthSq() - radius * radius
    const discriminant = b * b - a * c
    if (discriminant < 0 || (b < 0 && c > 0)) continue
    const distance = Math.max(0, (b - Math.sqrt(discriminant)) / a)
    if (distance > range) continue
    range = distance
    nearest = { shot, distance }
  }
  return nearest
}

const viewOrigin = new V()
function aimPoint(origin) {
  wallDistance = wallHit(origin, direction)
  const hit = movingHit(origin, direction, wallDistance)
  const limit = hit?.distance ?? wallDistance
  const range = fireballHit(origin, direction, limit)?.distance ?? limit
  target.copy(origin).addScaledVector(direction, range)
}

// The dot marks the first surface along the aim ray. A moving target may
// leave the line of fire before the projectile reaches it.
function sight() {
  if (vr) aim.getWorldDirection(direction).negate()
  else camera.getWorldDirection(direction)
  if (skipper.seated) {
    // Converge on the pilot's sightline, then trace again from the real
    // muzzle. Cover and the mount's stops determine the final aiming dot.
    if (vr) aim.getWorldPosition(viewOrigin).add(drivingView.offset)
    aimPoint(vr ? viewOrigin : head)
    skipper.pointCorona(target, barrel, direction)
    aimPoint(barrel)
  } else {
    barrel.set(0, 0, launching ? -0.47 : -0.36).applyMatrix4(aim.matrixWorld)
    aimPoint(vr ? barrel : head)
    if (!vr) direction.subVectors(target, barrel).normalize()
  }
  viewOrigin.copy(head).add(drivingView.offset)
  const distance = viewOrigin.distanceTo(target)
  dot.visible = !vr || distance > 0.65
  dot.scale.setScalar(distance * (vr ? 0.0045 : 0.007))
  dot.position.copy(target).lerp(viewOrigin, 0.0075)
}

// Player projectiles
const { bolt: plasma, predator: orb, bloom: eye } = createProjectiles(halo)
const boltPool = []
const grenade = createGrenade(shells, halo)
const grenadePool = []

function launchGrenade() {
  const shot = grenadePool.pop() ?? grenade.clone()
  shot.grenade = true
  shot.velocity ??= new V()
  shot.travel ??= new V()
  // A long barrel can protrude through cover at point-blank range.
  const path = shot.travel.subVectors(barrel, head)
  const reach = path.length()
  path.normalize()
  shot.remaining = 3
  shot.position.copy(head)
  cool = grenadeInterval
  sound(112, 0.32, 0.14)
  if (sweepGrenade(shot, path, reach, Infinity)) {
    grenadePool.push(shot)
    return
  }
  shot.velocity.copy(direction).multiplyScalar(22)
  bolts.push(shot)
  scene.add(shot)
}

function advanceGrenade(shot, dt) {
  // Sweep the chord of this frame's arc, including half the gravity step.
  shot.travel.copy(shot.velocity)
  shot.travel.y -= 4.9 * dt
  shot.velocity.y -= 9.8 * dt
  const speed = shot.travel.length()
  const dir = shot.travel.normalize()
  shot.remaining -= dt
  shot.quaternion.setFromUnitVectors(back, dir)
  return sweepGrenade(shot, dir, speed * dt, speed)
}

function sweepGrenade(shot, dir, step, speed) {
  const wall = traceWall(shot.position, dir, step)
  const hit = movingHit(shot.position, dir, wall?.distance ?? step)
  const limit = hit?.distance ?? wall?.distance ?? step
  const intercept = fireballHit(shot.position, dir, limit, true, speed)
  shot.position.addScaledVector(dir, intercept?.distance ?? limit)
  shot.scale.setScalar(vr ? T.MathUtils.smoothstep(head.distanceTo(shot.position), 0.95, 1.8) : 1)
  if (!intercept && !hit && !wall && shot.remaining > 0) return false
  let direct
  if (intercept) interceptFireball(intercept, speed)
  else if (hit) {
    let obj = hit.object
    while (obj.parent !== scene) obj = obj.parent
    if (!physics.strike(obj, hit.point, dir)) direct = obj
    else if (obj.parent) scorches.mark(hit, hit.point, dir, obj)
  }
  sound(86, 0.62, 0.19)
  explode(shot.position, 10, 6, 'Grenade', direct)
  if (wall && !hit && !intercept) scorches.mark(wall, shot.position, dir)
  return true
}

function fire() {
  ammo--
  if (vr && !ammo) reloadHintTime = 2
  dryClickPending = ammo === 0
  if (launching) return launchGrenade()
  cool = shotInterval
  sound(290, 0.14)
  launchBolt()
}

function launchBolt() {
  const bolt = boltPool.pop() ?? plasma.clone()
  bolt.position.copy(barrel)
  bolt.distanceFlown = 0
  bolt.quaternion.setFromUnitVectors(back, direction)
  bolt.travel ??= new V()
  bolt.travel.copy(direction)
  // Static geometry is tested once. Only moving targets need per-frame checks.
  bolt.remaining = vr || skipper.seated ? wallDistance : wallHit(barrel, direction)
  bolt.bay = wallBay
  bolt.normal ??= new V()
  bolt.normal.copy(wallNormal)
  bolts.push(bolt)
  scene.add(bolt)
}
const back = new V(0, 0, -1)

// Use the gun's world-space direction from sight(), independent of head tilt.
// A desktop tap commits to the reload. VR requires holding the muzzle up.
function updateMagazine(dt, trigger, pressed, haptic, atHolster) {
  reloadHintTime = Math.max(0, reloadHintTime - dt)
  const raised = vr && !atHolster &&
    direction.y >= reloadAngle
  const reloading = vr
    ? raised && (!trigger || !ammo || reloadTime > 0)
    : reloadRequested || reloadTime > 0
  reloadRequested = false
  if (!raised || !trigger) raisedAfterReload = false
  if (!ammo && (pressed || (dryClickPending && cool <= 0))) {
    // The automatic empty sound after the final shot has no trigger click.
    if (vr && pressed) {
      reloadHintTime = 2
      vibrate(haptic, 'dryFire')
    }
    emptyClick()
    dryClickPending = false
  }

  if (reloading && ammo < capacity()) {
    if (!reloadTime) {
      mechanism(520, 160, 0.09)
      mechanism(180, 1300, 0.34, 0.055)
    }
    reloadTime += dt
    if (reloadTime >= reloadSeconds()) {
      reloadHintTime = 0
      ammo = capacity()
      reloadTime = 0
      raisedAfterReload = vr
      vibrate(haptic, 'reload')
      mechanism(1450, 260, 0.1)
      mechanism(720, 1440, 0.16, 0.06)
    }
    return false
  }
  reloadTime = 0
  if (raisedAfterReload || !trigger || !ammo) return false
  if (cool <= 0) {
    fire()
    vibrate(haptic, 'shot')
  }
  return true
}

function updateCorona(dt, trigger, haptic) {
  reloadRequested = false
  if (trigger && coronaCooldown <= 0) {
    launchBolt()
    coronaCooldown += coronaInterval
    vibrate(haptic, 'shot')
    mechanism(840, 135, 0.13)
    sound(185, 0.12)
  }
  flash.position.copy(barrel).addScaledVector(direction, vr ? 0.65 : 0.08)
  const strength = vr || reducedMotion.matches
    ? T.MathUtils.damp(flash.intensity, trigger ? 1.4 : 0, 12, dt)
    : Math.max(0, coronaCooldown - coronaInterval + 0.06) * 55
  flash.intensity = strength * T.MathUtils.smoothstep(head.distanceTo(flash.position), 0.65, 1)
  coronaFlare.visible = !vr && flash.intensity > 0.01
  coronaFlare.position.copy(barrel)
  coronaFlare.material.opacity = flash.intensity * 0.26
}

function interceptFireball(intercept, speed) {
  const { shot, distance } = intercept
  shot.position.addScaledVector(shot.userData.velocity, distance / speed)
  scene.remove(shot)
  shots.splice(shots.indexOf(shot), 1)
  const owner = enemies.includes(shot.owner) ? shot.owner : null
  enemyEffects.fireballBurst(shot.position, owner)
  sound(155, 0.45, 0.1)
  sound(920, 0.16, 0.04)
  // Other shots can outlive their shooter. Never score a second kill.
  if (owner) {
    const incoming = new V().subVectors(owner.position, shot.position).normalize()
    hitEnemy(owner, owner.userData.hp, owner.position.clone(), incoming)
  }
}

// Sweep the entire distance traveled this frame to catch thin targets.
// Iterate backwards so removing a spent bolt leaves the remaining indices valid.
function advanceBolts(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const bolt = bolts[i]
    if (bolt.grenade) {
      if (advanceGrenade(bolt, dt)) {
        scene.remove(bolt)
        bolts.splice(i, 1)
        grenadePool.push(bolt)
      }
      continue
    }
    const step = Math.min(bolt.remaining, dt * boltSpeed)
    const hit = movingHit(bolt.position, bolt.travel, step)
    const intercept = fireballHit(bolt.position, bolt.travel, hit?.distance ?? step, true)
    bolt.position.addScaledVector(bolt.travel, step)
    bolt.remaining -= step
    bolt.distanceFlown += step
    animateShot(bolt, dt)
    bolt.scale.setScalar(
      vr ? T.MathUtils.smoothstep(head.distanceTo(bolt.position), 0.95, 1.8) : 1
    )
    if (intercept) {
      interceptFireball(intercept, boltSpeed)
    } else if (hit) {
      let obj = hit.object
      while (obj.parent !== scene) obj = obj.parent
      if (!physics.strike(obj, hit.point, bolt.travel)) {
        hitEnemy(obj, 1, hit.point, bolt.travel)
      } else if (obj.parent) {
        enemyEffects.impact(hit.point, hit.face.normal.clone().transformDirection(hit.object.matrixWorld))
        sound(810, 0.16)
      }
    } else if (bolt.remaining <= 0 && bolt.normal.lengthSq()) {
      wallImpact(bolt.bay, bolt.position, bolt.normal)
    }
    if (intercept || hit || bolt.remaining <= 0) {
      scene.remove(bolt)
      bolts.splice(i, 1)
      boltPool.push(bolt)
    }
  }
}

function hitEnemy(enemy, amount, point, incoming) {
  sound(570, 0.08)
  enemy.userData.hp = Math.max(0, enemy.userData.hp - amount)
  if (!enemy.userData.hp) {
    sound(170, 0.35)
    kills++
    enemies.splice(enemies.indexOf(enemy), 1)
  }
  enemyEffects.hit(enemy, point, incoming)
}

// Resolve damage once at the vase's actual position, regardless of who fired.
function vaseBlast(origin) {
  // A low thump under the ceramic chimes.
  sound(185, 0.65, 0.12)
  sound(760, 0.2, 0.045)
  sound(1580, 0.33, 0.035)
  sound(2690, 0.48, 0.018)

  explode(origin, 2, enemyBlastRadius, 'Eclipse')
}

function explode(origin, strength, radius, effect, direct) {
  // Match the Havok player capsule center, including jump height.
  const playerCenter = new V(head.x, rig.position.y + 0.82, head.z)
  const loss = blastDamage(playerCenter.distanceTo(origin), 30)
  if (loss) hurt(loss, true)

  // A single burst can kill several monsters, removing them from this array.
  let hits = 0
  for (let i = enemies.length - 1; i >= 0; i--) {
    const enemy = enemies[i]
    const outward = enemy.position.clone().sub(origin)
    const amount = enemy === direct ? strength : blastDamage(outward.length(), strength, radius)
    if (!amount) continue
    hits++
    outward.normalize()
    const point = enemy.position.clone().addScaledVector(outward, -0.4)
    hitEnemy(enemy, amount, point, outward)
  }
  physics.pushVases(origin, radius)
  walls.blast(origin, radius)
  enemyEffects.blast(effect, origin, radius, basin.elevation(origin.x, origin.z))
  blastNotice = hits === 1 ? 'BLAST • 1 ENEMY HIT' : 'BLAST • ' + hits + ' ENEMIES HIT'
  blastUntil = performance.now() + 1800
}

// Enemy movement, attacks and damage
function hurt(n, blast = false) {
  if (prefs.god) return
  // Distinct vase explosions still count during the contact damage cooldown.
  if (damage > 0 && !blast) return
  hp = Math.max(0, hp - n)
  healthCue = 'hit'
  damage = 0.85
  sound(94, 0.25)
}

function combat(dt, t) {
  for (const e of enemies) {
    const d = e.userData
    e.position.y = 1.55 + 0.28 * Math.sin(t * 2 + d.phase)
    e.lookAt(head)
    enemyEffects.flinch(e, dt)
    if (d.heavy) {
      // Expose the core just before firing and close slowly after recoil.
      const fold = T.MathUtils.smoothstep(d.timer, 0.25, 1.35) *
        (1 - T.MathUtils.smoothstep(d.timer, 4.5, 5.65))
      foldBloom(e, fold)
    }
    const v = head.clone().sub(e.position),
      dist = v.length()
    if (dist < 1.15) hurt(6)
    if (dist > (d.heavy ? 6 : 2.6)) {
      v.y = 0
      v.normalize().multiplyScalar(dt * (d.heavy ? 0.46 : 0.68))
      const pos = e.position.clone()
      slide(e.position, v, 0.48)
      if (pos.distanceToSquared(e.position) < 1e-10)
        slide(e.position, v.applyAxisAngle(up, Math.PI / 2), 0.48)
    }
    e.shadowDisk.position.set(e.position.x, 0.023, e.position.z)
    if ((d.timer -= dt) <= 0) {
      const shot = (d.heavy ? eye : orb).clone()
      shot.owner = e
      shot.position.copy(e.position)
      shot.userData.velocity = head
        .clone()
        .sub(e.position)
        .setLength(d.heavy ? 3 : 2.35)
      // Local -Z follows the velocity, keeping the eye upright across aim angles.
      shot.lookAt(shot.position.clone().sub(shot.userData.velocity))
      scene.add(shot)
      shots.push(shot)
      d.timer = d.heavy ? 5.8 : 7.5
      sound(420, 0.22, 0.022)
    }
  }

  // Raycasts need the new enemy transforms before Three.js renders the frame.
  for (const e of enemies) e.updateMatrixWorld(true)
  advanceBolts(dt)

  // Enemy fireballs can hit a vase before reaching the player.
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]
    const velocity = s.userData.velocity
    s.age = (s.age ?? 0) + dt
    animateShot(s, dt, s.age)
    if (vr) s.scale.setScalar(T.MathUtils.smoothstep(head.distanceTo(s.position), .52, 1.15))
    if (s.name === 'Cinder') enemyEffects.cinders(s, dt)
    const travel = velocity.clone().normalize()
    const step = velocity.length() * dt
    const impact = movingHit(s.position, travel, step, true)
    // Shots aimed downhill can hit the arena floor before reaching a breach.
    const edge = Math.max(Math.abs(s.position.x), Math.abs(s.position.z))
    const wall = (edge + step >= 10 || s.position.y <= step) &&
      traceWall(s.position, travel, impact?.distance ?? step)
    if (wall) {
      s.position.addScaledVector(travel, wall.distance)
      const normal = wall.bay?.normal ?? wall.face.normal.clone().transformDirection(wall.object.matrixWorld)
      wallImpact(wall.bay, s.position, normal, true)
      scene.remove(s)
      shots.splice(i, 1)
      continue
    }
    if (impact) {
      let obj = impact.object
      while (obj.parent !== scene) obj = obj.parent
      physics.strike(obj, impact.point, velocity, 0.65)
      enemyEffects.impact(impact.point, velocity.clone().normalize().negate(), true)
      scene.remove(s)
      shots.splice(i, 1)
      continue
    }
    s.position.addScaledVector(s.userData.velocity, dt)
    const contact = s.position.distanceTo(head) < 0.49
    if (contact) hurt(7)
    const escaped = s.position.lengthSq() > 50*50
    if (contact || escaped || inCover(s.position, 0.1) || s.position.y < -6 || s.position.y > 18) {
      if (!contact && !escaped) enemyEffects.impact(s.position, travel.negate(), true)
      scene.remove(s)
      shots.splice(i, 1)
    }
  }
  if (hp <= 0) return finish(false)
  pickups(dt, t)
  // An empty arena during the countdown does not mean the wave was cleared.
  if (!waveAt && !enemies.length) {
    if (wave === 3) return finish(true)
    return queueWave()
  }
  showStats()
}

function updateHandheld(dt, t, controls, pressed) {
  const firing = updateMagazine(dt, controls.fire, pressed, controls.haptic, controls.atHolster)
  if (launching) breacher.animate(ammo, reloadTime / reloadSeconds(), cool, vr, reducedMotion.matches)
  else animateMarrow(dt, t, ammo, reloadTime / reloadSeconds(), Math.max(0, cool / shotInterval), vr, mobile, camera.aspect)
  if (vr) {
    flash.position.set(0, 0, -1.3).applyMatrix4(aim.matrixWorld)
    const distance = flash.position.distanceTo(head)
    const intensity = firing ? 3 * T.MathUtils.smoothstep(distance, 0.9, 1.35) : 0
    muzzle(T.MathUtils.damp(flash.intensity, intensity, 12, dt))
    gun.position.z = launching ? 0 : Math.max(0, cool) * 0.045
  } else {
    const interval = launching ? grenadeInterval : shotInterval
    muzzle(Math.max(0, 1 - (interval - cool) / 0.1) ** 2)
    gun.position.z = launching ? 0 : Math.max(0, cool) * 0.24
  }
}

// Per-frame input and movement
// Both control paths produce the same inputs and a local head pose.
function update(dt, t, frame) {
  let controls,
    local = camera.position.clone(),
    q = camera.quaternion.clone()
  if (vr) {
    const ref = renderer.xr.getReferenceSpace(),
      view = frame?.getViewerPose(ref)
    if (!view) {
      holster.reset()
      feedback.hide()
      pistolHud.hide()
      panel.visible = false
      physics.disablePistol()
      return
    }
    local.copy(view.transform.position)
    q.copy(view.transform.orientation)
    if (alignOnFirstView) {
      placeAtSpawn(local, q)
      alignOnFirstView = false
    }
    fps(t * 1000, prefs.fps, true, local, q)
    const pads = Array.from(frame.session.inputSources)
      .filter(s => s.gamepad && !s.hand && (s.handedness === 'left' || s.handedness === 'right'))
      .map(readController)
    const wasOpen = vrSettings.mesh.visible
    vrSettings.update(pads, local, q)
    if (vrSettings.mesh.visible) {
      holster.reset()
      if (!wasOpen) pausedAt = performance.now()
      panel.visible = aim.visible = dot.visible = false
      feedback.hide()
      pistolHud.hide()
      physics.disablePistol()
      muzzle(0)
      return
    }
    if (wasOpen) {
      shiftDeadlines()
      releaseTrigger = true
    }
    controls = vrControls(pads, prefs)
    const source = controls?.source
    const pose = source && frame.getPose(source.targetRaySpace, ref)
    // The crown is reserved for instructions and round results in VR.
    panel.visible = !pose || state !== 'playing'
    panel.quaternion.copy(q)
    // Bring the panel closer to avoid the floor while preserving angular size.
    panel.scale.setScalar(1.1 / 1.55)
    panel.position.set(0, -0.15, -1.1).applyQuaternion(q).add(local)
    aim.visible = !!pose
    if (!pose || state !== 'playing') {
      pistolHud.hide()
      feedback.hide()
    }
    if (!pose) {
      holster.reset()
      physics.disablePistol()
      reloadTime = 0
      muzzle(0)
      dot.visible = false
      ui('Connect ' + prefs.hand + ' controller  /  B or Y for settings')
      return
    }
    aim.position.copy(pose.transform.position)
    aim.quaternion.copy(pose.transform.orientation)
    if (!skipper.seated && unlocked && (state === 'playing' || state === 'exit')) {
      const grip = source.gripSpace && frame.getPose(source.gripSpace, ref)
      controls.atHolster = holster.sample(controls, local, q, grip?.transform.position ?? aim.position)
    } else holster.reset()
    if (controls.atHolster || releaseTrigger) {
      releaseTrigger = controls.fire
      controls.fire = false
    }
    if (state === 'ready') {
      const sticks = controls.dual ? 'Left moves  /  Right turns' : 'Stick moves  /  Grip turns'
      ui(sticks + '  /  Trigger starts  /  B or Y settings')
      if (controls.fire && !held) start(local, q)
      held = controls.fire
      return
    }
  } else if (mobile) {
    controls = touch.read()
    // Ease down both swipe and stick speed as the view narrows.
    const sensitivity = Math.sqrt(viewScale)
    camera.rotation.y -= (controls.yaw * 2.8 * dt + controls.swipeX) * sensitivity
    const pitch = (controls.pitch * 1.9 * dt + controls.swipeY) * sensitivity
    camera.rotation.x = T.MathUtils.clamp(camera.rotation.x - pitch, -1.45, 1.45)
    q.copy(camera.quaternion)
    if (controls.reload && state === 'playing') reloadRequested = true
  } else {
    const backward = keys.has('KeyS') || keys.has('Mouse3') || keys.has('Mouse6')
    const forwardHeld = keys.has('KeyW') || keys.has('Mouse4') || keys.has('Mouse5')
    controls = {
      x: +keys.has('KeyD') - keys.has('KeyA'),
      y: +backward - forwardHeld,
      grip: keys.has('ShiftLeft'),
      fire: mouse,
      jump: keys.has('Space') || keys.has('Mouse2'),
    }
  }
  pickupTime = Math.max(0, pickupTime - dt)
  const pickedUp = (state === 'playing' || state === 'exit') && breacher.nearby(head, t)
  if (pickedUp) {
    unlocked = true
    breacher.pickup.visible = false
    switchWeapon(true)
    blastNotice = 'BREACHER  ·  ' + (mobile ? 'SWIPE UP OR DOWN ON WEAPON' : 'WHEEL OR Q TO SWITCH')
    blastUntil = performance.now() + 3000
    sound(880, 0.4)
    if (vr) {
      pickupTime = 3
      vibrate(controls.haptic, 'reload')
    }
  } else if (controls.drawLauncher !== undefined || (controls.swap && !swapHeld)) {
    if (switchWeapon(controls.drawLauncher) && vr) vibrate(controls.haptic, 'reload')
  }
  swapHeld = vr && !!controls.swap
  if (waitForRelease) {
    waitForRelease = controls.fire
    controls.fire = false
  }
  head.copy(local).applyQuaternion(rig.quaternion).add(rig.position)
  const jump = controls.jump && !jumpHeld
  jumpHeld = controls.jump
  const switchView = skipper.seated && state !== 'over' &&
    (vr ? controls.squeeze && jump : mobile ? controls.view : viewRequested)
  const interact = (vr || mobile) ? jump && !switchView : rideRequested
  rideRequested = false
  const toggle = interact && state !== 'over' && !height && (skipper.seated || skipper.nearby(head))
  if (toggle) {
    if (!vr && !skipper.seated) {
      camera.rotation.x = -0.07
      q.copy(camera.quaternion)
    }
    skipper.toggle(head, rig, local, q)
    reloadTime = reloadHintTime = pickupTime = 0
    dryClickPending = raisedAfterReload = reloadRequested = false
    waitForRelease = controls.fire
    controls.fire = false
    muzzle(0)
  }
  if (toggle || switchView || pickedUp) selectDrivingView(switchView)
  aim.visible = !skipper.seated
  if (!vr) {
    if (drivingView.active) {
      camera.rotation.x = T.MathUtils.clamp(camera.rotation.x, -1.15, 0.19)
      q.copy(camera.quaternion)
    }
    const offsetX = mobile ? Math.min(0.225, camera.aspect * 0.19) : 0.225
    // Keep the gun in the lower right without pushing the muzzle too far
    // forward at narrow FOVs or bringing it up to the eye at wide ones.
    const depth = T.MathUtils.clamp(0.425 / viewScale, 0.36, 0.58)
    const framing = viewScale * depth / 0.425
    if (launching) {
      const x = Math.min(0.278, camera.aspect * 0.2)
      aim.position.set(x * framing, -0.126 * framing, -depth * 1.2)
    } else aim.position.set(offsetX * framing, -0.175 * framing, -depth)
    aim.position.applyQuaternion(q).add(local)
    aim.quaternion
      .copy(q)
      .multiply(new T.Quaternion().setFromEuler(launching
        ? new T.Euler(0.115, Math.min(0.39, camera.aspect * 0.28) * framing, -0.18, 'YXZ')
        : new T.Euler(0.12, 0.12, 0)))
  }

  // Require a fresh trigger press so holding fire cannot restart a finished run.
  const pressed = controls.fire && !held
  held = controls.fire
  if (state === 'over' && pressed && performance.now() >= retryAt) {
    start(vr ? local : undefined, q, hp > 0 ? 0 : arenaIndex, hp <= 0)
    return
  }

  // Use normalized stick travel for the throttle and steering.
  const { side, advance, turn } = motion(controls, skipper.seated ? 1 : undefined)
  const stopped = skipper.seated && state === 'over'
  if (!stopped)
    rig.rotation.y += vr ? turnVr(controls.turnAxis, prefs.turn, dt) : turn * dt
  if (skipper.seated) {
    skipper.drive(stopped ? 0 : dt, advance, stopped ? 0 : side, rig, local, head)
  } else {
    if (jump && !toggle && height === 0) lift = 4.2
    height = Math.max(0, height + lift * dt - 6 * dt * dt)
    lift = height > 0 ? lift - 12 * dt : 0
    const forward = new V(0, 0, -1).applyQuaternion(q).applyQuaternion(rig.quaternion)
    forward.y = 0
    forward.normalize()
    const delta = new V().crossVectors(forward, up).multiplyScalar(side).addScaledVector(forward, advance)
    slide(head, delta.multiplyScalar(dt), 0.28)
    head.y = local.y + basin.elevation(head.x, head.z) + height
  }
  skipper.prompt(state !== 'over' && (skipper.seated || skipper.nearby(head)), vr, mobile, drivingView.active)
  const offset = local.clone().applyQuaternion(rig.quaternion)
  rig.position.copy(head).sub(offset)
  rig.updateMatrixWorld(true)
  drivingView.update(skipper.seat, dt, vr, q)
  physics.step(dt, t, head, rig.position.y, !skipper.seated)

  // Keep movement and Havok active after the match, but stop combat.
  if (state === 'exit' && gate.update(dt, head, reducedMotion.matches)) {
    start(vr ? local : undefined, q, 1, true)
    return
  }
  if (state === 'over' || state === 'exit') {
    if (launching) breacher.animate(ammo, 0, 0, vr, true)
    else animateMarrow(dt, t, ammo, 0, 0, vr)
    ui(result, hp > 0 ? 'win' : 'loss')
    return
  }
  sight()
  // Only delay spawning. Weapons and projectiles stay active between waves.
  if (waveAt && performance.now() >= waveAt) {
    spawn()
    // Newly added meshes need world transforms before the first raycast.
    for (const enemy of enemies) enemy.updateMatrixWorld(true)
  }

  // Weapon cooldown, recoil and damage feedback
  cool -= dt
  stowedCooldown = Math.max(0, stowedCooldown - dt)
  damage = Math.max(0, damage - dt)
  // Carry fractional frame time between pulses during continuous fire.
  coronaCooldown = coronaCooldown > 0 ? coronaCooldown - dt : 0
  if (skipper.seated) updateCorona(dt, controls.fire, controls.haptic)
  else updateHandheld(dt, t, controls, pressed)
  combat(dt, t)
  // Use the current controller even for blast damage and the final hit.
  if (healthCue) {
    vibrate(controls.haptic, healthCue)
    healthCue = null
  }
  if (vr && state === 'playing') {
    pistolHud.update(aim, local, hp, wave, kills, prefs.hand)
    feedback.update(local, q, {
      dt, audio, pickupTime, haptic: controls.haptic, hp, damage, healTime, gained,
      reloadHintTime: reloadTime ? 0 : reloadHintTime,
      wave, waveAt, reduced: reducedMotion.matches
    })
  } else {
    pistolHud.hide()
    feedback.hide()
  }
}

// Render loop
// Cap the simulation step after slow frames. Shadows update on a separate
// schedule to limit the cost of rendering the arena in VR.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let last = 0,
  nextShadow = 0
renderer.setAnimationLoop((ms, frame) => {
  if (pauseDialog.open) return
  const t = (ms - pausedMs) * 0.001,
    dt = Math.min(0.05, Math.max(0, t - last))
  last = t
  sparks.position.y = ((t * 0.45) % 10) - 5
  const pulse = 0.5 + 0.36 * Math.sin(t * 2.7) + 0.14 * Math.sin(t * 8)
  const exiting = state === 'exit'
  furnace.intensity = exiting ? 65 : 12 + 10 * pulse
  riftGlow.material.opacity = 0.14 + 0.1 * pulse

  if (t >= nextShadow) {
    renderer.shadowMap.needsUpdate = true
    nextShadow = t + (vr ? 1 / 24 : 1 / 40)
  }
  if (state === 'menu') {
    const narrow = camera.aspect <= 1.2
    const idle = reducedMotion.matches ? 0 : t
    camera.rotation.y = narrow ? 0 : 0.19
    hero.position.x = narrow ? 0 : 6 * Math.tan(Math.atan(0.235 * camera.aspect) - camera.rotation.y)
    hero.position.y = (narrow ? 4.45 : 2.2) + Math.sin(idle * 1.6) * 0.12
    hero.scale.setScalar(narrow ? 0.94 : Math.min(1.86, camera.aspect * 1.1))
    hero.rotation.y = (narrow ? 0 : -0.42) + 0.1 * Math.sin(idle)
    foldBloom(hero, 0.14 * (1 + Math.sin(idle * 1.15)))
  } else update(dt, t, frame)
  // Finish the final enemy's animation even during a countdown or victory.
  if (state !== 'menu' && !vrSettings.mesh.visible) {
    enemyEffects.update(dt, head, bolts, shots, vr)
    walls.update(dt)
    scorches.update(dt)
  }
  if (!vr) fps(ms, prefs.fps && state !== 'menu', false)
  $('hit').style.opacity = vr ? 0 : Math.min(0.8, damage)
  drivingView.render(renderer, scene, vr)
})
