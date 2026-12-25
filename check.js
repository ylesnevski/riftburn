import { chromium } from 'playwright-core'
import { motion, readRight, vibrate } from './input.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSites, collect } from './balance.js'

// Gameplay cues take priority when heartbeat pulses fall on the same frame.
const taps = []
const actuator = { pulse: (power, ms) => taps.push(ms) }
for (const cue of ['reload', 'heartbeat', 'shot', 'echo', 'hit', 'heartbeat', 'heal', 'echo'])
  await vibrate(actuator, cue)
assert.deepEqual(taps, [115, 35, 65, 180])
await vibrate(undefined, 'shot')
await vibrate({ pulse: () => Promise.reject(new Error('disconnected')) }, 'reload')

// Check the largest wave across a grid of player positions.
for (let x = -11; x <= 11; x += 0.25)
  for (let z = -11; z <= 11; z += 0.25) {
    for (const index of [0, 1]) {
      const sites = spawnSites({ x, z }, 3, index)
      assert.equal(sites.length, 7)
      assert(sites.every(([a, b]) => Math.hypot(a - x, b - z) >= 9))
    }
  }

// Range, full health, single use and the health cap.
const kit = { x: 1, z: 1, used: false }
assert.equal(collect(kit, { x: 5, z: 1 }, 20), 20)
assert.equal(collect(kit, kit, 100), 100)
assert.equal(collect(kit, kit, 20), 60)
assert.equal(collect(kit, kit, 60), 60)
kit.used = false
assert.equal(collect(kit, kit, 82), 100)

// Read the JSON chunk of each binary glTF to check its embedded materials.
for (const name of ['Kiln', 'Volt', 'Imp', 'Warden', 'Aid', 'Vase']) {
  const glb = readFileSync('assets/' + name + '.glb')
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
  let mapped = 0
  for (const { attributes, material } of doc.meshes.flatMap((mesh) => mesh.primitives)) {
    const m = doc.materials[material]
    const enemy = name === 'Imp' || name === 'Warden'
    if (!enemy && (m.emissiveFactor?.some((v) => v > 0) || ['Enamel', 'Glaze'].includes(m.name))) continue
    for (const key of ['TEXCOORD_0', 'TANGENT', 'NORMAL'])
      assert(key in attributes, name + ' missing ' + key)
    const maps = [m.pbrMetallicRoughness.baseColorTexture, m.normalTexture]
    if (enemy) maps.push(m.emissiveTexture)
    for (const map of maps) {
      assert(
        map && doc.images[doc.textures[map.index].source].bufferView !== undefined,
        m.name + ' missing embedded texture'
      )
    }
    mapped++
  }
  assert(mapped > 0)
  console.log(name, mapped, 'textured surfaces')
}

// Simulate the right Touch controller, including the A and B button mapping.
const source = {
  profiles: ['oculus-touch-v3', 'oculus-touch'],
  handedness: 'right',
  gamepad: {
    buttons: Array.from({ length: 7 }, () => ({ pressed: false, touched: false, value: 0 })),
    axes: [0, 0, 1, -1],
  },
}
console.log(readRight(source))
assert(motion(readRight(source)).side > 0)
source.gamepad.buttons[1].value = 1
source.gamepad.buttons[0].value = 1
const c = readRight(source)
assert(c.fire && c.grip && motion(c).side === 0 && motion(c).turn < 0 && motion(c).advance > 0)
assert.equal(c.jump, false)
source.gamepad.buttons[5] = { pressed: true, touched: true, value: 1 }
assert.equal(readRight(source).jump, false)
source.gamepad.buttons[5] = { pressed: false, touched: false, value: 0 }
source.gamepad.buttons[4] = { pressed: true, touched: true, value: 1 }
assert.equal(readRight(source).jump, true)

// Smoke-test the production build in Chrome.
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 4173 } })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  let havokLoaded = false
  page.on('response', (r) => {
    if (r.url().includes('HavokPhysics') && r.ok()) havokLoaded = true
  })
  page.on('pageerror', (e) => console.error(e))
  page.on('response', (r) => {
    if (r.status() >= 400) console.error(r.url())
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text(), m.location())
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#play:enabled', { timeout: 10000 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'menu.png' })
  await page.click('#play')
  await page.waitForFunction(() =>
    document.querySelector('#stats').textContent.includes('STARTS IN 5s')
  )
  await page.waitForFunction(
    () => document.querySelector('#stats').textContent.includes('KILLS 0'),
    null,
    { timeout: 10000 }
  )
  await page.screenshot({ path: 'arena.png' })
  assert(havokLoaded, 'Havok WebAssembly was not served')
  await page.mouse.down()
  await page.screenshot({ path: 'shooting.png' })
  await page.waitForTimeout(2200)
  await page.waitForFunction(
    () => document.querySelector('#stats').textContent.includes('KILLS 1'),
    null,
    { timeout: 5000 }
  )
  console.log(await page.locator('#stats').innerText())
} finally {
  await browser.close()
  await server.close()
}
