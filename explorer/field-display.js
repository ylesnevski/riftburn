import * as T from 'three'
import { distance, seams } from './mission.js'

const $ = id => document.getElementById(id)

// The screen and the rig-local Quest panel read the same mission state.
export function createFieldDisplay(rig, state) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 144
  const ctx = canvas.getContext('2d')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const panel = new T.Mesh(new T.PlaneGeometry(1.6, 0.3), new T.MeshBasicMaterial({ map }))
  panel.visible = false
  rig.add(panel)
  let previous = '', previousPhase

  function journal() {
    const complete = state.complete
    $('heading').textContent = complete ? 'Survey complete' : 'Survey paused'
    $('entry').textContent = complete
      ? 'All three seams logged. Back at the lander in ' + Math.floor(state.elapsed) + ' seconds.'
      : state.objective + ' · ' + state.discoveries.size + '/' + seams.length
    $('records').replaceChildren()
    for (const site of seams) {
      const row = document.createElement('li')
      const note = document.createElement('span')
      const done = state.discoveries.has(site.name)
      row.textContent = site.name + ' seam'
      row.classList.toggle('done', done)
      note.textContent = done ? '✓ Logged' : 'Unsurveyed'
      row.append(note)
      $('records').append(row)
    }
    $('resume').hidden = complete
    $('reset').classList.toggle('primary', complete)
    if (!$('journal').open) $('journal').showModal()
  }

  return (rover, vr, local, heading, equipment = '') => {
    const { phase, discoveries, target } = state
    const status = state.objective + ' · ' + discoveries.size + '/' + seams.length
    const meters = target ? Math.ceil(distance(rover.position, target)) : 0
    const bearing = target ? Math.atan2(target.x - rover.position.x, rover.position.z - target.z) + rover.rotation.y : 0
    const angle = Math.round(Math.atan2(Math.sin(bearing), Math.cos(bearing)) * 180 / Math.PI)
    const label = target ? target.name + ' · ' + meters + ' m' : ''
    if (previousPhase !== phase) {
      previousPhase = phase
      $('card').hidden = phase !== 'briefing'
      $('pause').disabled = phase !== 'driving'
      if (state.complete || phase === 'paused') journal()
      else $('journal').close()
    }
    panel.visible = vr
    if (vr) {
      panel.rotation.y = heading
      panel.position.set(0, phase === 'driving' ? 0.65 : 0.28, -2.35)
        .applyQuaternion(panel.quaternion).add(local)
    }
    const key = phase + label + status + vr + equipment
    if (!vr) $('arrow').style.transform = 'rotate(' + angle + 'deg)'
    if (key === previous) return
    previous = key
    $('status').textContent = status
    $('target').textContent = label
    $('guide').hidden = !target
    if (!vr) return
    ctx.fillStyle = '#132122'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#a4f3df'
    ctx.font = 'bold 40px sans-serif'
    ctx.fillText(phase === 'paused' ? 'Survey paused' : status, 384, 55)
    ctx.fillStyle = '#fff3da'
    ctx.font = 'bold 30px sans-serif'
    const help = phase === 'paused' ? 'B/Y resume    ·    Trigger restart    ·    X/A exit VR' :
      state.complete ? 'Trigger restart    ·    X/A exit VR' : label + '    /    ' + equipment
    ctx.fillText(help, 384, 111, 736)
    map.needsUpdate = true
  }
}
