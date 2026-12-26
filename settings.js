import * as T from 'three'

const storageKey = 'riftburn.settings'
const fieldsOfView = [
  ['desktopFov', 'Desktop', 50, 95, 72],
  ['mobileFov', 'Mobile', 45, 80, 56],
]
const rows = [
  ['fps', 'FPS counter', [false, true], ['Off', 'On']],
  ['god', 'God mode', [false, true], ['Off', 'On']],
  ['hands', 'Controllers', [1, 2], ['One hand', 'Two hands']],
  ['hand', 'Gun hand', ['left', 'right'], ['Left', 'Right']],
  ['turn', 'Turning', ['snap', 'smooth'], ['Snap 30°', 'Smooth']],
]

export function createSettings() {
  const prefs = { fps: false, god: false, hands: 2, hand: 'right', turn: 'snap' }
  for (const [key, , , , initial] of fieldsOfView) prefs[key] = initial
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    for (const [key, , values] of rows) if (values.includes(saved?.[key])) prefs[key] = saved[key]
    for (const [key, , min, max] of fieldsOfView) {
      const value = saved?.[key]
      if (Number.isInteger(value) && value >= min && value <= max) prefs[key] = value
    }
  } catch { /* Storage is optional in private browsing. */ }

  const dialog = document.getElementById('settings')
  const choices = document.getElementById('choices')
  let group
  for (const [key, title, values, names] of rows) {
    if (key === 'fps' || key === 'hands') {
      group = document.createElement('div')
      group.innerHTML = '<h3>' + (key === 'fps' ? 'Gameplay' : 'VR controls') + '</h3>'
      choices.append(group)
    }
    const row = document.createElement('div')
    row.className = 'choice'
    row.setAttribute('role', 'radiogroup')
    row.setAttribute('aria-label', title)
    row.innerHTML = '<strong>' + title + '</strong><div></div>'
    const buttons = row.querySelector('div')
    names.forEach((name, i) => {
      const label = document.createElement('label')
      label.innerHTML = '<input type="radio" name="' + key + '"><span>' + name + '</span>'
      const input = label.firstElementChild
      input.checked = prefs[key] === values[i]
      input.onchange = () => select(key, values[i])
      buttons.append(label)
    })
    group.append(row)
  }
  // FOV belongs to the flat-screen cameras only. WebXR supplies its own projection.
  const vrControls = choices.lastElementChild
  const camera = document.createElement('div')
  camera.innerHTML = '<h3>Vertical field of view</h3>'
  choices.append(camera)
  for (const [key, name, min, max] of fieldsOfView) {
    const row = document.createElement('label')
    row.className = 'fov'
    row.innerHTML = `<span>${name}</span>
      <input id="${key}" aria-label="${name} field of view" type="range" min="${min}" max="${max}" value="${prefs[key]}">
      <output for="${key}">${prefs[key]}°</output>`
    const slider = row.querySelector('input')
    slider.oninput = () => {
      prefs[key] = slider.valueAsNumber
      row.querySelector('output').value = prefs[key] + '°'
      save()
    }
    camera.append(row)
  }
  function open(platform) {
    const vr = platform === 'vr'
    dialog.dataset.platform = platform
    vrControls.hidden = !vr
    document.getElementById('mapping').hidden = !vr
    camera.hidden = vr
    for (const [key] of fieldsOfView) {
      document.getElementById(key).parentElement.hidden = key !== platform + 'Fov'
    }
    dialog.showModal()
  }
  function describe() {
    const mapping = prefs.hands === 2 ? 'Left stick moves. Right stick turns.'
      : 'Stick moves. Hold grip and tilt the stick to turn.'
    const text = mapping + (prefs.hand === 'left' ? ' Left trigger fires. X jumps.' : ' Right trigger fires. A jumps.') + ' B or Y opens settings.'
    document.getElementById('mapping').textContent = text
    if (document.getElementById('layout').textContent === 'VR')
      document.getElementById('controls').textContent = text
  }
  function select(key, value) {
    prefs[key] = value
    const values = rows.find(row => row[0] === key)[2]
    dialog.querySelectorAll('input[name="' + key + '"]')[values.indexOf(value)].checked = true
    describe()
    save()
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(prefs)) } catch { /* Use session values. */ }
  }
  describe()
  return { prefs, select, dialog, open }
}

function display(rig, w, h, width) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(new T.PlaneGeometry(width, width * h / w),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false }))
  mesh.visible = false
  mesh.renderOrder = 15
  rig.add(mesh)
  return { mesh, c: canvas.getContext('2d'), map }
}

