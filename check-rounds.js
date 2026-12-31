// Append state checks only to the in-memory test server, never the shipped game.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

async function exerciseRounds() {
  const check = (condition, message) => {
    if (!condition) throw Error(message)
  }
  const active = name => scene.children.some(o => o.name === name && o.visible)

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

  const button = (type, button) =>
    window.dispatchEvent(new MouseEvent(type, { button, cancelable: true }))
  function tapReload() {
    for (const type of ['keydown', 'keyup'])
      window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyR' }))
  }
  start()
  const swapKey = code => window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  const ride = () => {
    swapKey('KeyE')
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }))
    tick()
  }
  const rover = skipper.root
  const parking = rover.position.clone()
  ride()
  check(!skipper.seated && rover.visible && skipper.blocks(parking, 0.28), 'solid rover, no remote boarding')
  rig.position.copy(breacher.pickup.position)
  tick()
  tick()
  check(launching && !$('ride').hidden, 'Skipper beside the unobstructed Breacher')
  ride()
  const yoke = rover.getObjectByName('Yoke')
  check(skipper.seated && head.distanceTo(parking) < 1.6 && yoke.rotation.x > 0, 'enter cockpit and lower yoke')
  const seatedHead = head.clone(), seatRig = rig.position.clone()
  check(drivingView.active && !aim.visible && rover.getObjectByName('Driver'), 'desktop starts in chase view')
  const saddle = rover.getObjectByName('Saddle')
  const chip = rover.getObjectByName('VesperCPU')
  const chipBounds = new T.Box3().setFromObject(chip)
  check(chipBounds.getCenter(new V()).y > new T.Box3().setFromObject(saddle).max.y,
    'Vesper processor clears the lowered seat')
  drivingView.render({
    render() {
      check(rig.position.distanceTo(seatRig) > 3 && camera.rotation.x < -0.2, 'camera behind the seat')
    }
  }, scene, false)
  check(rig.position.equals(seatRig) && camera.rotation.x === -0.07, 'restore simulation pose after render')
  const tip = rover.getObjectByName('CoronaMuzzle')
  const mount = rover.getObjectByName('CoronaYaw')
  check(mount.parent.position.x > 0, 'Corona clamped on driver right')
  swapKey('KeyQ')
  mouse = true
  tick()
  check(bolts.length === 1 && !bolts[0].grenade && launching && ammo === 6 && stowed === 12,
    'Corona replaces Breacher without spending hand ammo')
  const coronaShot = bolts[0]
  check(coronaShot.travel.distanceTo(tip.getWorldDirection(new V()).negate()) < 1e-5 &&
    coronaShot.position.clone().addScaledVector(coronaShot.travel, -coronaShot.distanceFlown)
      .distanceTo(tip.getWorldPosition(new V())) < 1e-5, 'plasma launches along actual muzzle')
  tick()
  check(bolts.length === 1, 'mounted fire rate limited')
  const dummy = imp.clone()
  dummy.userData = { hp: 4 }
  dummy.position.copy(coronaShot.position).addScaledVector(coronaShot.travel, 1.4)
  scene.add(dummy)
  enemies.push(dummy)
  dummy.updateMatrixWorld(true)
  advanceBolts(0.05)
  advanceBolts(0.05)
  check(dummy.userData.hp === 3 && !bolts.length, 'Corona damages the first target once')
  enemies.pop()
  scene.remove(dummy)
  camera.rotation.y = -1.5
  tick()
  check(Math.abs(mount.rotation.y + 1.1) < 1e-5, 'side aim stops at forward arc')
  camera.rotation.y = 0
  swapKey('KeyC')
  tick()
  check(coronaCooldown > 0 && ammo === 6, 'held fire continues through view switch')
  mouse = false
  check(!drivingView.active && !aim.visible && !rover.getObjectByName('Driver') &&
    head.distanceTo(seatedHead) < 1e-6, 'cockpit view keeps seat and removes driver')
  check(!rover.getObjectByName('VesperCPU') && saddle.scale.y === 1, 'no floating chip in the cockpit')
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', repeat: true }))
  tick()
  check(!drivingView.active, 'held C cannot cycle views')
  swapKey('KeyC')
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' }))
  tick()
  check(drivingView.active && drivingView.offset.length() > 3, 'switch back to chase')
  keys.add('KeyW')
  for (let i = 0; i < 50; i++) tick()
  keys.clear()
  const stop = rover.position.clone()
  check(rover.getObjectByName('FrontLeftTire').rotation.x < -10 &&
    !rover.getObjectByName('FrontLeftFender').rotation.x, 'Skipper tire rolls inside fixed fender')
  check(stop.distanceTo(parking) > 7 && stop.x < -14.1 && !basin.blocks(stop, 1.9),
    'drive out of parking spot and stop outside arena')
  keys.add('KeyS')
  for (let i = 0; i < 10; i++) tick()
  keys.clear()
  check(rover.position.z < stop.z - 0.5, 'reverse')
  const heading = rover.rotation.y
  keys.add('KeyD')
  tick()
  keys.clear()
  check(rover.rotation.y < heading && rover.getObjectByName('FrontLeft').rotation.y < 0 &&
    !rover.getObjectByName('RearLeft').rotation.y, 'steer right with front hubs')
  ride()
  check(!drivingView.active && !drivingView.offset.length() && aim.visible, 'exit restores walking camera')
  check(launching && ammo === 6 && stowed === 12 && !mount.rotation.y, 'dismount restores loadout and parks mount')
  check(!skipper.seated && !yoke.rotation.x && !basin.blocks(head, 0.28) && !skipper.blocks(head, 0.28) &&
    Math.abs(rig.position.y - basin.elevation(head.x, head.z)) < 1e-6, 'safe dismount')
  ride()
  check(skipper.seated, 'reboard parked rover')
  start(undefined, undefined, 1)
  check(!rover.visible && !skipper.seated && $('ride').hidden, 'no rover in Frostspire')
  start()
  check(rover.position.equals(parking), 'reset rover on restart')
  const scroll = (deltaY, options = {}) =>
    window.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true, ...options }))
  check(scroll(100), 'wheel ignored without Breacher')
  swapKey('Digit2')
  check(!launching && !unlocked && breacher.pickup.visible && gun.visible, 'pistol only on a new run')
  ammo = 7
  rig.position.set(-10, 0, -6)
  keys.add('KeyA')
  for (let i = 0; i < 70 && !unlocked; i++) tick()
  keys.clear()
  check(unlocked && launching && ammo === 6 && !breacher.pickup.visible && !gun.visible,
    'walk through the west arch and collect Breacher')
  rig.position.set(0, 0, 7)
  camera.rotation.x = -0.3
  tick()
  fire()
  const grenadeShot = bolts[0]
  check(grenadeShot.name === 'Reliquary', 'first shot uses the ivory shell')
  tick()
  const vy = grenadeShot.velocity.y
  check(scroll(100, { ctrlKey: true }) && launching, 'browser zoom leaves weapon unchanged')
  check(!scroll(100) && !launching, 'wheel returns to Marrow')
  scroll(100)
  tick()
  check(!launching && ammo === 7 && grenadeShot.velocity.y < vy, 'grenade keeps falling after switching')
  for (let i = 0; i < 24; i++) tick()
  check(!bolts.length && blastUntil > performance.now(), 'grenade explodes on the floor')
  check(active('Grenade') && !active('Eclipse'), 'grenade flashes without a black disk')
  const scorch = scene.getObjectByName('Grenade scorch')
  check(scorch.visible && scorch.geometry.attributes.position.count > 0, 'floor impact leaves soot')
  scorches.update(9)
  check(scorch.material.opacity > 0 && scorch.material.opacity < 1, 'scorch fades')
  scorches.update(3)
  check(!scorch.visible, 'scorch expires')
  scroll(-100)
  check(launching && ammo === 5, 'reverse scroll returns to Breacher')
  swapKey('KeyQ')
  check(!launching && ammo === 7, 'keyboard swap still works')
  swapKey('KeyQ')
  check(launching && ammo === 5, 'independent magazines')
  tapReload()
  for (let i = 0; i < 16; i++) tick()
  check(reloadTime && launcher.rotation.y > 0.6, 'Breacher swings across during reload')
  swapKey('Digit1')
  swapKey('Digit2')
  check(!reloadTime && ammo === 5, 'switch cancels reload')
  tapReload()
  for (let i = 0; i < 38; i++) tick()
  check(ammo === 6 && !reloadTime && label.includes('6/6'), 'reload fills only six chambers')
  camera.rotation.x = 0
  wave = 2
  spawn()
  check(enemies[0].userData.heavy, 'grenade target is a Warden')
  enemies[0].position.set(0, 1.6, 2)
  enemies[1].position.set(3.2, 1.6, 2)
  tick()
  mouse = true
  tick()
  mouse = false
  for (let i = 0; i < 10; i++) tick()
  check(kills === 2 && enemies.length === 3 && hp === 100, 'grenade kills a Warden and nearby Imp once')
  check(!scorch.visible, 'no floating decal after enemy hit')
  rig.position.set(2, 0, 8)
  camera.rotation.set(.16, Math.PI, 0, 'YXZ')
  tick()
  fire()
  check(bolts.at(-1)?.name === 'Reliquary', 'every shot uses variant A')
  for (let i = 0; i < 7; i++) tick()
  check(scorch.visible && wallBay.hits === 5, 'soot on surviving panel fragments')
  fire()
  for (let i = 0; i < 7; i++) tick()
  scorches.update(.04)
  check(!scorch.visible, 'breach removes panel decal')
  start(undefined, undefined, 1, true)
  check(launching && !breacher.pickup.visible, 'carry through gate')
  start()
  check(!unlocked && !launching && ammo === 12, 'new run resets inventory')
  const perimeter = scene.getObjectByName('Fractured basalt').geometry
  function startingPanels() {
    const panels = new Set()
    for (const dir of [new V(1,0,0), new V(-1,0,0), back, new V(0,0,1)]) {
      for (let lane=-10; lane<=10; lane+=4) {
        const origin = new V(dir.z*lane,2.4,-dir.x*lane)
        const hit = walls.trace(origin,dir,36)
        if (hit) panels.add(hit.bay)
      }
    }
    const damaged = [...panels].filter(b => b.hits)
    check(panels.size === 23 && damaged.length === 1 && damaged[0].hits === 5 &&
      damaged[0].cells.filter(c => c.damage === 1).length === 35 && active('Caldera'),
      'one open and one half-broken window at spawn')
    return panels
  }
  const panels = startingPanels()
  const initialFaces = perimeter.drawRange.count
  rig.position.set(2,0,8)
  camera.rotation.set(.16,Math.PI,0,'YXZ')
  tick()
  const panelTarget = wallBay
  check(panelTarget && !panelTarget.hits, 'aim at intact rear panel')
  function wallTicks(n) {
    for (let i=0; i<n; i++) {
      tick()
      walls.update(.04)
    }
  }
  function walkFor(key, frames) {
    keys.add(key)
    wallTicks(frames)
    keys.delete(key)
  }
  fire()
  wallTicks(1)
  check(!panelTarget.hits, 'wall damage waits for impact')
  wallTicks(3)
  check(panelTarget.hits === 1 && panelTarget.cells.some(c => c.damage > 0) &&
    perimeter.drawRange.count > initialFaces, 'first hit cracks the dark stone')
  fire()
  wallTicks(4)
  const loose = panelTarget.cells.find(c => c.damage === 1)
  const beforeDrop = perimeter.attributes.position.getY(loose.start)
  wallTicks(18)
  check(perimeter.attributes.position.getY(loose.start) < beforeDrop, 'fractured stone falls')
  for (let i=2; i<10; i++) {
    fire()
    wallTicks(4)
  }
  wallTicks(42)
  check(!wallBay && wallDistance > 4 && perimeter.drawRange.count === initialFaces - 6 &&
    [...panels].filter(b => b.hits).length === 2, 'breach clears only the targeted panel')
  check(!walls.blocks(new V(2,0,12),.28) && walls.blocks(new V(3,0,12),.28),
    'full breach opens while the jamb remains solid')
  check(walls.blocks(new V(-2,0,12),.28) && walls.blocks(new V(11.84,0,-6),.28),
    'intact and half-broken panels remain solid')
  camera.rotation.x = 0
  walkFor('KeyW', 48)
  check(head.z > 14.8 && Math.abs(rig.position.y-basin.elevation(head.x,head.z)) < .001 &&
    rig.position.y < -.02, 'walk through a freshly broken panel onto the terrain')
  const groundHeight = rig.position.y
  walkFor('Space', 1)
  check(rig.position.y > groundHeight, 'jump from the terrain')
  wallTicks(20)
  check(Math.abs(rig.position.y-groundHeight)<.001, 'land back on the terrain')
  walkFor('KeyS', 48)
  check(Math.abs(head.z-8)<.01 && rig.position.y === 0, 'return to arena floor through breach')
  check(basin.blocks(new V(46,0,0),.28) && !gate.blocks(new V(0,0,-18)),
    'bounded basin with a clear path behind the gate')
  const rubble = scene.getObjectByName('Basalt rubble')
  check(rubble.count > 48, 'fallen wall leaves rubble')
  function enemyWallShot(model, x, side = false) {
    const shot = model.clone()
    if (side) shot.position.set(10.8,2.4,-6)
    else shot.position.set(x,2.4,10.8)
    shot.userData.velocity = side ? new V(3,0,0) : new V(0,0,3)
    scene.add(shot)
    shots.push(shot)
    wallTicks(11)
    if (x === 2) {
      check(shot.position.z > 12 && shots.includes(shot), 'enemy fire passes through breach')
      scene.remove(shot)
      shots.splice(shots.indexOf(shot),1)
    } else check(!shot.parent && !shots.includes(shot), 'enemy shot removed at solid perimeter')
  }
  enemyWallShot(orb, 2)
  check(panelTarget.hits === 10 && hp === 100, 'enemy shot exits through open window')
  const targetBay = walls.trace(new V(-2,2.4,8),new V(0,0,1),10).bay
  enemyWallShot(orb, -2)
  check(targetBay.hits === 1, 'Cinder cracks a panel')
  enemyWallShot(eye, -2)
  check(targetBay.hits === 2 && targetBay.cells.some(c => c.damage === 1), 'Blood Bloom breaks stone')
  enemyWallShot(orb, -4)
  check(targetBay.hits === 2, 'stone arch shields the panel')
  const halfBay = [...panels].find(b => b.hits === 5)
  for (let i=0; i<4; i++) enemyWallShot(orb, 0, true)
  check(halfBay.hits === 9 && halfBay.cells.some(c => c.damage < 1), 'half-open window survives four hits')
  enemyWallShot(eye, 0, true)
  check(halfBay.hits === 10 && halfBay.cells.every(c => c.damage === 1), 'fifth fireball clears the window')
  check(!walls.blocks(new V(11.84,0,-6),.28), 'enemy fire also opens a passage')
  start(undefined,undefined,1)
  check(!panelTarget.hits && !targetBay.hits && rubble.count === 48, 'level change restores shot panels')
  startingPanels()
  rig.position.set(-6,0,-9)
  walkFor('KeyW', 36)
  check(head.z < -14, 'Frostspire starting breach is walkable')
  walkFor('KeyW', 32)
  check(launching && unlocked, 'Frostspire pickup reachable through starting arch')
  mobile = true
  start()
  applyScreenView()
  tick()
  check(camera.fov === 56 && viewScale < 1 && aim.position.z < -0.5, 'narrow mobile view and gun framing')
  const projection = camera.projectionMatrix.elements[5]
  ammo = 9
  reloadRequested = true
  for (let i = 0; i < 11; i++) tick()
  check(gun.position.y > 0.1 && gun.rotation.y > 1, 'mobile reload lifts and turns the pistol')
  for (let i = 0; i < 12; i++) tick()
  check(ammo === 12 && !gun.rotation.y && !gun.position.y, 'mobile top-up returns to aim')
  pauseGame()
  $('mobileFov').value = '65'
  $('mobileFov').dispatchEvent(new Event('input'))
  resumeGame()
  check(camera.fov === 65 && camera.projectionMatrix.elements[5] < projection, 'resume applies new mobile view')
  mobile = false
  $('touch').hidden = true
  applyScreenView()
  check(camera.fov === 72 && viewScale === 1, 'desktop view independent of mobile')
  start()
  for (const id of [4, 3, 5, 6]) {
    const z = rig.position.z
    check(!button('mousedown', id), 'suppress mouse navigation')
    tick()
    button('mouseup', id)
    check((rig.position.z < z) === (id === 4 || id === 5) && rig.position.z !== z, 'mouse move ' + id)
  }
  button('mousedown', 0)
  button('mousedown', 2)
  tick()
  button('mouseup', 2)
  check(height > 0 && mouse && ammo === 11, 'jump while firing')
  check(active('Marrowfang') && pulseRing.visible, 'crystal and muzzle pulse')
  const wake = bolts[0].getObjectByName('Twin filaments')
  check(wake.scale.z > 0 && wake.scale.z < 1, 'trail grows from muzzle')
  const weapon = (name) => gun.getObjectByName(name)
  // Sample both halves of each crystal on the crown.
  function displayedRounds() {
    const ctx = display.getContext('2d')
    const scale = display.width / 1200
    return Array.from({ length: 12 }, (_, i) =>
      ctx.getImageData((895 + Math.floor(i / 2) * 24) * scale, (i % 2 ? 139 : 123) * scale, 1, 1).data[2]
    ).filter(blue => blue > 150).length
  }
  check(displayedRounds() === 11, 'crown spends half a crystal')
  const lit = (prefix) => Array.from({length: 6}, (_, i) =>
    weapon(prefix + i).material.emissiveIntensity > 0.5).filter(Boolean).length
  check(lit('Cell') === 6 && lit('Pip') === 6 &&
    weapon('Cell5').material.emissiveIntensity < weapon('Cell4').material.emissiveIntensity, 'one star dimmed')
  check(!button('contextmenu', 2), 'suppress context menu')
  button('mouseup', 0)
  tick()
  check(weapon('UpperJaw').rotation.x > 0 && weapon('LowerJaw').rotation.x < 0, 'jaws open')
  check(!weapon('Rotor').rotation.x, 'first shot keeps the same chamber')
  mouse = true
  for (let i = 0; i < 3; i++) tick()
  check(ammo === 10 && lit('Cell') === 5 && lit('Pip') === 5 && weapon('Rotor').rotation.x > 0,
    'second shot empties a star and advances the drum')

  // Looking down on desktop must never refill the magazine.
  start()
  mouse = true
  for (let i = 0; i < 45; i++) tick()
  check(ammo === 0 && label.includes('AMMO 0/12'), 'twelve rounds')
  check(displayedRounds() === 0, 'crown empty')
  for (let i = 0; i < 25; i++) tick()
  check(!bolts.length && !dryClickPending && label.includes('PRESS R'), 'empty chamber')
  check(!lit('Cell') && !lit('Pip') && weapon('Heart').material.emissiveIntensity < 0.1,
    'empty Marrow darkens')
  camera.rotation.x = -1.1
  for (let i = 0; i < 15; i++) tick()
  check(!ammo && !reloadTime, 'desktop ignores muzzle angle')
  camera.rotation.x = 0
  tapReload()
  tick()
  check(label.includes('RELOADING'), 'reload cue')
  for (let i = 0; i < 10; i++) tick()
  check(lit('Pip') === 3 && lit('Cell') === 3 && ammo === 0, 'progressive recharge')
  const drum = weapon('Rotor')
  const drumAngle = drum.rotation.x
  check(gun.position.y > 0.1 && gun.rotation.y > 1 && drum.position.x < 0, 'expose the cylinder')
  tick()
  check(drum.rotation.x !== drumAngle, 'spin while recharging')
  for (let i = 0; i < 11; i++) tick()
  check(!gun.position.y && !gun.rotation.y && !drum.position.x, 'return to firing pose')
  check(ammo === 12 && !bolts.length && label.includes('AMMO 12/12'), 'refill without misfire')
  check(lit('Cell') === 6 && lit('Pip') === 6, 'all chambers relit')
  check(displayedRounds() === 12, 'crown refilled')
  tick()
  check(ammo === 11 && bolts.length === 1, 'resume firing after desktop reload')
  mouse = false

  // Exercise a run without waiting for real-time countdowns.
  start()
  begin(1)
  mouse = true
  tick()
  mouse = false
  const first = enemies[0]
  check(dot.visible && dot.position.distanceTo(first.position) < 1, 'dot on target')
  check(bolts.length === 1 && first.userData.hp === 4, 'damage before impact')
  const distance = bolts[0].position.distanceTo(barrel)
  check(Math.abs(distance - 0.96) < 0.01, 'projectile speed')
  for (let i = 0; i < 18; i++) tick()
  check(!bolts.length && first.userData.hp === 3, 'projectile damage')
  check(first.userData.flinch > 0, 'hit reaction')
  enemyEffects.update(0.04, head)
  const spray = scene.getObjectByName('Enemy particles')
  check(spray?.visible && spray.count > 0, 'red splash')
  for (let i = 0; i < 3; i++) {
    mouse = true
    tick()
    mouse = false
    for (let j = 0; j < 18; j++) tick()
  }
  check(
    kills === 1 && !enemies.includes(first) && first.parent === scene,
    'defeat before fade'
  )
  const shell = first.getObjectByProperty('isMesh', true)
  const live = enemies[0].getObjectByProperty('isMesh', true)
  for (let i = 0; i < 16; i++) enemyEffects.update(0.04, head)
  check(active('Rupture'), 'petals released after collapse')
  check(shell.material.opacity > 0 && shell.material.opacity < 1, 'gradual fade')
  check(live.material.opacity === 1, 'other enemies stay opaque')
  for (let i = 0; i < 14; i++) enemyEffects.update(0.04, head)
  check(!first.parent && !first.shadowDisk.parent && !spray.visible, 'effect cleanup')
  check(!active('Rupture'), 'petals fade')
  rig.position.set(5, 0, 8)
  mouse = true
  tick()
  mouse = false
  check(bolts.length === 1 && bolts[0].remaining < 2, 'column in path')
  for (let i = 0; i < 4; i++) tick()
  check(bolts.length === 0, 'projectile passed through column')
  enemyEffects.update(.04, head)
  check(active('Impact'), 'column impact ring')
  enemyEffects.update(.35, head)
  check(!active('Impact'), 'ring fades')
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
  check(ammo === 7, 'magazine persists between waves')
  tapReload()
  for (let i = 0; i < 23; i++) tick()
  check(ammo === 12, 'partial reload')
  mouse = true
  for (let i = 0; i < 5; i++) tick()
  mouse = false
  check(bolts.length === 2 && waveAt === deadline && !enemies.length, 'fire between waves')
  begin(2)
  check(!k.group.parent, 'kit returned between waves')
  // The last Warden should finish tumbling while the next wave counts down.
  const lastWarden = enemies[0]
  check(lastWarden.userData.hp === 10, 'Warden health')
  for (const other of enemies.splice(1)) scene.remove(other, other.shadowDisk)
  // Let the countdown shots pass and the weapon recover. The old test
  // placed the Warden around an existing bolt during the cooldown.
  for (let i = 0; i < 12; i++) tick()
  check(!bolts.length && cool <= 0, 'ready for final shot')
  const blade = lastWarden.getObjectByName('UpperR')
  check(blade.rotation.y < -1, 'Bloom folds between attacks')
  lastWarden.userData.timer = 0.24
  lastWarden.position.set(k.x, 1.65, k.z - 3)
  lastWarden.updateMatrixWorld(true)
  lastWarden.userData.hp = 1
  mouse = true
  tick()
  mouse = false
  check(blade.rotation.y === 0 && bolts.length === 1, 'Bloom opens before firing')
  for (let i = 0; i < 4; i++) tick()
  check(wave === 3 && waveAt && lastWarden.parent === scene, 'last kill during countdown')
  for (let i = 0; i < 30; i++) enemyEffects.update(0.04, head)
  check(!lastWarden.parent && !lastWarden.shadowDisk.parent, 'last kill cleanup')
  begin(3)
  clear()
  tick()
  check(state === 'exit' && label.includes('LEVEL 1 CLEAR'), 'gate opens')
  rig.position.set(3,0,-10.2)
  mouse = true
  for (let i=0; i<45; i++) tick()
  mouse = false
  check(state === 'exit' && !arenaIndex, 'cannot click or bypass gate')
  rig.position.set(0,0,-9.6)
  keys.add('KeyW')
  for (let i=0; i<8 && !arenaIndex; i++) tick()
  keys.clear()
  check(arenaIndex === 1 && hp === 100 && ammo === 12 && !kills && rig.position.z === 7, 'gate crossing')
  check(label.includes('FROSTSPIRE') && k.x === -7, 'second arena')
  begin(1)
  hp = 0
  tick()
  retryAt = 0
  mouse = true
  tick()
  mouse = false
  tick()
  check(arenaIndex === 1, 'retry second arena')
  for (let w=1; w<=3; w++) {
    begin(w)
    clear()
    tick()
  }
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
  // Let the worker process the preceding synchronous combat sequence before resetting.
  await settle(50)
  start()
  await settle(30)
  const vase = physics.vases[0],
    home = vase.position.clone()
  function seals(target) {
    let remaining = 0
    target.traverse((part) => {
      if (part.material?.name.startsWith('Seal') && part.material.emissiveIntensity > 1)
        remaining++
    })
    return remaining
  }
  check(seals(vase) === 4, 'four amber seals on each intact urn')
  check(home.y > 0.49 && home.y < 0.56, 'Havok floor contact ' + home.y)
  const distantVase = physics.vases[4]
  const distantHome = distantVase.position.clone()
  const falling = grenade.clone()
  falling.position.copy(home).x += 1.25
  falling.remaining = 1
  check(sweepGrenade(falling, new V(0, -1, 0), 1, 10), 'grenade hits floor beside vase')
  await settle(145)
  const upright = new V(0, 1, 0).applyQuaternion(vase.quaternion).y
  check(vase.position.x < home.x - 0.3 && Math.abs(upright) < 0.5,
    'blast tips vase away from impact ' + vase.position.x + ' tilt ' + upright)
  check(seals(vase) === 4, 'splash does not consume seals')
  check(distantVase.position.distanceTo(distantHome) < 0.05, 'distant vase stays put')
  start()
  await settle(30)
  camera.lookAt(home.clone().add(new V(0, 0.15, 0)))
  mouse = true
  tick()
  mouse = false
  for (let i = 0; i < 6; i++) tick()
  check(waveAt && !enemies.length && label.includes('STARTS IN'), 'fire before wave one')
  check(!bolts.length && kills === 0, 'vase should absorb the bolt')
  check(seals(vase) === 3 && seals(physics.vases[1]) === 4, 'independent urn lights')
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

  // The fireball counted once. Three more hits should break this vase.
  const fragments = () =>
    scene.children.filter((o) => o.name === 'Ceramic shards' && o.visible)
  const shoot = (target) => physics.strike(target, target.position, new V(0, 0, -1))
  shoot(vase)
  shoot(vase)
  check(vase.parent === scene && !fragments().length, 'vase survived three hits')
  check(seals(vase) === 1, 'one seal before shattering')
  check(blastDamage(0, 30) === 30 && blastDamage(2, 30) === 15, 'player blast falloff')
  check(blastDamage(3, 30) === 0 && blastDamage(10, 2, enemyBlastRadius) === 0, 'blast cutoff')
  const [near, outer, far] = enemies
  near.position.copy(vase.position).x += 5
  outer.position.copy(vase.position).x += 9.5
  far.position.copy(vase.position).x += 10.1
  head.copy(vase.position)
  hp = 100
  shoot(vase)
  check(hp === 70 && near.userData.hp === 2, 'point-blank player and five-meter enemy damage')
  check(near.userData.flinch && outer.userData.flinch, 'blast hit reactions')
  showStats()
  check(label.includes('2 ENEMIES HIT'), 'blast HUD')
  check(outer.userData.hp === 3 && far.userData.hp === 4, 'enemy blast falloff')
  head.set(0, 1.65, 7)
  enemyEffects.update(0.04, head)
  const sparkColor = new T.Color()
  let yellow = 0
  for (let i = 0; i < spray.count; i++) {
    spray.getColorAt(i, sparkColor)
    if (sparkColor.r > 0.9 && sparkColor.g > 0.5) yellow++
  }
  check(yellow === 56 && spray.count > yellow, 'yellow vase sparks and red hit spray')
  const ripple = scene.getObjectByName('Vase shockwave')
  check(ripple.visible && ripple.scale.x > 0, 'shockwave started')
  check(active('Eclipse'), 'eclipse visible during blast')
  enemyEffects.update(0.55, head)
  check(ripple.scale.x > 8, 'shockwave reaches distant enemies')
  enemyEffects.update(0.3, head)
  check(!ripple.visible, 'shockwave cleanup')
  check(!active('Eclipse'), 'eclipse cleanup')
  far.position.copy(near.position)
  far.userData.hp = 1
  outer.userData.hp = 1
  vaseBlast(vase.position)
  check(!enemies.length && kills === 3 && hp === 70, 'blast multi-kill and player out of range')
  tick()
  check(wave === 2 && waveAt, 'blast cleared wave')
  check(!vase.parent && !physics.vases.includes(vase), 'fourth hit removed intact vase')
  check(fragments().reduce((n, mesh) => n + mesh.count, 0) === 15, 'fragment count')
  const batch = fragments()[0]
  const before = new T.Matrix4(),
    after = new T.Matrix4()
  batch.getMatrixAt(0, before)
  await settle(25)
  batch.getMatrixAt(0, after)
  check(!before.equals(after), 'Havok moved shards')
  await settle(85)
  check(batch.material.opacity > 0 && batch.material.opacity < 1, 'shard fade')
  await settle(50)
  check(!fragments().length, 'fragment cleanup')
  start()
  await settle(10)
  check(physics.vases.length === 6 && vase.parent === scene, 'vase restored')
  check(seals(vase) === 4, 'reset relights every seal')
  const sourceVase = physics.vases[1]
  const farVase = physics.vases[5]
  const farHome = farVase.position.clone()
  for (let i = 0; i < 4; i++) shoot(sourceVase)
  await settle(145)
  const vaseTilt = new V(0, 1, 0).applyQuaternion(vase.quaternion).y
  check(vase.position.x < home.x - 0.3 && Math.abs(vaseTilt) < 0.5,
    'shattering a vase topples its neighbor outward ' + vase.position.x + ' tilt ' + vaseTilt)
  check(physics.vases.length === 5 && physics.vases.every(target => seals(target) === 4),
    'vase shockwave leaves neighboring seals intact')
  check(farVase.position.distanceTo(farHome) < 0.05, 'vase outside shockwave stays put')
  start()
  await settle(15)
  for (const target of [...physics.vases]) {
    for (let i = 0; i < 4; i++) shoot(target)
    await settle(2)
  }
  check(!physics.vases.length && fragments().length === 9, 'bounded fragment pool')
  start()
  await settle(12)
  check(!fragments().length && physics.vases.length === 6, 'restart during shatter')

  const eastPanel = z => walls.trace(new V(8, .5, z), new V(1,0,0), 10).bay
  const closest = eastPanel(2), farther = eastPanel(10), distant = eastPanel(-10)
  const sideVase = physics.vases[4]
  for (let i=0; i<4; i++) shoot(sideVase)
  check(closest.hits === 4 && farther.hits === 3 && !distant.hits,
    'vase damages multiple panels with distance falloff and a cutoff')
  check(closest.cells.some(c => c.damage === 1), 'vase dislodges stone')
  const weakened = eastPanel(-6)
  check(weakened.hits > 5, 'blast adds to existing damage')
  vaseBlast(new V(10.9,.5,-6))
  check(weakened.hits === 10 && !walls.trace(new V(8,.5,-6), new V(1,0,0), 10), 'nearby blast finishes the weakened panel')
  start()
  check(!closest.hits && weakened.hits === 5, 'restart clears vase damage')

  // Simulate headset and right controller poses. Render
  // each cue offline to check the empty click and reload have audible output.
  vr = true
  const source = {
    handedness: 'right',
    profiles: ['oculus-touch-v3'],
    gamepad: {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 7 }, () => ({ value: 0, pressed: false, touched: false })),
    },
  }
  const gunPose = { position: new V(0.2, 1.25, -0.3), orientation: new T.Quaternion() }
  const headset = new T.Quaternion()
  const frame = {
    session: { inputSources: [source] },
    getViewerPose: () => ({
      transform: { position: new V(0, 1.65, 0), orientation: headset },
    }),
    getPose: () => ({ transform: gunPose }),
  }

  // Use both actual input paths, including menu navigation with the off hand.
  const leftPad = structuredClone(source)
  leftPad.handedness = 'left'
  leftPad.targetRaySpace = {}
  const leftPose = { position: new V(-0.2, 1.3, -0.4), orientation: new T.Quaternion() }
  const dualFrame = {
    ...frame, session: { inputSources: [leftPad, source] },
    getPose: space => ({ transform: space === leftPad.targetRaySpace ? leftPose : gunPose }),
  }
  const stepVR = () => update(0.02, 1, dualFrame)
  // The tracking space's -Z need not be the direction the player faces.
  // Project the rover through both tracked eyes during the render pass.
  function checkChaseEyes(local) {
    const eye = new T.PerspectiveCamera(88, 1, 0.035, 150)
    const focus = rover.position.clone()
    focus.y += 1
    drivingView.render({ render() {
      for (const x of [-0.032, 0.032]) {
        eye.position.set(x, 0, 0).applyQuaternion(headset).add(local)
          .applyQuaternion(rig.quaternion).add(rig.position)
        eye.quaternion.copy(rig.quaternion).multiply(headset)
        eye.updateMatrixWorld()
        const center = focus.clone().project(eye)
        check(Math.abs(center.x) < 0.12 && Math.abs(center.y) < 0.55 && Math.abs(center.z) < 1,
          'Skipper centered in each Quest eye at arbitrary tracking yaw')
        for (const corner of ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight']) {
          const hub = rover.getObjectByName(corner).getWorldPosition(new V()).project(eye)
          check(Math.max(Math.abs(hub.x), Math.abs(hub.y), Math.abs(hub.z)) < 1, 'wheel in Quest view')
        }
      }
    } }, scene, true)
  }
  const offCenter = new V(.72, 1.36, -.43)
  const rotatedFrame = { ...frame, getViewerPose: () => ({
    transform: { position: offCenter, orientation: headset }
  }) }
  const stepRotated = () => update(.02, 1, rotatedFrame)
  function tapA(grip) {
    source.gamepad.buttons[1].value = grip ? 1 : 0
    source.gamepad.buttons[4].pressed = true
    stepRotated()
    source.gamepad.buttons[4].pressed = false
    stepRotated()
  }
  for (const yaw of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    headset.setFromEuler(new T.Euler(-.09, yaw, .04, 'YXZ'))
    start(offCenter, headset)
    rig.position.copy(breacher.pickup.position).sub(offCenter.clone().applyQuaternion(rig.quaternion))
    stepRotated()
    tapA(false)
    tapA(true)
    check(drivingView.active, 'rotated Quest chase active')
    checkChaseEyes(offCenter)
    const beforeLook = drivingView.offset.clone()
    headset.setFromAxisAngle(up, yaw + .6)
    stepRotated()
    check(drivingView.offset.distanceTo(beforeLook) < 1e-5, 'looking around does not orbit the camera')
    tapA(true)
    tapA(true)
    checkChaseEyes(offCenter)
    tapA(true)
  }
  source.gamepad.buttons[1].value = 0
  headset.identity()
  start()
  rig.position.copy(breacher.pickup.position)
  stepVR()
  leftPad.gamepad.buttons[4].pressed = true
  stepVR()
  stepVR()
  check(skipper.seated && !height && !drivingView.active, 'Quest X boards once in cockpit')
  leftPad.gamepad.buttons[4].pressed = false
  stepVR()
  source.gamepad.buttons[1].value = 1
  leftPad.gamepad.buttons[4].pressed = true
  stepVR()
  stepVR()
  check(skipper.seated && drivingView.active && drivingView.offset.length() > 2, 'Quest grip and X change view once')
  source.gamepad.buttons[0].value = 1
  gunPose.orientation.setFromAxisAngle(up, -0.32)
  stepVR()
  check(!aim.visible && bolts.length === 1 && mount.rotation.y < -0.1 &&
    barrel.distanceTo(tip.getWorldPosition(new V())) < 1e-5, 'Quest controller aims and fires Corona in chase')
  source.gamepad.buttons[0].value = 0
  gunPose.orientation.identity()
  const trackedRotation = camera.quaternion.clone()
  drivingView.render({ render() {
    check(camera.quaternion.equals(trackedRotation), 'chase keeps headset orientation')
  } }, scene, true)
  leftPad.gamepad.buttons[4].pressed = false
  stepVR()
  source.gamepad.buttons[4].pressed = true
  update(0.02, 1, frame)
  check(skipper.seated && !drivingView.active, 'one controller returns to cockpit with grip and A')
  source.gamepad.buttons[4].pressed = false
  source.gamepad.buttons[1].value = 0
  leftPad.gamepad.buttons[4].pressed = false
  leftPad.gamepad.axes[3] = -1
  for (let i = 0; i < 20; i++) stepVR()
  check(rover.position.distanceTo(parking) > 0.8, 'Quest left stick drives')
  leftPad.gamepad.axes[3] = 0
  source.gamepad.buttons[4].pressed = true
  update(0.02, 1, frame)
  check(!skipper.seated && !height, 'single-controller A dismounts')
  source.gamepad.buttons[4].pressed = false
  start()
  rig.position.copy(breacher.pickup.position)
  stepVR()
  stepVR()
  check(launching && !launcher.getObjectByName('Support').visible, 'VR pickup without fixed gloves')
  // Holding grip to turn before reaching the hip must not draw the pistol.
  const squeeze = source.gamepad.buttons[1]
  squeeze.value = 1
  stepVR()
  gunPose.position.set(.22, .94, -.05)
  stepVR()
  check(launching, 'held grip does not draw')
  squeeze.value = 0
  stepVR()
  squeeze.value = 1
  source.gamepad.buttons[0].value = 1
  stepVR()
  stepVR()
  check(!launching && ammo === 12 && !bolts.length, 'hip draws pistol without firing')
  squeeze.value = source.gamepad.buttons[0].value = 0
  stepVR()
  squeeze.value = 1
  stepVR()
  check(!launching, 'hip with pistol already drawn keeps pistol')
  squeeze.value = 0
  gunPose.position.set(.22, 1.49, .08)
  stepVR()
  squeeze.value = 1
  stepVR()
  check(launching, 'right shoulder draws launcher')
  squeeze.value = 0
  stepVR()
  squeeze.value = 1
  stepVR()
  check(launching, 'shoulder with launcher already drawn keeps launcher')
  squeeze.value = 0
  stepVR()
  settings.select('hand', 'left')
  settings.select('hands', 1)
  leftPose.position.set(-.21, .94, 0)
  stepVR()
  leftPad.gamepad.buttons[1].value = 1
  stepVR()
  check(!launching, 'left hip draws pistol')
  leftPad.gamepad.buttons[1].value = 0
  leftPose.position.set(.21, 1.5, .1)
  stepVR()
  leftPad.gamepad.buttons[1].value = 1
  stepVR()
  check(!launching, 'wrong shoulder ignored')
  leftPad.gamepad.buttons[1].value = 0
  stepVR()
  leftPose.position.set(-.21, 1.5, .1)
  leftPad.gamepad.axes[2] = 1
  leftPad.gamepad.buttons[1].value = 1
  const shoulderYaw = rig.rotation.y
  stepVR()
  check(launching && rig.rotation.y === shoulderYaw, 'left shoulder draw does not turn')
  leftPad.gamepad.axes[2] = leftPad.gamepad.buttons[1].value = 0
  leftPose.position.set(-.2, 1.3, -.4)
  gunPose.position.set(.2, 1.25, -.3)
  settings.select('hands', 2)
  settings.select('hand', 'right')
  stepVR()
  source.gamepad.buttons[3].pressed = true
  stepVR()
  stepVR()
  check(!launching, 'thumbstick press switches once')
  source.gamepad.buttons[3].pressed = false
  stepVR()
  start()
  leftPad.gamepad.axes[3] = -1
  source.gamepad.axes[2] = 1
  stepVR()
  check(rig.position.z < 7 && Math.abs(rig.rotation.y + Math.PI / 6) < 1e-6, 'dual move and snap')
  const yawAfterSnap = rig.rotation.y
  stepVR()
  check(rig.rotation.y === yawAfterSnap, 'held stick does not keep snapping')
  source.gamepad.axes[2] = leftPad.gamepad.axes[3] = 0
  const pressButton = index => {
    leftPad.gamepad.buttons[index].pressed = true
    stepVR()
    leftPad.gamepad.buttons[index].pressed = false
    stepVR()
  }
  pressButton(5)
  check(vrSettings.mesh.visible && !aim.visible, 'Y opens VR settings')
  const pausedPosition = rig.position.clone()
  const tilt = (axis, value) => {
    leftPad.gamepad.axes[axis] = value
    stepVR()
    leftPad.gamepad.axes[axis] = 0
    stepVR()
  }
  tilt(3, 1)
  tilt(2, 1)
  check(prefs.god && rig.position.equals(pausedPosition), 'god mode selected while paused')
  pressButton(5)
  hurt(20)
  hurt(30, true)
  check(!vrSettings.mesh.visible && hp === 100 && !damage && !healthCue, 'god mode blocks hits and blasts')
  settings.select('god', false)
  settings.select('hand', 'left')
  settings.select('turn', 'smooth')
  source.gamepad.axes[2] = -1
  leftPad.gamepad.buttons[0].value = 1
  stepVR()
  check(ammo === 11 && aim.position.equals(leftPose.position), 'left trigger and pose control the gun')
  check(rig.rotation.y > yawAfterSnap && rig.rotation.y < yawAfterSnap + 0.1, 'right stick turns smoothly')
  settings.select('hands', 1)
  leftPad.gamepad.buttons[0].value = 0
  leftPad.gamepad.buttons[1].value = 1
  leftPad.gamepad.axes[2] = 1
  stepVR()
  check(Math.abs(rig.rotation.y - yawAfterSnap) < 1e-6, 'left-only grip turn ignores right stick')
  source.gamepad.axes[2] = 0
  settings.select('hands', 2)
  settings.select('turn', 'snap')
  settings.select('hand', 'right')

  // A tracked step across the threshold must also work away from the rig origin.
  start()
  finish(true)
  rig.position.set(0,0,-9.8)
  const tracked = new V(.45,1.58,0)
  const trackedFrame = { ...frame, getViewerPose: () => ({
    transform: { position: tracked, orientation: new T.Quaternion() },
  }) }
  for (let i=0; i<45; i++) update(.04,1,trackedFrame)
  tracked.z = -.4
  update(.04,1,trackedFrame)
  check(arenaIndex === 1 && rig.position.clone().add(tracked).distanceTo(new V(0,1.58,7)) < 1e-6,
    'tracked gate crossing and recenter')
  // Push a vase using only the tracked pistol. The player capsule stays
  // 1.25 meters away and the trigger remains released for the whole sweep.
  start()
  rig.position.set(home.x, 0, home.z + 1.25)
  gunPose.position.set(0, 0.65, -0.3)
  for (let i = 0; i < 50; i++) {
    gunPose.position.z = -0.3 - Math.min(i, 36) * 0.014
    update(1 / 60, i / 60, frame)
    await new Promise((resolve) => setTimeout(resolve, 9))
  }
  check(vase.position.z < home.z - 0.15, 'pistol contact pushed vase')
  check(ammo === 12 && !bolts.length, 'pushing needs no ammunition')
  for (let i = 0; i < 3; i++) shoot(vase)
  check(vase.parent === scene, 'pistol contact must not count as a projectile hit')
  start()
  gunPose.position.set(0.2, 1.25, -0.3)
  check(panel.material.depthTest && !panel.material.depthWrite, 'VR panel respects gun depth')
  const { dial, stats } = pistolHud
  const rollGun = (degrees, pitch = 0) => {
    gunPose.orientation.setFromEuler(new T.Euler(pitch, 0.4, T.MathUtils.degToRad(degrees), 'YXZ'))
    update(0.01, 1, frame)
  }
  for (const [angle, visible] of [[-45, true], [-22, true], [-19, false], [29, false], [30, true], [23, true], [19, false], [45, true]]) {
    rollGun(angle, 0.2)
    check(dial.visible && stats.visible === visible, 'wrist roll at ' + angle)
  }
  check(stats.position.x < aim.position.x && Math.abs(new V(1,0,0).applyQuaternion(stats.quaternion).y) < 1e-6,
    'stats stay left and level')
  // Compare projected edges of the actual meshes for both eyes, including
  // a sideways barrel that used to cross the fixed-offset display.
  gunPose.position.set(0.16, 1.48, -0.48)
  for (const [yaw, tilt] of [[0.16, 0.68], [0.78, 1.1], [-0.3, 0.9], [0.4, -0.8]]) {
    gunPose.orientation.setFromEuler(new T.Euler(0.05, yaw, tilt, 'YXZ'))
    update(0.01, 1, frame)
    check(stats.visible, 'rolled panel visible')
    rig.updateMatrixWorld(true)
    const inverse = rig.matrixWorld.clone().invert()
    const forward = aim.position.clone().sub(new V(0, 1.65, 0)).normalize()
    const axis = forward.clone().cross(up).normalize()
    for (const offset of [-0.038, 0.038]) {
      const eye = new V(offset, 1.65, 0)
      const vertex = new V()
      let gunLeft = Infinity, statsRight = -Infinity
      function project(mesh) {
        if (!mesh.isMesh) return
        const matrix = inverse.clone().multiply(mesh.matrixWorld)
        const positions = mesh.geometry.attributes.position
        for (let i = 0; i < positions.count; i++) {
          vertex.fromBufferAttribute(positions, i).applyMatrix4(matrix).sub(eye)
          const x = vertex.dot(axis) / vertex.dot(forward)
          if (mesh === stats) statsRight = Math.max(statsRight, x)
          else gunLeft = Math.min(gunLeft, x)
        }
      }
      gun.traverseVisible(project)
      project(stats)
      check(statsRight + 0.02 < gunLeft, 'pistol clearance at yaw ' + yaw + ', eye ' + offset)
    }
  }
  gunPose.position.set(0.2, 1.25, -0.3)
  const dialVersion = dial.material.map.version
  const statsVersion = stats.material.map.version
  hp = 72
  wave = 2
  rollGun(40)
  check(dial.material.map.version > dialVersion && stats.material.map.version > statsVersion, 'damage and wave refresh')
  kills++
  rollGun(40)
  check(dial.material.map.version === dialVersion + 1 && stats.material.map.version === statsVersion + 2,
    'kill updates only the side display')
  headset.setFromAxisAngle(new V(1,0,0), -0.6)
  rollGun(40)
  check(!panel.visible && stats.visible, 'looking down keeps only the gun stats')
  headset.identity()
  rollGun(40, 1.1)
  check(!stats.visible && !panel.visible, 'upward reload pose hides stats')
  rollGun(40)
  update(0.01, 1, { ...frame, getPose: () => null })
  check(!stats.visible && !dial.visible, 'tracking loss clears weapon displays')
  start()
  gunPose.orientation.identity()
  for (const pitch of [0, -30, -60, -89, 0]) {
    headset.setFromAxisAngle(new V(1, 0, 0), T.MathUtils.degToRad(pitch))
    update(0.04, 1, frame)
    check(!panel.visible, 'no VR crown at pitch ' + pitch)
  }
  check(feedback.prompt.visible && feedback.prompt.name.includes('WAVE 1'), 'wave countdown')
  const strength = feedback.vignette.material.uniforms.strength.value
  const pulse = feedback.vignette.material.uniforms.pulse
  const impacts = []
  source.gamepad.hapticActuators = [{ pulse: (power, ms) => impacts.push({ power, ms }) }]
  hurt(75)
  update(0.01, 1, frame)
  check(impacts.length === 1 && impacts[0].power > 0.7 && impacts[0].ms < 80,
    'strong hit pulse takes priority over critical heartbeat')
  hurt(5)
  update(0.01, 1, frame)
  check(hp === 25 && impacts.length === 1, 'blocked damage has no hit vibration')
  for (let i = 0; i < 10; i++) update(0.04, 1, frame)
  check(strength.x > 0, 'damage burst still visible after 400 ms')
  start()
  const vibrations = []
  source.gamepad.hapticActuators = [{ pulse: (power, ms) => vibrations.push({ power, ms }) }]
  hp = 25
  update(0.01, 1, frame)
  check(strength.z >= 0.4, 'critical health')
  check(pulse.value > 0, 'heartbeat starts on entering low health')
  check(vibrations.length === 1 && vibrations[0].power <= 0.2 && vibrations[0].ms <= 50,
    'right controller receives a light heartbeat')
  check(feedback.health.visible && feedback.health.name === 'LOW HEALTH', 'threshold warning at 25 HP')
  for (let i = 0; i < 10; i++) update(0.04, 1, frame)
  check(vibrations.length === 2 && vibrations[1].power < vibrations[0].power &&
    vibrations[1].ms < vibrations[0].ms, 'second thump is lighter and shorter')
  for (let i = 0; i < 42; i++) update(0.04, 1, frame)
  check(!strength.x && strength.z > 0 && !feedback.health.visible, 'critical edges remain after warning')
  hurt(5)
  update(0.01, 1, frame)
  check(!feedback.health.visible, 'more damage below threshold does not repeat warning')
  hp = 88
  const beforeHealing = vibrations.length
  rig.position.set(kits[0].x, 0, kits[0].z)
  update(0.01, 1, frame)
  check(!pulse.value && !strength.z && strength.y > 0 && feedback.health.visible && feedback.health.name === '+12 HP',
    'green recovery shows capped gain')
  for (let i = 0; i < 31; i++) update(0.04, 1, frame)
  check(!feedback.health.visible && !feedback.vignette.visible, 'healing feedback expires')
  check(vibrations.length === beforeHealing + 1 && vibrations.at(-1).power < 0.3 &&
    vibrations.at(-1).ms > 150, 'one gentle pulse for a capped pickup')
  rig.position.set(kits[1].x, 0, kits[1].z)
  update(0.01, 1, frame)
  check(!kits[1].used && vibrations.length === beforeHealing + 1, 'no pickup pulse at full HP')
  rig.position.set(0, 0, 7)
  source.gamepad.hapticActuators = []
  hurt(80)
  update(0.01, 1, frame)
  check(feedback.health.visible && feedback.health.name === 'LOW HEALTH', 'recovery rearms warning')
  start()
  check(!pulse.value, 'restart stops heartbeat')
  const weaponTaps = []
  source.gamepad.hapticActuators = [{ pulse: (power, ms) => weaponTaps.push({ power, ms }) }]
  ammo = 2
  source.gamepad.buttons[0].value = 1
  update(0.01, 1, frame)
  check(ammo === 1 && weaponTaps.length === 1, 'one kick for first shot')
  for (let i = 0; i < 4; i++) update(0.04, 1, frame)
  check(weaponTaps.length === 2 && weaponTaps.every(tap => tap.ms <= 50 && tap.power > 0.2),
    'held trigger kicks once per shot')
  check(!ammo && feedback.prompt.visible && feedback.prompt.name === 'POINT UP TO RELOAD', 'final shot reminder')
  for (let i = 0; i < 5; i++) update(0.04, 1, frame)
  check(weaponTaps.length === 2, 'holding through the last shot does not click')
  source.gamepad.buttons[0].value = 0
  for (let i = 0; i < 51; i++) update(0.04, 1, frame)
  check(!reloadHintTime && feedback.prompt.name !== 'POINT UP TO RELOAD', 'reload reminder expires')
  source.gamepad.buttons[0].value = 1
  update(0.01, 1, frame)
  check(feedback.prompt.name === 'POINT UP TO RELOAD', 'dry trigger repeats reminder')
  const shotTap = weaponTaps[0], dryTap = weaponTaps[2]
  check(weaponTaps.length === 3 && dryTap.ms > 0 && dryTap.ms < shotTap.ms / 2 &&
    dryTap.power > 0 && dryTap.power < shotTap.power, 'short, lighter dry fire click')
  for (let i = 0; i < 5; i++) update(0.04, 1, frame)
  check(weaponTaps.length === 3, 'no repeated clicks while held empty')
  source.gamepad.buttons[0].value = 0
  update(0.01, 1, frame)
  source.gamepad.buttons[0].value = 1
  update(0.01, 1, frame)
  check(weaponTaps.length === 4 && weaponTaps[3].ms === dryTap.ms, 'fresh pull clicks again')
  weaponTaps.length = 0
  source.gamepad.buttons[0].value = 0
  finish(false)
  update(0.01, 1, frame)
  check(panel.visible && !feedback.prompt.visible, 'result replaces feedback')
  state = 'ready'
  update(0.01, 1, frame)
  check(panel.visible && label.includes('Trigger starts'), 'start prompt remains visible')
  start()
  ammo = 0
  gunPose.orientation.setFromAxisAngle(new V(1, 0, 0), -1.1)
  update(0.04, 1, frame)
  check(!reloadTime && !panel.visible, 'lowering the pistol neither reloads nor reveals the HUD')
  gunPose.orientation.setFromAxisAngle(new V(1, 0, 0), 1.1)
  for (let i = 0; i < 6; i++) update(0.04, 1, frame)
  check(lit('Pip') === 3, 'point-up reload lights')
  gunPose.orientation.identity()
  update(0.04, 1, frame)
  check(!reloadTime && !lit('Pip') && !lit('Cell'), 'cancelled reload restores lights')
  check(!weaponTaps.length, 'cancelled reload has no vibration')
  dryClickPending = true
  for (const cue of ['empty', 'reload']) {
    audio = new OfflineAudioContext(1, 24000, 48000)
    if (cue === 'reload') gunPose.orientation.setFromAxisAngle(new V(1, 0, 0), 1.1)
    for (let i = 0; i < 13; i++) update(0.04, 1, frame)
    check(ammo === (cue === 'empty' ? 0 : 12), 'right-controller reload')
    check(weaponTaps.length === (cue === 'empty' ? 0 : 1), 'only completed reload vibrates')
    const clip = await audio.startRendering()
    check(
      clip.getChannelData(0).some((sample) => Math.abs(sample) > 0.02),
      cue + ' audio'
    )
  }
  check(weaponTaps[0].ms > 2 * shotTap.ms && weaponTaps[0].power < shotTap.power,
    'reload pulse is longer and softer than a shot')
  // Render the actual heartbeat at each extreme, stepping VR feedback at
  // 100 Hz so the recorded peaks can be compared to the shader pulses.
  for (const [health, bpm] of [[25, 72], [1, 144]]) {
    feedback.hide()
    const rate = 48000
    const offline = new OfflineAudioContext(1, rate, rate)
    const peaks = [], taps = []
    const haptic = { pulse: () => taps.push(offline.currentTime) }
    let previous = 0
    const steps = Array.from({ length: 96 }, (_, i) => offline.suspend(i / 100))
    const rendered = offline.startRendering()
    for (const step of steps) {
      await step
      feedback.update(camera.position, headset, {
        dt: 0.01, hp: health, audio: offline, haptic, damage: 0, healTime: 0, waveAt: 0
      })
      if (pulse.value > previous) peaks.push(offline.currentTime)
      previous = pulse.value
      await offline.resume()
    }
    const samples = (await rendered).getChannelData(0)
    const period = 60 / bpm
    check(Math.abs(peaks[2] - period) < 0.015 && Math.abs(peaks[1] - period * 0.32) < 0.015,
      'heartbeat cadence at ' + health + ' HP')
    check(taps.length === peaks.length && taps.every((time, i) => time === peaks[i]),
      'haptics match both edge pulses at ' + health + ' HP')
    for (const time of peaks) {
      const offset = Math.round(time * rate)
      check(samples.subarray(offset, offset + 960).some(x => Math.abs(x) > 0.17),
        'audible heartbeat matches edge pulse')
    }
    feedback.hide()
  }
  vr = false
  start()
  check(!dial.visible && !stats.visible, 'desktop hides weapon displays')
  wave = 2
  spawn()
  enemies[0].userData.timer = enemies[1].userData.timer = 0
  tick()
  check(active('Blood Bloom') && active('Cinder'), 'distinct enemy projectiles')
  const bloomShot = shots.find(s => s.name === 'Blood Bloom')
  const claw = bloomShot.children[0].children[0].children[0]
  const angle = claw.rotation.x
  const spin = shots.find(s => s.name === 'Cinder').children[0]
  const roll = spin.rotation.z
  for (let i = 0; i < 8; i++) tick()
  check(claw.rotation.x > angle && spin.rotation.z !== roll, 'opening claws and spinning talons')
  enemyEffects.update(.04, head, bolts, shots)
  const spill = scene.children.filter(o => o.isPointLight && o !== flash && o !== furnace)
  check(spill.some(o => o.intensity > 0), 'light follows enemy fire')
  const cinder = shots.find(s => s.name === 'Cinder')
  check(bloomShot.owner === enemies[0] && cinder.owner === enemies[1], 'each shot tracks its shooter')
  function interceptShot(shot, count) {
    shot.position.copy(head).z -= 2.6
    shot.userData.velocity.set(0, 0, 3)
    check(!fireballHit(head, back, 2, true), 'a nearer obstacle blocks interception')
    mouse = true
    tick()
    mouse = false
    for (let i = 0; i < 4; i++) tick()
    check(!shot.parent && !shots.includes(shot) && !bolts.length, 'both projectiles consumed')
    check(!enemies.includes(shot.owner) && !shot.owner.userData.hp && kills === count,
      'interception kills its shooter exactly once')
    check(hp === 100 && scene.children.some(o => o.name === 'Rupture' && o.visible &&
      o.position.distanceTo(shot.position) < 0.01), 'explosion at interception without player damage')
  }
  interceptShot(bloomShot, 1)
  const lightning = scene.getObjectByName('Arc lightning')
  enemyEffects.update(.04, head, bolts, shots)
  check(lightning.visible && lightning.count > 0, 'interception creates lightning')
  function arcEnd(index, y) {
    const matrix = new T.Matrix4()
    lightning.getMatrixAt(index, matrix)
    return new V(0, y, 0).applyMatrix4(matrix)
  }
  check(arcEnd(0, -.5).distanceTo(bloomShot.position) < .1, 'lightning starts at explosion')
  check(arcEnd(lightning.count - 2, .5).distanceTo(bloomShot.owner.position) < .1,
    'lightning follows recoiling shooter')
  for (let i = 0; i < 9; i++) enemyEffects.update(.04, head, bolts, shots)
  check(!lightning.visible, 'lightning fades before the shell disappears')
  check(cinder.owner.userData.hp === 4 && shots.includes(cinder), 'other shooter unaffected')
  interceptShot(cinder, 2)
  enemyEffects.update(.04, head, bolts, shots)
  const cinderSegments = lightning.count
  check(cinderSegments > 0, 'Imp interception creates lightning')
  const stray = orb.clone()
  stray.owner = cinder.owner
  stray.userData.velocity = new V()
  shots.push(stray)
  scene.add(stray)
  interceptShot(stray, 2)
  enemyEffects.update(.04, head, bolts, shots)
  check(lightning.count === cinderSegments, 'no extra lightning for an already dead shooter')
  check(enemies.length === 3, 'a dead shooter cannot cost another monster its life')
  start()
  check(!lightning.visible, 'reset clears lightning')
  check(spill.every(o => o.intensity === 0) && !shots.length, 'reset removes projectile light')
  // Drive real touch events from Playwright against the displayed weapon.
  renderer.setAnimationLoop(null)
  mobile = true
  $('touch').hidden = false
  document.body.classList.add('touch')
  start()
  applyScreenView()
  rig.position.copy(breacher.pickup.position)
  tick()
  tick()
  window.touchFrame = () => {
    tick()
    drivingView.render(renderer, scene, vr)
    return [launching, ammo, camera.rotation.x, camera.rotation.y]
  }
  window.driveFrame = firing => {
    window.touchFrame()
    if (firing) check(bolts.length === 1 && !bolts[0].grenade, 'mobile Fire launches plasma')
    if (skipper.seated) check($('reload').hidden && !aim.visible, 'mobile mounted controls')
    return [skipper.seated, drivingView.active, launching, ammo]
  }
  window.weaponPoint = () => {
    for (let y = Math.ceil(innerHeight * .65); y < innerHeight - 55; y += 8)
      for (let x = Math.ceil(innerWidth * .55); x < innerWidth; x += 8)
        if (document.elementFromPoint(x, y) === $('touch') && touchesWeapon(x, y)) return { x, y }
    throw Error('no reachable weapon surface')
  }
  window.touchFrame()
  window.roundsPassed = true
}

