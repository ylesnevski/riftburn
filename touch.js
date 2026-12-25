// Each thumb owns its own pointer. Buffer short taps until the next game
// frame so a press and release between frames still fires or jumps once.
export function createTouchControls(root, menu) {
  const active = new Map()
  const taps = new Set()
  const axes = { move: [0, 0], look: [0, 0], fire: [0, 0] }

  function drag(e, pointer) {
    const { el, action, x, y, radius } = pointer
    const dx = e.clientX - x, dy = e.clientY - y
    const length = Math.hypot(dx, dy)
    if (length > 8) pointer.moved = true
    const scale = 1 / Math.max(radius, length)
    const axis = axes[action]
    axis[0] = dx * scale
    axis[1] = dy * scale
    if (action !== 'fire')
      el.firstElementChild.style.transform = 'translate(' + axis[0] * radius + 'px,' + axis[1] * radius + 'px)'
  }

  root.onpointerdown = (e) => {
    if (e.button !== 0) return
    const el = e.target.closest('[data-action]') || root
    const action = el.dataset.action || 'tap'
    if (active.has(action)) return
    e.preventDefault()
    root.setPointerCapture(e.pointerId)
    const pointer = { id: e.pointerId, action, el, x: e.clientX, y: e.clientY }
    active.set(action, pointer)
    el.classList.add('pressed')
    if (axes[action]) {
      const box = el.getBoundingClientRect()
      if (action === 'move') {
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
    release(pointer)
    if (e.type !== 'pointerup') {
      taps.delete(pointer.action)
      return
    }
    if (pointer.moved) return
    if (pointer.action === 'look' || pointer.action === 'tap') taps.add('fire')
    if (pointer.action === 'menu') menu()
  }
  function reset() {
    for (const pointer of active.values()) release(pointer)
    taps.clear()
  }
  function read() {
    const [x, y] = axes.move
    // Dragging Fire doubles as aiming so two thumbs can move, turn and shoot.
    const aim = active.has('look') ? axes.look : axes.fire
    const curve = v => Math.sign(v) * (Math.max(0, Math.abs(v) - 0.16) / 0.84) ** 1.6
    const controls = {
      x, y, yaw: curve(aim[0]), pitch: curve(aim[1]),
      fire: active.has('fire') || taps.has('fire'),
      jump: active.has('jump') || taps.has('jump'),
      reload: taps.has('reload')
    }
    taps.clear()
    return controls
  }
  return { read, reset }
}