export function createVrSettings(rig, settings) {
  const { mesh, c, map } = display(rig, 1024, 824, 1.05)
  // Gameplay and the pistol are hidden or paused here. Keep settings usable
  // even when the player opens them facing a wall.
  mesh.material.depthTest = false
  let index = 0, buttonHeld = false, triggerHeld = false, stickHeld = false
  function paint() {
    c.fillStyle = '#160f17'
    c.fillRect(0, 0, 1024, 824)
    c.strokeStyle = '#cf9a55'
    c.lineWidth = 5
    c.strokeRect(10, 10, 1004, 804)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#ffe2ae'
    c.font = '56px Georgia, serif'
    c.fillText('Settings', 512, 76)
    c.font = 'bold 36px sans-serif'
    rows.forEach(([key, title, values, labels], i) => {
      const y = 172 + i * 95
      c.fillStyle = index === i ? '#704325' : '#2c1e22'
      c.fillRect(50, y - 41, 924, 82)
      c.fillStyle = '#fff1d2'
      c.textAlign = 'left'
      c.fillText((index === i ? '› ' : '  ') + title, 72, y)
      c.textAlign = 'center'
      labels.forEach((label, j) => {
        const x = 572 + j * 260
        const selected = settings.prefs[key] === values[j]
        if (selected) {
          c.fillStyle = '#ffda93'
          c.fillRect(x - 123, y - 33, 246, 66)
        }
        c.fillStyle = selected ? '#291308' : '#dbbf9e'
        c.fillText(label, x, y)
      })
    })
    c.fillStyle = index === rows.length ? '#ffda93' : '#3a2720'
    c.fillRect(50, 614, 924, 76)
    c.fillStyle = index === rows.length ? '#291308' : '#ffda93'
    c.fillText('Done', 512, 652)
    c.font = '32px sans-serif'
    c.fillStyle = '#fff1d2'
    c.fillText('Stick to navigate   /   Trigger to change   /   B or Y to close', 512, 748)
    map.needsUpdate = true
  }

  function update(pads, eye, q) {
    const button = pads.some(p => p.settings)
    const trigger = pads.some(p => p.fire)
    const toggle = button && !buttonHeld
    const press = trigger && !triggerHeld
    buttonHeld = button
    triggerHeld = trigger
    if (toggle) {
      mesh.visible = !mesh.visible
      index = 0
      stickHeld = true
      if (mesh.visible) paint()
    }
    if (!mesh.visible) return
    mesh.position.set(0, 0, -1.32).applyQuaternion(q).add(eye)
    mesh.quaternion.copy(q)
    const stick = pads.find(p => Math.max(Math.abs(p.x), Math.abs(p.y)) > 0.65)
    const step = stick && !stickHeld
    if (stick) stickHeld = true
    else if (pads.every(p => Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.35)) stickHeld = false
    if (toggle || (!step && !press)) return
    if (step && Math.abs(stick.y) >= Math.abs(stick.x)) {
      index = (index + Math.sign(stick.y) + rows.length + 1) % (rows.length + 1)
    } else if (index < rows.length) {
      const [key, , values] = rows[index]
      const target = step ? Number(stick.x > 0) : 1 - values.indexOf(settings.prefs[key])
      settings.select(key, values[target])
    } else if (press) mesh.visible = false
    paint()
  }
  return { mesh, update }
}

export function createFpsCounter(rig) {
  const label = document.getElementById('fps')
  const { mesh, c, map } = display(rig, 256, 72, 0.15)
  let since = 0, count = 0
  return function frame(ms, enabled, vr, eye, q) {
    label.hidden = !enabled || vr
    mesh.visible = enabled && vr
    if (!enabled) { count = 0; return }
    if (vr) {
      mesh.position.set(0.43, 0.4, -1.15).applyQuaternion(q).add(eye)
      mesh.quaternion.copy(q)
    }
    if (!count) since = ms
    count++
    if (ms - since < 500) return
    const text = Math.round(1000 * (count - 1) / (ms - since)) + ' FPS'
    count = 0
    label.textContent = text
    if (vr) {
      c.fillStyle = '#100e16'
      c.fillRect(0, 0, 256, 72)
      c.fillStyle = '#96ffe5'
      c.font = 'bold 46px monospace'
      c.textAlign = 'center'
      c.fillText(text, 128, 52)
      map.needsUpdate = true
    }
  }
}
