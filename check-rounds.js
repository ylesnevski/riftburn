// Append state checks only to the in-memory test server, never the shipped game.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

async function exerciseRounds() {
  const check = (condition, message) => {
    if (!condition) throw Error(message)
  }

  function tick() {
    update(0.04, 1)
  }

  function begin(w) {
    check(wave === w && label.includes('STARTS IN 5s') && !enemies.length, 'countdown ' + w)
    waveAt = performance.now() + 2200
    tick()
    check(label.includes('STARTS IN 3s') && !enemies.length, 'early spawn')
    waveAt = performance.now() - 1
    tick()
    check(enemies.length === 2 * w + 1, 'enemy count ' + w)
  }

  function walk() {
    const before = rig.position.clone()
    keys.add('KeyW')
    tick()
    keys.clear()
    check(state === 'over' && rig.position.distanceTo(before) > 0.1, 'walking after match')
  }

  // Starting off-center and facing sideways must still put the logo ahead.
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.73]) {
    const local = new V(0.8, 1.53, -0.45)
    const q = new T.Quaternion().setFromEuler(new T.Euler(0.2, yaw, -0.1, 'YXZ'))
    placeAtSpawn(local, q)
    const eye = local.clone().applyQuaternion(rig.quaternion).add(rig.position)
    const gaze = new V(0, 0, -1).applyQuaternion(q).applyQuaternion(rig.quaternion)
    check(eye.distanceTo(new V(0, 1.53, 7)) < 1e-6, 'VR spawn position')
    check(Math.abs(gaze.x) < 1e-6 && gaze.z < 0, 'VR spawn facing logo')
    check(Math.abs(gaze.y - Math.sin(0.2)) < 1e-6, 'preserve headset pitch')
  }

  // Exercise a run without waiting for real-time countdowns.
  start()
  begin(1)
  mouse = true
  tick()
  mouse = false
  const first = enemies[0]
  check(dot.visible && dot.position.distanceTo(first.position) < 1, 'dot on target')
  check(bolts.length === 1 && first.userData.hp === 2, 'damage before impact')
  const distance = bolts[0].position.distanceTo(barrel)
  check(Math.abs(distance - 0.96) < 0.01, 'projectile speed')
  for (let i = 0; i < 18; i++) tick()
  check(!bolts.length && first.userData.hp === 1, 'projectile damage')
  check(first.userData.flinch > 0, 'hit reaction')
  enemyEffects.update(0.04, head)
  const spray = scene.children.find((child) => child.isInstancedMesh && child.instanceColor)
  check(spray?.visible && spray.count > 0, 'red splash')
  mouse = true
  tick()
  mouse = false
  for (let i = 0; i < 18; i++) tick()
  check(kills === 1 && !enemies.includes(first) && first.parent === scene, 'defeat before fade')
  const shell = first.getObjectByProperty('isMesh', true)
  const live = enemies[0].getObjectByProperty('isMesh', true)
  for (let i = 0; i < 16; i++) enemyEffects.update(0.04, head)
  check(shell.material.opacity > 0 && shell.material.opacity < 1, 'gradual fade')
  check(live.material.opacity === 1, 'other enemies stay opaque')
  for (let i = 0; i < 14; i++) enemyEffects.update(0.04, head)
  check(!first.parent && !first.shadowDisk.parent && !spray.visible, 'effect cleanup')
  rig.position.set(5, 0, 8)
  mouse = true
  tick()
  mouse = false
  check(bolts.length === 1 && bolts[0].remaining < 2, 'column in path')
  for (let i = 0; i < 4; i++) tick()
  check(bolts.length === 0, 'projectile passed through column')
  keys.add('Space')
  tick()
  check(rig.position.y > 0 && head.y > 1.65, 'jump lift')
  for (let i = 0; i < 24; i++) tick()
  check(rig.position.y === 0 && head.y === 1.65, 'land without auto-jump')
  keys.clear()
  tick()

  // A consumed kit stays gone across waves and returns on a fresh run.
  const k = kits[0]
  rig.position.set(k.x, 0, k.z)
  hp = 36
  tick()
  check(hp === 76 && k.used && !k.group.parent, 'pickup removal')
  pickups(25, 26)
  check(!k.group.parent && hp === 76, 'kit reappeared')
  clear()
  tick()
  const deadline = waveAt
  mouse = true
  for (let i = 0; i < 5; i++) tick()
  mouse = false
  check(bolts.length === 2 && waveAt === deadline && !enemies.length, 'fire between waves')
  begin(2)
  check(!k.group.parent, 'kit returned between waves')
  // The last Warden should finish tumbling while the next wave counts down.
  const lastWarden = enemies[0]
  for (const other of enemies.splice(1)) scene.remove(other, other.shadowDisk)
  lastWarden.position.set(k.x, 1.65, k.z - 3)
  lastWarden.userData.hp = 1
  mouse = true
  tick()
  mouse = false
  for (let i = 0; i < 4; i++) tick()
  check(wave === 3 && waveAt && lastWarden.parent === scene, 'last kill during countdown')
  for (let i = 0; i < 30; i++) enemyEffects.update(0.04, head)
  check(!lastWarden.parent && !lastWarden.shadowDisk.parent, 'last kill cleanup')
  begin(3)
  clear()
  tick()
  check(label.includes('RIFT SEALED'), 'victory')
  walk()
  retryAt = 0
  mouse = true
  tick()
  mouse = false
  check(k.group.parent === scene && !k.used, 'kit did not reset')
  begin(1)
  hp = 0
  tick()
  check(label.includes('YOU FELL') && !enemies.length && !shots.length, 'defeat')
  walk()
  // Drive the real IWSDK worker, allowing its asynchronous exchanges to finish.
  renderer.setAnimationLoop(null)
  start()
  const settle = async (steps) => {
    for (let i = 0; i < steps; i++) {
      physics.step(1 / 60, i / 60, head, height)
      await new Promise((resolve) => setTimeout(resolve, 8))
    }
  }
  await settle(80)
  const vase = physics.vases[0],
    home = vase.position.clone()
  check(home.y > 0.49 && home.y < 0.56, 'Havok floor contact ' + home.y)
  camera.lookAt(home.clone().add(new V(0, 0.15, 0)))
  mouse = true
  tick()
  mouse = false
  for (let i = 0; i < 6; i++) tick()
  check(waveAt && !enemies.length && label.includes('STARTS IN'), 'fire before wave one')
  check(!bolts.length && kills === 0, 'vase should absorb the bolt')
  await settle(35)
  check(vase.position.distanceTo(home) > 0.35, 'bolt did not move vase')
  check(Math.abs(vase.quaternion.w) < 0.97, 'vase did not rotate')
  await settle(160)
  check(vase.position.y > 0.25 && vase.position.y < 0.6, 'vase did not settle on floor')
  start()
  await settle(30)
  check(vase.position.distanceTo(home) < 0.05, 'vase reset')
  begin(1)

  // Check that an incoming enemy projectile can also push a vase.
  const fireball = orb.clone()
  fireball.position.copy(home).z -= 0.75
  fireball.userData.velocity = new V(0, 0, 3)
  shots.push(fireball)
  scene.add(fireball)
  for (let i = 0; i < 6; i++) tick()
  check(!shots.length, 'vase should intercept enemy fire')
  await settle(35)
  check(vase.position.distanceTo(home) > 0.15, 'enemy impact did not move vase')
  window.roundsPassed = true
}

// Inject the checks into the game module so they can inspect local state.
const server = await createServer({
  server: { host: '127.0.0.1', port: 5193 },
  plugins: [
    {
      name: 'test-rounds',
      transform(code, id) {
        if (id.endsWith('/game.js')) return code + '\n;(' + exerciseRounds.toString() + ')()'
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.roundsPassed, null, { timeout: 15000 })
  assert(await page.evaluate(() => window.roundsPassed))
  console.log(
    'Havok impact, rotation, landing, reset, aim, projectiles, cover, jump, countdowns, kits and post-match movement passed'
  )
} finally {
  await browser.close()
  await server.close()
}
