// Each thumb owns its own pointer. Buffer short taps until the next game
// frame so a press and release between frames still fires or jumps once.
export function createTouchControls(root, menu, touchesWeapon) {
  const active = new Map()
  const taps = new Set()
  const axes = { move: [0, 0], look: [0, 0], fire: [0, 0] }
  let swipeX = 0, swipeY = 0

  // Hold a possible weapon flick briefly so it can't also pitch the camera.
  // Horizontal drags and slower vertical drags return to normal aiming.
  function weaponFlick(e, pointer) {
    if (pointer.swapped) return true
    if (!pointer.weapon) return false
    const dx = Math.abs(e.clientX - pointer.x)
    const dy = Math.abs(e.clientY - pointer.y)
    const threshold = Math.min(64, Math.max(34, 0.1 * Math.min(innerWidth, innerHeight)))
    if (e.timeStamp - pointer.started <= 320 && (dx < 8 || dy > dx * 1.5)) {
      if (dy >= threshold) {
        pointer.swapped = true
        return true
      }
      if (e.type !== 'pointerup') return true
    }
    pointer.weapon = false
    return false
  }

  function drag(e, pointer) {
    const { el, action, x, y, radius } = pointer
    const dx = e.clientX - x, dy = e.clientY - y
    const length = Math.hypot(dx, dy)
    if (length > 8) pointer.moved = true
    if (pointer.free && !pointer.moved) return
    // Outside the Aim stick a swipe turns by the distance dragged. Holding
    // still stops the turn, and releasing before the next frame loses no aim.
    if (pointer.free && action === 'look') {
      const sensitivity = 2.4 / Math.min(innerWidth, innerHeight)
      swipeX += dx * sensitivity
      swipeY += dy * sensitivity
      pointer.x = e.clientX
      pointer.y = e.clientY
    }
    const scale = 1 / Math.max(radius, length)
    const axis = axes[action]
    if (!pointer.free || action !== 'look') {
      axis[0] = dx * scale
      axis[1] = dy * scale
    }
    if (action !== 'fire')
      el.firstElementChild.style.transform = 'translate(' + dx * scale * radius + 'px,' + dy * scale * radius + 'px)'
  }

  root.onpointerdown = (e) => {
    if (e.button !== 0) return
    // Buttons take precedence. Capture the starting half for the whole drag,
    // even if the finger crosses the center or slides over another control.
    const control = e.target.closest('[data-action]')
    const action = control?.dataset.action || (e.clientX < innerWidth / 2 ? 'move' : 'look')
    const el = control || root.querySelector('#' + action)
    if (active.has(action)) return
    e.preventDefault()
    root.setPointerCapture(e.pointerId)
    const pointer = { id: e.pointerId, action, el, free: !control, x: e.clientX, y: e.clientY }
    if (!control && action === 'look' && touchesWeapon(e.clientX, e.clientY)) {
      pointer.weapon = true
      pointer.started = e.timeStamp
    }
    active.set(action, pointer)
    el.classList.add('pressed')
    if (axes[action]) {
      const box = el.getBoundingClientRect()
      if (action === 'move' && control) {
        pointer.x = box.left + box.width / 2
        pointer.y = box.top + box.height / 2
      }
      pointer.radius = action === 'fire' ? box.width * 0.65 : box.width * 0.32
      drag(e, pointer)
    }
    if (action === 'fire' || action === 'jump' || action === 'reload') taps.add(action)
  }

  function find(e) {
    for (const pointer of active.values()) if (pointer.id === e.pointerId) return pointer
  }
  root.onpointermove = (e) => {
    const pointer = find(e)
    if (!pointer) return
    if (weaponFlick(e, pointer)) return
    if (axes[pointer.action]) drag(e, pointer)
    else if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 10) pointer.moved = true
  }
  function release({ action, el }) {
    active.delete(action)
    el.classList.remove('pressed')
    if (axes[action]) {
      axes[action].fill(0)
      el.firstElementChild.style.transform = ''
    }
  }
  root.onpointerup = root.onpointercancel = root.onlostpointercapture = (e) => {
    const pointer = find(e)
    if (!pointer) return
    if (e.type === 'pointerup' && pointer.weapon && !weaponFlick(e, pointer)) drag(e, pointer)
    release(pointer)
    if (e.type !== 'pointerup') {
      taps.delete(pointer.action)
      return
    }
    if (pointer.swapped) {
      taps.add('swap')
      return
    }
    if (pointer.moved) return
    if (pointer.action === 'view' || pointer.action === 'swap') taps.add(pointer.action)
    if (pointer.action === 'look' || pointer.free) taps.add('fire')
    if (pointer.action === 'menu') menu()
  }
  function reset() {
    for (const pointer of active.values()) release(pointer)
    swipeX = swipeY = 0
    taps.clear()
  }
  function read() {
    const [x, y] = axes.move
    // Dragging Fire doubles as aiming so two thumbs can move, turn and shoot.
    const aim = active.has('look') ? axes.look : axes.fire
    const curve = v => Math.sign(v) * (Math.max(0, Math.abs(v) - 0.16) / 0.84) ** 1.6
    const controls = {
      x, y, yaw: curve(aim[0]), pitch: curve(aim[1]), swipeX, swipeY,
      fire: active.has('fire') || taps.has('fire'),
      jump: active.has('jump') || taps.has('jump'),
      swap: taps.has('swap'),
      view: taps.has('view'),
      reload: taps.has('reload')
    }
    swipeX = swipeY = 0
    taps.clear()
    return controls
  }
  return { read, reset }
}
