// Coordinates are in metres, with north along -Z. These are survey sites
// for the small test basin, independent of the future expedition map.
export const lander = { name: 'Lander', x: -7, z: 16 }
export const seams = [
  { name: 'Jade', x: 0, z: 0, color: 0x36dac1 },
  { name: 'Cobalt', x: -22, z: 4, color: 0x709bff },
  { name: 'Amber', x: 22, z: 4, color: 0xffae38 },
]
export const scanRange = 5

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

export function createMission() {
  const discoveries = new Set()
  const state = {
    discoveries,
    get complete() { return state.phase === 'complete' },
    get objective() {
      if (state.complete) return 'Survey complete'
      return discoveries.size === seams.length ? 'Return to the lander' : 'Survey the seams'
    },
    get target() {
      if (state.complete) return null
      return seams.find(site => !discoveries.has(site.name)) || lander
    },
  }

  function reset() {
    discoveries.clear()
    Object.assign(state, {
      phase: 'briefing', elapsed: 0, checkpoint: lander,
      photo: null, drillProgress: 0, core: null,
    })
  }

  function start() {
    if (state.phase === 'briefing' || state.phase === 'paused') state.phase = 'driving'
  }

  function pause() {
    if (state.phase === 'driving') state.phase = 'paused'
  }

  function update(dt, position) {
    if (state.phase !== 'driving') return
    state.elapsed += dt
    for (const site of seams) {
      if (distance(site, position) <= scanRange) discoveries.add(site.name)
    }
    if (state.target === lander && distance(lander, position) <= 6.5) {
      state.phase = 'complete'
    }
  }

  reset()
  return { state, reset, start, pause, update }
}