function exerciseSurvey() {
  // Measure the actual rendered faces, including the old crater belt.
  const mesh = basin.surfaces[0].geometry
  const triangle = new T.Triangle()
  const normal = new T.Vector3()
  let maxSlope = 0
  for (let i = 0; i < mesh.index.count; i += 3) {
    triangle.setFromAttributeAndIndices(mesh.attributes.position,
      mesh.index.getX(i), mesh.index.getX(i + 1), mesh.index.getX(i + 2))
    if (triangle.a.length() > 46) continue
    maxSlope = Math.max(maxSlope, Math.acos(triangle.getNormal(normal).y) * 180 / Math.PI)
  }
  const initialObjects = scene.children.length
  const pad = {
    handedness: 'left', profiles: ['oculus-touch-v3', 'oculus-touch'],
    gamepad: { axes: [0, 0, 0, 0], buttons: Array.from({ length: 7 }, () => ({ value: 0, pressed: false })) },
  }
  const frame = { session: { inputSources: [pad] } }
  skipper.toggle(head, rig, local, orientation)
  mission.start()
  function tick(throttle, steer = 0) {
    skipper.drive(0.04, throttle, steer, rig, local, head)
    mission.update(0.04, rover.position)
  }
  // Turn in place, approach and let the rover coast to a stop.
  function driveTo(x, z) {
    const p = rover.position
    const angle = Math.atan2(x - p.x, p.z - z) + rover.rotation.y
    let remaining = Math.atan2(Math.sin(angle), Math.cos(angle))
    while (Math.abs(remaining) > 0.0001) {
      const step = T.MathUtils.clamp(remaining, -0.066, 0.066)
      tick(0, step / 0.066)
      remaining -= step
    }
    for (let i = 0; i < 250 && Math.hypot(p.x - x, p.z - z) > 1.25; i++) tick(1)
    for (let i = 0; i < 32; i++) tick(0)
    if (Math.hypot(p.x - x, p.z - z) > 0.5) throw Error('Survey route blocked at ' + x + ', ' + z)
  }
  driveTo(0, 4.3)
  readVR(frame)
  pad.gamepad.buttons[5].pressed = true
  readVR(frame)
  const before = state.elapsed
  mission.update(5, rover.position)
  if (state.phase !== 'paused' || state.elapsed !== before) throw Error('Quest pause failed')
  pad.gamepad.buttons[5].pressed = false
  readVR(frame)
  pad.gamepad.buttons[5].pressed = true
  readVR(frame)
  driveTo(-18, 5.5)
  driveTo(18, 5.5)
  driveTo(14, 11)
  driveTo(-1, 16)
  if (!state.complete || state.discoveries.size !== 3) throw Error('Incomplete survey')
  display(rover, false, local, 0)
  if (!$('journal').open) throw Error('Missing survey results')
  reset()
  reset()
  if (scene.children.length !== initialObjects || state.elapsed || state.discoveries.size || state.complete)
    throw Error('Survey reset leaked state')
  // Use one tracked controller for driving, aiming and dismounting.
  mission.start()
  local.set(0, 1.6, 0)
  pad.targetRaySpace = {}
  const pose = { position: new T.Vector3(-0.2, 1.35, -0.3), orientation: new T.Quaternion() }
  frame.getPose = () => ({ transform: pose })
  const step = () => update(0.04, readVR(frame), true)
  const press = (index, down) => {
    pad.gamepad.buttons[index].pressed = down
    pad.gamepad.buttons[index].value = Number(down)
    step()
  }
  pad.gamepad.buttons[5].pressed = false
  step()
  step()
  press(0, true)
  if (!skipper.seated || !scene.getObjectByName('Marrowfang')) throw Error('Corona did not fire')
  press(4, true)
  press(4, false)
  if (skipper.seated || !weapons.label().includes('12/12')) throw Error('Held trigger fired on exit')
  const parked = rover.position.clone()
  const exit = head.clone()
  pad.gamepad.axes[3] = -1
  for (let i = 0; i < 24; i++) step()
  if (head.distanceTo(exit) < 3 || skipper.nearby(head) || !rover.position.equals(parked))
    throw Error('Walking must move Vesper independently of the rover')
  pad.gamepad.axes[3] = 1
  for (let i = 0; i < 24; i++) step()
  pad.gamepad.axes[3] = 0
  if (!skipper.nearby(head) || Math.abs(head.y - basin.elevation(head.x, head.z) - local.y) > 0.001)
    throw Error('Return on foot follows the survey terrain')
  press(0, false)
  press(0, true)
  press(0, false)
  if (!weapons.label().includes('11/12')) throw Error('VR Marrow did not fire')
  pose.orientation.setFromAxisAngle(new T.Vector3(1, 0, 0), 1.3)
  for (let i = 0; i < 12; i++) step()
  if (!weapons.label().includes('12/12')) throw Error('VR Marrow reload')
  pose.orientation.identity()
  press(3, true)
  press(3, false)
  press(0, true)
  press(0, false)
  if (!weapons.label().includes('5/6') || !scene.getObjectByName('Reliquary')) throw Error('VR Breacher')
  press(4, true)
  if (!skipper.seated) throw Error('Cannot reboard Skipper')
  reset()
  if (scene.getObjectByName('Reliquary') || scene.getObjectByName('Marrowfang')) throw Error('Stale projectile')
  window.surveySlope = maxSlope
}

