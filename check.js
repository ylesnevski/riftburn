import { chromium } from 'playwright-core'
import { motion, readController, vrControls, createTurn, vibrate } from './input.js'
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
for (const name of ['Kiln', 'Volt', 'Breacher', 'Grenades', 'Imp', 'Warden', 'Aid', 'Vase', 'Skipper', 'Corona']) {
  const glb = readFileSync('assets/' + name + '.glb')
  const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
  if (name === 'Corona') {
    let node = doc.nodes.find(n => n.name === 'CoronaClamp')
    for (const part of ['CoronaYaw', 'CoronaBarrel', 'CoronaMuzzle']) {
      node = node.children.map(i => doc.nodes[i]).find(n => n.name === part)
      assert(node, 'Missing ' + part)
    }
    assert(node.translation[2] < -0.8 && doc.materials.some(m => m.name === 'Corona plasma'))
  }
  const pilotMeshes = new Set()
  if (name === 'Skipper') {
    const driver = doc.nodes.find(n => n.name === 'Driver')
    const chip = driver.children.map(i => doc.nodes[i]).find(n => n.name === 'VesperCPU')
    assert(driver.mesh !== undefined && chip?.mesh !== undefined, 'Vesper with attached processor')
    pilotMeshes.add(doc.meshes[driver.mesh])
    pilotMeshes.add(doc.meshes[chip.mesh])
    assert(doc.meshes[chip.mesh].primitives.some(p => doc.materials[p.material].name === 'Vesper signal'),
      'illuminated processor core')
    assert(doc.nodes.some(n => n.name === 'Saddle'), 'independent Skipper seat')
    for (const corner of ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight']) {
      const hub = doc.nodes.find(n => n.name === corner)
      const parts = hub.children.map(index => doc.nodes[index].name)
      assert(parts.includes(corner + 'Tire') && parts.includes(corner + 'Fender'))
      assert(hub.translation[1] > 0 && (hub.translation[2] < 0) === corner.startsWith('Front'))
    }
    for (const mesh of doc.meshes)
      assert(mesh.primitives.every(p => 'COLOR_0' in p.attributes), 'Skipper missing baked paint')
  }
  if (name === 'Grenades') assert.deepEqual(doc.nodes.map(node => node.name), ['Reliquary'])
  if (name === 'Breacher') {
    for (const hand of ['Support', 'TriggerHand']) {
      const node = doc.nodes.find(n => n.name === hand)
      const parts = doc.meshes[node.mesh].primitives
      assert.deepEqual(parts.map(p => doc.materials[p.material].name).sort(),
        ['Breacher_Cuff', 'Breacher_Leather', 'Breacher_Skin'])
      assert(parts.every(p => 'COLOR_0' in p.attributes), hand + ' missing baked shading')
    }
  }
  let mapped = 0
  for (const { attributes, material } of doc.meshes.filter(mesh => !pilotMeshes.has(mesh)).flatMap(mesh => mesh.primitives)) {
    const m = doc.materials[material]
    if (name === 'Corona') assert('COLOR_0' in attributes, 'Corona missing baked paint')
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
source.gamepad.buttons[3].pressed = true
assert.equal(readController(source).swap, true)
source.gamepad.buttons[3].pressed = false
assert(motion(readController(source)).side > 0)
source.gamepad.buttons[1].value = 1
source.gamepad.buttons[0].value = 1
const c = readController(source)
assert(c.fire && c.grip && motion(c).side === 0 && motion(c).turn < 0 && motion(c).advance > 0)
assert.equal(c.jump, false)
source.gamepad.buttons[5] = { pressed: true, touched: true, value: 1 }
assert.equal(readController(source).jump, false)
source.gamepad.buttons[5] = { pressed: false, touched: false, value: 0 }
source.gamepad.buttons[4] = { pressed: true, touched: true, value: 1 }
assert.equal(readController(source).jump, true)
const right = readController(source)
const left = { ...right, source: { handedness: 'left' }, x: -0.5, y: 0.25, fire: false, grip: false }
const dual = vrControls([left, right], { hands: 2, hand: 'left' })
assert(dual.source === left.source && dual.x === left.x && dual.turnAxis === right.x && !dual.fire)
const single = vrControls([left, right], { hands: 1, hand: 'right' })
assert(single.grip && single.fire && single.turnAxis === right.x && !motion(single).side)
assert.equal(vrControls([left], { hands: 2, hand: 'right' }), undefined)
const turn = createTurn()
assert.equal(turn(1, 'snap', 0.01), -Math.PI / 6)
assert.equal(turn(1, 'snap', 0.01), 0)
turn(0, 'snap', 0.01)
assert.equal(turn(-1, 'snap', 0.01), Math.PI / 6)
assert.equal(turn(1, 'smooth', 0.02), -1.65 * 0.02)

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
  await page.click('a[href="./explorer/"]')
  await page.waitForFunction(() => document.getElementById('status')?.textContent.includes('0/3'))
  assert(await page.isVisible('#card'))
  await page.click('#start')
  await page.waitForFunction(() => document.fullscreenElement && document.pointerLockElement)
  const weaponIs = text => page.waitForFunction(value =>
    document.getElementById('weapon').textContent.includes(value), text, { timeout: 5000 })
  await weaponIs('Corona')
  await page.keyboard.press('e')
  await weaponIs('Marrow · 12/12')
  await page.mouse.down()
  await page.mouse.up()
  await weaponIs('11/12')
  await page.keyboard.press('2')
  await weaponIs('Breacher · 6/6')
  await page.mouse.down()
  await page.mouse.up()
  await weaponIs('5/6')
  await page.keyboard.press('e')
  await weaponIs('Corona')
  await page.keyboard.press('e')
  await weaponIs('Breacher · 5/6')
  await page.keyboard.press('q')
  await weaponIs('11/12')
  await page.keyboard.press('r')
  await weaponIs('Reloading')
  await weaponIs('12/12')
  await page.keyboard.press('e')
  await weaponIs('Corona')
  await page.keyboard.down('w')
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('1/3'))
  await page.keyboard.press('m')
  assert.equal(await page.locator('#records .done').count(), 1)
  await page.keyboard.up('w')
  await page.waitForFunction(() => !document.pointerLockElement)
  await page.click('#resume')
  await page.waitForFunction(() => document.pointerLockElement)
  await page.keyboard.press('m')
  await page.click('#reset')
  assert.match(await page.innerText('#status'), /0\/3/)
  assert(await page.isVisible('#card'))
  await page.click('#card a')
  await page.click('a[href="./riftburn/"]')
  await page.waitForSelector('#play:enabled', { timeout: 10000 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'menu.png' })
  async function checkScreenSettings(browserPage, platform) {
    const dialog = browserPage.locator('#settings')
    assert.equal(await dialog.locator('input[type="range"]:visible').count(), 1)
    assert(await dialog.locator('#' + platform + 'Fov').isVisible())
    assert.equal(await dialog.locator('.choice:visible').count(), 2)
    assert(await dialog.locator('#mapping').isHidden())
    assert(!/VR controls|Gun hand|Turning/.test(await dialog.innerText()))
  }
  await page.click('#options')
  await checkScreenSettings(page, 'desktop')
  assert.equal(await page.inputValue('#desktopFov'), '72')
  assert.equal(await page.inputValue('#mobileFov'), '56')
  await page.fill('#desktopFov', '68')
  assert.equal(await page.locator('output[for="desktopFov"]').innerText(), '68°')
  await page.locator('input[name="fps"] + span').last().click()
  await page.click('#done')
  await page.reload()
  await page.waitForSelector('#play:enabled')
  await page.click('#play')
  await page.waitForFunction(() => document.fullscreenElement && document.pointerLockElement)
  assert(await page.isHidden('#touch'))
  await page.waitForFunction(() => /[0-9]+ FPS/.test(document.querySelector('#fps').textContent))
  await page.waitForFunction(() =>
    document.querySelector('#stats').textContent.includes('STARTS IN 5s')
  )
  await page.keyboard.press('m')
  await page.waitForSelector('#pause:visible')
  await page.waitForFunction(() => !document.pointerLockElement)
  const countdown = await page.locator('#stats').innerText()
  await page.click('#pauseOptions')
  await checkScreenSettings(page, 'desktop')
  assert.equal(await page.inputValue('#desktopFov'), '68')
  await page.fill('#desktopFov', '72')
  assert.equal(await page.inputValue('#mobileFov'), '56')
  await page.locator('input[name="fps"] + span').first().click()
  await page.waitForTimeout(1200)
  await page.click('#done')
  assert(await page.isVisible('#pause'))
  assert.equal(await page.locator('#stats').innerText(), countdown)
  await page.click('#resume')
  await page.waitForFunction(() => document.pointerLockElement)
  assert(await page.isHidden('#fps'))
  assert.match(await page.locator('#stats').innerText(), /AMMO 12\/12/)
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
  await page.mouse.up()
  await page.keyboard.press('m')
  await page.waitForFunction(() => !document.pointerLockElement)
  await page.keyboard.press('m')
  await page.waitForFunction(() => document.pointerLockElement)
  await page.keyboard.press('m')
  await page.click('#quit')
  await page.waitForSelector('#menu:visible')
  await page.close()

  const phone = await browser.newPage({
    isMobile: true, hasTouch: true, viewport: { width: 844, height: 390 }
  })
  await phone.goto(server.resolvedUrls.local[0])
  await phone.tap('.survey')
  await phone.tap('#start')
  await phone.waitForSelector('#move:visible')
  await phone.tap('#view')
  const exitButton = await phone.locator('#interact').boundingBox()
  const surveyTouch = await phone.context().newCDPSession(phone)
  await surveyTouch.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{
      x: exitButton.x + exitButton.width / 2, y: exitButton.y + exitButton.height / 2,
    }],
  })
  await phone.waitForSelector('#swap:visible')
  await phone.waitForTimeout(300)
  assert(await phone.isVisible('#swap'), 'holding Exit must not reboard')
  await surveyTouch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await phone.tap('#swap:visible')
  await phone.waitForFunction(() => document.getElementById('weapon').textContent.includes('Breacher'))
  await phone.tap('#fire')
  await phone.waitForFunction(() => document.getElementById('weapon').textContent.includes('5/6'))
  await phone.tap('#interact')
  await phone.waitForSelector('#view:visible')
  await phone.tap('#pause')
  await phone.tap('#resume')
  await phone.tap('header a')
  await phone.tap('.rift')
  await phone.tap('#options:enabled')
  await checkScreenSettings(phone, 'mobile')
  await phone.locator('input[name="god"] + span').last().tap()
  await phone.tap('#done')
  // Headless Chrome can't rotate a device. Verify the request and its
  // ordering while still exercising the browser's real fullscreen API.
  await phone.evaluate(() => {
    screen.orientation.lock = async mode => {
      window.mobileLock = [mode, !!document.fullscreenElement]
    }
    screen.orientation.unlock = () => { window.mobileLock = null }
  })
  await phone.tap('#play:enabled')
  await phone.waitForFunction(() => window.mobileLock)
  assert.deepEqual(await phone.evaluate(() => window.mobileLock), ['landscape', true])
  assert(await phone.isVisible('#touch'))
  assert(await phone.evaluate(() => !document.pointerLockElement))
  const session = await phone.context().newCDPSession(phone)
  const gesture = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints })
  const center = async (selector, id) => {
    const box = await phone.locator(selector).boundingBox()
    return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  const move = await center('#move', 1)
  const look = await center('#look', 2)
  const fire = await center('#fire', 3)
  // Drag on bare play space with both thumbs, outside all controls.
  const left = { id: 1, x: 255, y: 190 }
  const right = { id: 2, x: 540, y: 190 }
  await gesture('touchStart', left, right)
  await gesture('touchMove', { ...left, y: 140 }, { ...right, x: 620 })
  await phone.waitForFunction(() => [...document.querySelectorAll('.stick span')].every(el => el.style.transform))
  assert.equal(await phone.locator('#touch .stick.pressed').count(), 2)
  await gesture('touchEnd')
  await phone.waitForTimeout(200)
  assert.match(await phone.locator('#stats').innerText(), /AMMO 12\/12/)
  await gesture('touchStart', move, look)
  move.y -= 32
  look.x += 28
  await gesture('touchMove', move, look)
  await phone.waitForFunction(() => [...document.querySelectorAll('.stick span')].every(el => el.style.transform))
  await gesture('touchStart', move, look, fire)
  const ammoIs = count => phone.waitForFunction(n => document.querySelector('#stats').textContent.includes('AMMO ' + n + '/12'), count, { timeout: 5000 })
  await ammoIs(0)
  await gesture('touchEnd')
  assert.equal(await phone.locator('#touch .pressed').count(), 0)
  await phone.tap('#reload')
  await ammoIs(12)
  await phone.setViewportSize({ width: 390, height: 844 })
  await phone.waitForFunction(() => innerWidth === 390)
  await phone.tap('#look')
  await ammoIs(11)
  await phone.tap('#backMenu')
  await phone.tap('#pauseOptions')
  await checkScreenSettings(phone, 'mobile')
  await phone.fill('#mobileFov', '52')
  assert.equal(await phone.inputValue('#desktopFov'), '72')
  assert.equal(await phone.locator('output[for="mobileFov"]').innerText(), '52°')
  await phone.locator('input[name="fps"] + span').last().tap()
  await phone.tap('#done')
  assert(await phone.isVisible('#pause'))
  await phone.tap('#resume')
  await phone.waitForSelector('#fps:visible')
  // Pausing immediately after the Aim tap also freezes the 145 ms cooldown.
  await phone.waitForTimeout(300)
  await ammoIs(11)
  await phone.tap('#fire')
  await ammoIs(10)
  await phone.tap('#backMenu')
  await phone.tap('#quit')
  await phone.waitForSelector('#menu:visible')
  assert(await phone.isHidden('#touch'))
  await phone.waitForFunction(() => !document.fullscreenElement && window.mobileLock === null)
  await phone.evaluate(() => {
    document.documentElement.requestFullscreen = async () => { throw new Error('Fullscreen denied') }
    screen.orientation.lock = async () => { throw new Error('Rotation denied') }
  })
  await phone.tap('#play')
  await phone.touchscreen.tap(275, 300)
  await ammoIs(11)
  await phone.tap('#backMenu')
  await phone.tap('#quit')
  assert(await phone.isVisible('#menu'))
  await phone.close()
  const headset = await browser.newPage({ userAgent: 'OculusBrowser Quest' })
  await headset.addInitScript(() => {
    Object.defineProperty(navigator, 'xr', { value: { isSessionSupported: async () => true } })
  })
  await headset.goto(server.resolvedUrls.local[0] + 'riftburn/')
  await headset.click('#options:enabled')
  assert.equal(await headset.locator('#settings .choice:visible').count(), 5)
  assert.equal(await headset.locator('#settings input[type="range"]:visible').count(), 0)
  assert(await headset.getByLabel('Two hands', { exact: true }).isChecked())
  assert(await headset.getByLabel('Snap 30°').isChecked())
  console.log('Fullscreen, pointer lock, pause, settings, resume, quit and mobile controls passed')
} finally {
  await browser.close()
  await server.close()
}
