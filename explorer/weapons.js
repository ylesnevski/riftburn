import * as T from 'three'
import { createMarrow, magazineSize } from '../marrow.js'
import { createBreacherAnimation, createGrenade, grenadeCapacity, grenadeInterval } from '../breacher.js'
import { createProjectiles, animateShot, createBursts } from '../projectiles.js'
import { createScorches } from '../scorches.js'
import { vibrate } from '../input.js'
import {
  halo, weaponSounds, frameWeapon, grenadeStep, reloadDuration,
  boltSpeed, shotInterval, coronaInterval, reloadAngle,
} from '../weapon-kit.js'

export function createWeapons(scene, rig, camera, skipper, trace, pistol, launcher, shells) {
  const aim = new T.Group()
  rig.add(aim)
  aim.add(pistol, launcher)
  const marrow = createMarrow(pistol)
  const breacher = createBreacherAnimation(launcher)
  const { bolt } = createProjectiles(halo, true)
  const grenade = createGrenade(shells, halo)
  const bursts = createBursts(scene, halo)
  const scorches = createScorches(scene)
  const shots = [], freeBolts = [], freeGrenades = [], noHostiles = []
  const barrel = new T.Vector3(), direction = new T.Vector3(), target = new T.Vector3()
  const origin = new T.Vector3(), path = new T.Vector3(), back = new T.Vector3(0, 0, -1)
  const normal = new T.Vector3(), matrix = new T.Matrix3()
  const dot = new T.Mesh(new T.SphereGeometry(1, 12, 8), new T.MeshBasicMaterial({ color: 0x68ffff, fog: false }))
  halo(dot, 0, 0, 0, 6, 0x00eaff)
  const flare = halo(scene, 0, 0, 0, 0.35, 0x44efff)
  scene.add(dot)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let audio
  const { sound, mechanism, emptyClick } = weaponSounds(() => audio)
  const guns = [
    { name: 'Marrow', capacity: magazineSize, interval: shotInterval },
    { name: 'Breacher', capacity: grenadeCapacity, interval: grenadeInterval },
    { name: 'Corona', capacity: Infinity, interval: coronaInterval },
  ]
  let selected, reload, raisedAfterReload, held, release
  function active() {
    return guns[skipper.seated ? 2 : selected]
  }
  function unlock() {
    if (!window.AudioContext) return
    audio ??= new AudioContext()
    audio.resume().catch(() => {})
  }
  function cancel() {
    reload = 0
    raisedAfterReload = held = false
    release = true
    dot.visible = aim.visible = flare.visible = false
  }
  function releaseTrigger() {
    release = true
  }
  function recycle(i) {
    const shot = shots[i]
    scene.remove(shot)
    shots.splice(i, 1)
    const pool = shot.grenade ? freeGrenades : freeBolts
    pool.push(shot)
  }
  function reset() {
    cancel()
    selected = 0
    for (const gun of guns) {
      gun.ammo = gun.capacity
      gun.cool = 0
    }
    while (shots.length) recycle(shots.length - 1)
    bursts.reset()
    scorches.reset()
    marrow(0, 0, magazineSize, 0, 0, false)
    breacher(grenadeCapacity, 0, 0, false, true)
  }
  function swap(launcher = !selected) {
    const index = Number(launcher)
    if (skipper.seated || selected === index) return
    selected = index
    cancel()
    mechanism(230, 790, 0.14)
  }

  function sight(head, offset, vr, mobile) {
    const mounted = skipper.seated
    aim.visible = !mounted
    pistol.visible = selected === 0
    launcher.visible = selected === 1
    if (!vr && !mounted) {
      const scale = Math.tan(camera.fov * Math.PI / 360) / Math.tan(Math.PI / 5)
      frameWeapon(aim, camera.quaternion, camera.position, selected === 1, mobile, camera.aspect, scale)
    }
    aim.updateMatrixWorld(true)
    if (vr) aim.getWorldDirection(direction).negate()
    else camera.getWorldDirection(direction)
    if (mounted) {
      if (vr) aim.getWorldPosition(origin).add(offset)
      else origin.copy(head)
      const hit = trace(origin, direction, 100)
      target.copy(origin).addScaledVector(direction, hit?.distance ?? 100)
      skipper.pointCorona(target, barrel, direction)
      origin.copy(barrel)
    } else {
      barrel.set(0, 0, selected ? -0.47 : -0.36).applyMatrix4(aim.matrixWorld)
      origin.copy(vr ? barrel : head)
    }
    const hit = trace(origin, direction, 100)
    target.copy(origin).addScaledVector(direction, hit?.distance ?? 100)
    if (!mounted && !vr) direction.subVectors(target, barrel).normalize()
    origin.copy(head).add(offset)
    const range = origin.distanceTo(target)
    dot.visible = !vr || range > 0.65
    dot.scale.setScalar(range * (vr ? 0.0045 : 0.007))
    dot.position.copy(target).lerp(origin, 0.008)
  }

  function impact(explosive, point, hit, travel) {
    if (explosive) {
      bursts.play('Grenade', point)
      sound(86, 0.62, 0.19)
      if (hit?.object.geometry.boundsTree) scorches.mark(hit, point, travel)
    } else if (hit) {
      normal.copy(hit.face.normal).applyNormalMatrix(matrix.getNormalMatrix(hit.object.matrixWorld))
      bursts.play('Impact', point, normal)
    }
  }

  function fire(head) {
    const explosive = !skipper.seated && selected === 1
    if (skipper.seated) mechanism(840, 135, 0.13)
    sound(explosive ? 112 : skipper.seated ? 185 : 290, explosive ? 0.32 : 0.14)
    // Sweep from the eye to the muzzle before spawning outside a thin obstacle.
    if (!skipper.seated) {
      path.subVectors(barrel, head)
      const length = path.length()
      const hit = trace(head, path.normalize(), length)
      if (hit) return impact(explosive, hit.point, hit, path)
    }
    const shot = explosive ? freeGrenades.pop() ?? grenade.clone() : freeBolts.pop() ?? bolt.clone()
    shot.grenade = explosive
    shot.position.copy(barrel)
    shot.travel ??= new T.Vector3()
    shot.velocity ??= new T.Vector3()
    shot.travel.copy(direction)
    shot.velocity.copy(direction).multiplyScalar(22)
    shot.remaining = explosive ? 3 : 100
    shot.distanceFlown = 0
    shot.quaternion.setFromUnitVectors(back, direction)
    shots.push(shot)
    scene.add(shot)
  }

  function advance(dt, head, vr) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const shot = shots[i]
      const step = shot.grenade ? grenadeStep(shot, dt) * dt : boltSpeed * dt
      const hit = trace(shot.position, shot.travel, step)
      shot.position.addScaledVector(shot.travel, hit?.distance ?? step)
      if (!shot.grenade) {
        shot.remaining -= step
        shot.distanceFlown += step
        animateShot(shot, dt)
      }
      shot.scale.setScalar(vr ? T.MathUtils.smoothstep(head.distanceTo(shot.position), 0.95, 1.8) : 1)
      if (hit || shot.remaining <= 0) {
        impact(shot.grenade, shot.position, hit, shot.travel)
        recycle(i)
      }
    }
    bursts.update(dt, head, shots, noHostiles, vr)
    scorches.update(dt)
  }

  function update(dt, time, controls, head, offset, vr, mobile) {
    for (const gun of guns) gun.cool = Math.max(0, gun.cool - dt)
    if (vr && !controls.tracked) {
      cancel()
      advance(dt, head, vr)
      return
    }
    sight(head, offset, vr, mobile)
    const gun = active()
    const duration = reloadDuration(vr, selected === 1)
    if (!controls.fire) release = false
    else if (controls.atHolster) release = true
    const trigger = controls.fire && !release
    const raised = vr && !controls.atHolster && direction.y >= reloadAngle
    if (!raised || !trigger) raisedAfterReload = false
    const loading = vr ? raised && (!trigger || !gun.ammo || reload) : controls.reload || reload
    if (loading && gun.ammo < gun.capacity) {
      if (!reload) mechanism(180, 1300, 0.34)
      reload += dt
      if (reload >= duration) {
        gun.ammo = gun.capacity
        reload = 0
        raisedAfterReload = vr
        mechanism(1450, 260, 0.1)
        vibrate(controls.haptic, 'reload')
      }
    } else {
      reload = 0
      if (trigger && !held && !gun.ammo) {
        emptyClick()
        vibrate(controls.haptic, 'dryFire')
      }
      if (trigger && !raisedAfterReload && gun.ammo && !gun.cool) {
        gun.cool = gun.interval
        if (!skipper.seated) gun.ammo--
        fire(head)
        vibrate(controls.haptic, 'shot')
      }
    }
    held = trigger
    if (!skipper.seated) {
      if (selected) breacher(gun.ammo, reload / duration, gun.cool, vr, reduced.matches)
      else {
        pistol.position.z = gun.cool * (vr ? 0.045 : 0.24)
        marrow(dt, time, gun.ammo, reload / duration, gun.cool / gun.interval, vr, mobile, camera.aspect)
      }
    }
    flare.visible = !vr && !reduced.matches && gun.cool > gun.interval - 0.055
    flare.position.copy(barrel)
    advance(dt, head, vr)
  }

  function label() {
    const gun = active()
    if (skipper.seated) return 'Corona ∞'
    return gun.name + ' · ' + (reload ? 'Reloading' : gun.ammo + '/' + gun.capacity)
  }
  return { aim, reset, cancel, releaseTrigger, swap, update, unlock, label }
}
