// A short bass impact plus a quieter upper resonance for headset speakers.
function thump(audio, second) {
  const now = audio.currentTime
  const gain = audio.createGain()
  gain.connect(audio.destination)
  const duration = second ? 0.11 : 0.15
  const pitch = second ? 112 : 94
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(second ? 0.185 : 0.27, now + 0.009)
  gain.gain.exponentialRampToValueAtTime(second ? 0.057 : 0.092, now + duration * 0.45)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  for (const [ratio, level] of [[1, 1], [1.9, 0.36]]) {
    const oscillator = audio.createOscillator()
    const mix = audio.createGain()
    mix.gain.value = level
    oscillator.frequency.setValueAtTime(pitch * ratio * 1.45, now)
    oscillator.frequency.exponentialRampToValueAtTime(pitch * ratio * 0.7, now + 0.075)
    oscillator.connect(mix).connect(gain)
    oscillator.start(now)
    oscillator.stop(now + duration)
  }
  return gain
}

// A controller can disconnect between sampling its pose and issuing a pulse.
async function vibrate(haptic, second) {
  try {
    await haptic.pulse(second ? 0.09 : 0.16, second ? 32 : 48)
  } catch {
    // Audio and visuals continue if the runtime rejects a vibration.
  }
}

export function createHeartbeat() {
  let phase = 0, active = false, pulse = 0, output

  function stop() {
    if (output) {
      const now = output.context.currentTime
      const currentGain = output.gain.value
      output.gain.cancelScheduledValues(now)
      output.gain.setValueAtTime(currentGain, now)
      output.gain.linearRampToValueAtTime(0, now + 0.01)
      output = null
    }
    active = false
    phase = pulse = 0
    return 0
  }

  function update(dt, hp, audio, haptic) {
    if (hp > 25 || hp <= 0) return stop()
    // Start audio, vibration and the edge pulse on the same frame.
    const bpm = 72 + (25 - hp) * 3
    const previous = phase
    if (active) phase += dt * bpm / 60
    const second = previous < 0.32 && phase >= 0.32
    if (!active || phase >= 1 || second) {
      active = true
      phase %= 1
      pulse = second ? 0.6 : 1
      if (audio) output = thump(audio, second)
      if (haptic?.pulse) vibrate(haptic, second)
    } else pulse *= Math.exp(-13 * dt)
    return pulse
  }

  return { update, stop }
}