// Inject the checks into the game module so they can inspect local state.
const server = await createServer({
  server: { host: '127.0.0.1', port: 5193 },
  plugins: [
    {
      name: 'test-rounds',
      transform(code, id) {
        if (id.endsWith('/explorer/main.js')) return code + '\n;(' + exerciseSurvey.toString() + ')()'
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
  const page = await browser.newPage({ hasTouch: true, viewport: { width: 844, height: 390 } })
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.goto(server.resolvedUrls.local[0] + 'explorer/')
  await page.waitForFunction(() => window.surveySlope !== undefined, null, { timeout: 12000 })
  const slope = await page.evaluate(() => window.surveySlope)
  console.log('Explorer survey and restart passed, maximum driving slope', slope.toFixed(2), 'degrees')
  assert(slope < 7)
  await page.goto(server.resolvedUrls.local[0] + 'riftburn/')
  await page.waitForFunction(() => window.roundsPassed, null, { timeout: 25000 })
  assert(await page.evaluate(() => window.roundsPassed))
  const session = await page.context().newCDPSession(page)
  async function flick(dx, dy, end = 'touchEnd') {
    const point = await page.evaluate(() => window.weaponPoint())
    // Keep the simulated gesture duration independent of software rendering speed.
    let timestamp = Date.now() / 1000
    const send = (type, ...touchPoints) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: timestamp += 0.045 })
    await send('touchStart', point)
    await send('touchMove', { x: point.x + dx, y: point.y + dy })
    await send(end)
    return page.evaluate(() => window.touchFrame())
  }
  assert.deepEqual(await flick(0, -54), [false, 12, 0, 0])
  assert.deepEqual(await flick(0, 54), [true, 6, 0, 0])
  assert.deepEqual(await flick(0, -54, 'touchCancel'), [true, 6, 0, 0])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => innerHeight === 844 && document.querySelector('body > canvas').height === 844)
  await page.evaluate(() => window.touchFrame())
  assert.deepEqual(await flick(0, -54), [false, 12, 0, 0])
  assert.deepEqual(await flick(0, 54), [true, 6, 0, 0])
  const [launcher, rounds, , yaw] = await flick(60, 0)
  assert(launcher && rounds === 6 && yaw < 0, 'horizontal swipe on weapon still aims')
  for (const [id, expected] of [
    ['jump', [true, true, true, 6]],
    ['driveView', [true, false, true, 6]],
    ['driveView', [true, true, true, 6]],
    ['fire', [true, true, true, 6]],
    ['jump', [false, false, true, 6]],
  ]) {
    await page.locator('#' + id).tap()
    assert.deepEqual(await page.evaluate(firing => window.driveFrame(firing), id === 'fire'), expected)
  }
  assert(await page.locator('#driveView').isHidden())
  console.log(
    'Shoulder and hip holsters, weapon swipes, gate crossing, both levels, magazine, VR reload, audio, health, Havok, shattering, aim, projectiles, jump, countdowns, kits and post-match movement passed'
  )
} finally {
  await browser.close()
  await server.close()
}
