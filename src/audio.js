// Short synthesized cues keep the standalone build playable without network access.
let audio, master, noise
export let muted = false

export function unlock() {
  if (!window.AudioContext) return
  if (!audio) {
    audio = new AudioContext()
    master = audio.createGain()
    master.gain.value = muted ? 0 : 0.44
    const limiter = audio.createDynamicsCompressor()
    limiter.threshold.value = -14
    master.connect(limiter).connect(audio.destination)
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
    const wave = noise.getChannelData(0)
    for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1
  }
  if (audio.state === 'suspended') audio.resume()
}
// A soft minor-key pulse sits under the combat cues and stops between rooms.
let beat = 0,
  nextBeat = 0
export function score(floor) {
  if (!audio || muted || audio.currentTime < nextBeat) return
  const root = [73.42, 65.41, 55, 58.27][Math.floor(beat / 8)]
  const step = beat % 8
  if (step === 0) {
    note('sine', root, root * 0.996, 2.6, 0.14)
    note('triangle', root * 1.5, root * 1.5, 1.8, 0.036)
  }
  if (step === 0 || step === 3 || step === 6) note('sine', 102, 36, 0.25, 0.115)
  if (step === 2 || step === 7) {
    const pitch = root * (step === 2 ? 6 : 4)
    note('sine', pitch, pitch, 0.9, 0.045)
    note('sine', pitch, pitch, 0.75, 0.018, 0.24)
  }
  beat = (beat + 1) % 32
  nextBeat = audio.currentTime + 0.32 - floor * 0.035
}
export function toggle() {
  muted = !muted
  unlock()
  if (master) master.gain.value = muted ? 0 : 0.44
  sound('ui')
}
function note(type, hz, end, length, power, delay = 0) {
  const start = audio.currentTime + delay
  const g = audio.createGain()
  g.gain.setValueAtTime(0.001, start)
  g.gain.exponentialRampToValueAtTime(power, start + 0.012)
  g.gain.exponentialRampToValueAtTime(0.001, start + length)
  g.connect(master)
  const source = type === 'noise' ? audio.createBufferSource() : audio.createOscillator()
  let tone
  if (type === 'noise') {
    source.buffer = noise
    tone = audio.createBiquadFilter()
    tone.type = 'bandpass'
    tone.Q.value = 0.82
    source.connect(tone)
  } else {
    source.type = type
    tone = source
  }
  tone.frequency.setValueAtTime(hz, start)
  tone.frequency.exponentialRampToValueAtTime(end, start + length)
  tone.connect(g)
  source.start(start)
  source.stop(start + length)
}
export function sound(kind, a) {
  if (!audio || muted) return
  if (kind === 'cut' || kind === 'swing') {
    note('noise', kind === 'swing' ? 860 : 4600, 180, 0.28, 0.56)
    note('triangle', 390, 45, 0.19, 0.2)
  } else if (kind === 'hit' || kind === 'injury') {
    note('sine', 175, 28, 0.22, 0.68)
    note('noise', 1850, 134, 0.13, 0.45)
    if (kind === 'hit') note('sine', 1120 + Math.random() * 320, 560, 0.16, 0.105)
  } else if (kind === 'skill' && a.index > 0) {
    note('noise', 160, 4100, a.index === 1 ? 0.22 : 0.45, 0.37)
    note('sine', 74, a.index === 1 ? 300 : 820, 0.32, 0.24)
  } else if (['burst', 'eclipse', 'slam'].includes(kind)) {
    note('noise', 1450, 26, 0.76, 0.66)
    note('sine', 170, 26, 0.59, 0.68)
  } else if (['level', 'clear', 'won'].includes(kind)) {
    ;[330, 495, 660, 990].forEach((v, i) => note('sine', v, v, 0.68, 0.23, 0.1 * i))
  } else if (kind === 'wind') note('sawtooth', 46, 102, 0.34, 0.061)
  else if (kind === 'ui') note('sine', 470, 770, 0.13, 0.19)
  else if (kind === 'dead') note('triangle', 208, 39, 0.96, 0.52)
}
