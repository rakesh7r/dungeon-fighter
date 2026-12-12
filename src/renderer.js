import gate from './assets/gate.webp'
import ice from './assets/ice.webp'
import fire from './assets/fire.webp'
import hero from './assets/hero.webp'
import sprint from './assets/sprint.webp'
import wolf from './assets/wolf.webp'
import knight from './assets/knight.webp'
import king from './assets/king.webp'
import wyrm from './assets/wyrm.webp'
import { clamp } from './game.js'

// Frame bounds with local foot pivots. The slash and running poses extend past the cell edges.
const frames = {
  king: [
    [0, 0, 505, 482, 205, 466],
    [512, 0, 502, 482, 690, 466],
    [1024, 0, 512, 482, 1207, 466],
    [0, 484, 495, 540, 216, 980],
    [493, 500, 525, 524, 749, 980],
    [1024, 500, 512, 524, 1250, 980],
  ],
  sprint: [
    [0, 0, 480, 431, 254, 402],
    [472, 0, 389, 431, 726, 407],
    [890, 0, 402, 431, 1148, 411],
    [1340, 0, 434, 431, 1586, 412],
    [0, 445, 473, 442, 254, 851],
    [472, 445, 389, 442, 726, 851],
    [890, 445, 402, 442, 1148, 851],
    [1340, 445, 434, 442, 1586, 859],
  ],
  hero: [
    [0, 0, 382, 418, 192, 403],
    [392, 0, 465, 405, 648, 376],
    [855, 0, 399, 408, 1073, 396],
    [0, 420, 355, 379, 195, 796],
    [355, 441, 555, 354, 579, 794],
    [832, 474, 422, 351, 1041, 801],
    [0, 798, 395, 456, 206, 1241],
    [395, 817, 423, 437, 600, 1240],
    [820, 831, 434, 423, 1021, 1240],
  ],
  wolf: [
    [0, 0, 498, 490, 250, 433],
    [509, 0, 524, 490, 777, 398],
    [1036, 0, 500, 490, 1294, 420],
    [0, 515, 490, 509, 248, 932],
    [491, 515, 540, 509, 784, 976],
    [1033, 515, 503, 509, 1292, 975],
  ],
  knight: [
    [0, 0, 511, 487, 268, 461],
    [518, 0, 501, 483, 739, 453],
    [1030, 0, 506, 490, 1248, 463],
    [0, 495, 506, 493, 224, 984],
    [482, 529, 544, 495, 791, 973],
    [1027, 496, 509, 528, 1320, 969],
  ],
  wyrm: [
    [0, 0, 506, 507, 260, 468],
    [511, 0, 517, 505, 779, 452],
    [1030, 0, 506, 510, 1294, 494],
    [0, 516, 500, 508, 253, 986],
    [472, 516, 549, 508, 780, 982],
    [1024, 516, 512, 508, 1290, 968],
  ],
}
// Clip just the corners where two silhouettes share the same atlas bounds.
const masks = {
  hero4: 'M350 442 H918 V602 H817 L827 800 H350Z',
  hero5: 'M933 462 H1254 V828 H829 V627 L921 604Z',
  knight3: 'M0 490 H510 V918 L464 987 H0Z',
  knight4: 'M534 520 H1027 V1024 H478 V805 L533 715Z',
  wyrm3: 'M0 512 H508 V670 L459 733 V1024 H0Z',
  wyrm4: 'M536 508 H1024 V1024 H470 V701 L527 682Z',
  sprint0: 'M0 0 H460 V298 H482 V440 H0Z',
  sprint1: 'M468 0 H870 V440 H560 V320 H468Z',
  king4: 'M514 500 H1020 V1024 H492 V910 H514Z',
}
const sizes = { hero: 0.657, wolf: 0.414, knight: 0.658, king: 0.83, wyrm: 0.47 }
const palette = ['#c187ff', '#64eaff', '#ff6330']
const rand = (spread = 1) => (Math.random() - 0.5) * spread
const tau = Math.PI * 2
const mix = (a, b, t) => a + (b - a) * t

export async function loadArt() {
  const images = {}
  await Promise.all(
    Object.entries({ gate, ice, fire, hero, sprint, wolf, knight, king, wyrm }).map(async ([key, uri]) => {
      const img = new Image()
      img.src = uri
      await img.decode()
      images[key] = img
    }),
  )
  return images
}
function pose(a, t) {
  if (a.hp <= 0 || a.stun > 0) return a.type === 'hero' ? 8 : 5
  if (a.type === 'hero' && a.action) {
    const s = a.action,
      f = s.t / s.duration
    if (s.index === 0)
      return [
        [3, 4, 5],
        [5, 6, 6],
        [3, 5, 5],
      ][s.combo][f < 0.3 ? 0 : f < 0.65 ? 1 : 2]
    if (s.index === 1) return 1
    return s.index === 2 ? 7 : f < 0.25 ? 3 : 7
  }
  if (a.charge > 0) return 3
  if (a.strike > 0) return 4
  if (a.type === 'wyrm') return [0, 1, 2, 1][Math.floor((t + a.step) * 6) % 4]
  return a.moving ? 1 + (Math.floor(a.step * 10) % 2) : 0
}
export class Renderer {
  constructor(canvas, art) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', { alpha: false })
    this.art = art
    this.t = 0
    this.reset()
    this.resize()
    this.dust = Array.from({ length: 150 }, () => [
      Math.random(),
      Math.random(),
      Math.random(),
      Math.random(),
    ])
  }
  reset() {
    this.fx = []
    this.shake = this.hitStop = this.red = this.light = this.zoom = 0
  }
  resize() {
    const ratio = Math.min(devicePixelRatio, 2, 2500 / innerWidth)
    this.canvas.width = innerWidth * ratio
    this.canvas.height = innerHeight * ratio
    this.H = (1600 * innerHeight) / innerWidth
    this.unit = Math.min(1.16, this.H / 850)
    this.ground = this.H * (this.H > 1700 ? 0.68 : 0.75)
  }
  y(y) {
    return this.ground + (y - 675) * this.unit
  }
  add(kind, x, y, duration, data = {}) {
    this.fx.push({ kind, x, y, age: 0, duration, ...data })
  }
  sparks(x, y, color, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const a = rand(tau),
        v = (150 + Math.random() * 810) * power
      this.add('spark', x, y, 0.19 + Math.random() * 0.39, {
        color,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 95,
        width: Math.random() * 3 + 1,
      })
    }
  }
  event(kind, a) {
    if (kind === 'enter') return this.reset()
    if (!a) return
    const { x, y, dir } = a
    const ice = '#4acbff',
      red = '#ff324a',
      violet = '#bd68ff'
    switch (kind) {
      case 'hit':
      case 'injury': {
        const color = kind === 'injury' ? red : a.heavy ? '#ffc264' : ice
        this.shake = Math.max(this.shake, a.heavy ? 13 : 6)
        this.hitStop = a.heavy ? 0.064 : 0.036
        if (kind === 'injury') this.red = 0.6
        this.add('impact', x, y - 111, 0.215, { color, angle: rand(2) })
        this.sparks(x, y - 100, color, a.heavy ? 29 : 17)
        this.add('text', x + rand(83), y - 208, 0.72, {
          color: kind === 'injury' ? '#ff5268' : a.heavy ? '#ffe18a' : 'white',
          label: a.damage,
          big: a.heavy,
        })
        break
      }
      case 'skill':
        if (a.index === 1) this.sparks(x, y - 43, '#75ffee', 15)
        if (a.index >= 2)
          this.add('cast', x + dir * 105, y - 190, a.index === 3 ? 0.84 : 0.27, {
            color: a.index === 2 ? violet : red,
          })
        break
      case 'trail':
        if (!this.fx.some((f) => f.kind === 'echo' && f.age < 0.022))
          this.add('echo', x, y, 0.24, { a: { ...a } })
        break
      case 'evade':
        this.add('text', x, y - 154, 0.54, { label: 'DODGE', color: '#75ffee', small: true })
        break
      case 'cut':
        this.add('cut', x, y - 116, 0.26, { dir, color: ice, combo: a.combo })
        break
      case 'swing':
        this.add('cut', x, y - 100, 0.23, { dir, color: red, combo: a.type === 'wolf' ? 3 : 2 })
        break
      case 'kill':
        this.sparks(x, y - 62, violet, 26, 0.74)
        this.add('fade', x, y, 0.36, { a: { ...a } })
        this.add('text', x, y - 143, 0.96, { label: '+' + a.xp + ' XP', color: '#e9c1ff', small: true })
        break
      case 'burst':
      case 'slam':
      case 'spawn':
      case 'level': {
        const color = kind === 'level' ? ice : kind === 'slam' ? red : a.enemy ? ice : violet
        const r = kind === 'level' ? 205 : kind === 'spawn' ? 162 : kind === 'slam' ? 435 : a.enemy ? 70 : 325
        this.add('boom', x, y - (kind === 'burst' ? 108 : 0), 0.54, { color, r, flat: kind !== 'burst' })
        this.sparks(x, y - 80, color, 35)
        if (kind === 'burst' || kind === 'slam') {
          this.shake = 16
          this.light = 0.19
          this.zoom = 0.025
        }
        break
      }
      case 'eclipse':
        this.add('beam', x, y - 110, 0.28, { color: red, angle: rand(2.6) })
        this.shake = 13
        this.zoom = 0.032
    }
  }
  tick(dt) {
    this.t += dt
    this.shake *= Math.exp(-14 * dt)
    this.red = Math.max(0, this.red - dt * 1.8)
    this.light = Math.max(0, this.light - dt)
    this.zoom *= Math.exp(-9 * dt)
    this.fx = this.fx.filter((f) => (f.age += dt) < f.duration)
  }
  glow(x, y, r, color, strength, sy = 1) {
    const c = this.c
    c.save()
    c.translate(x, y)
    c.scale(1, sy)
    c.globalAlpha *= strength
    c.globalCompositeOperation = 'lighter'
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, color)
    g.addColorStop(0.36, color + '75')
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(-r, -r, r * 2, r * 2)
    c.restore()
  }
  scene(game) {
    const { c, H, t, ground } = this,
      theme = palette[game.floor]
    const h = Math.max(820, H),
      w = Math.max(1600, h * 1.26)
    const y = ground - h * 0.75
    c.fillStyle = '#030815'
    c.fillRect(-80, -80, 1760, H + 160)
    c.drawImage(this.art[game.area.art], (1600 - w) / 2 - 20, y - 0.018 * h, w + 40, h * 1.024)
    const shade = c.createLinearGradient(0, 0, 0, H)
    shade.addColorStop(0, '#010510eb')
    shade.addColorStop(0.2, '#01051625')
    shade.addColorStop(0.47, '#00072112')
    shade.addColorStop(0.8, '#01071b32')
    shade.addColorStop(1, '#020511f8')
    c.fillStyle = shade
    c.fillRect(-40, -40, 1680, H + 80)
    if (H > 1700) {
      const g = c.createLinearGradient(0, H * 0.74, 0, H * 0.92)
      g.addColorStop(0, '#03081500')
      g.addColorStop(1, '#030815')
      c.fillStyle = g
      c.fillRect(0, H * 0.74, 1600, H * 0.26)
    }
    const vignette = c.createRadialGradient(800, ground * 0.72, 210, 800, ground * 0.72, 965)
    vignette.addColorStop(0, '#00000000')
    vignette.addColorStop(1, '#010512aa')
    c.fillStyle = vignette
    c.fillRect(-40, -40, 1680, H + 80)
    if (game.floor === 0) {
      this.glow(800, y + h * 0.53, 164, '#9a41ff', 0.18 + 0.09 * Math.sin(t * 3), 1.6)
      this.glow(800, y + h * 0.63, 125, '#d97dff', 0.32 + 0.16 * Math.sin(t * 5), 0.34)
      for (const i of [-1, 1]) {
        const x = 800 + i * (w + 40) * 0.176
        this.glow(x, y + h * 0.51, 65, '#28bbff', 0.4 + 0.13 * Math.sin(t * 9 + i))
        for (let k = 0; k < 12; k++) {
          const f = (t * 1.1 + k * 0.31) % 1
          this.glow(x + Math.sin(t * 7 + k) * 11, y + h * 0.516 - f * 53, 8 * (1 - f), '#30dfff', 0.6, 2.7)
        }
      }
    }
    this.glow(800, ground, 330, theme, 0.23 + 0.085 * Math.sin(3 * t), 0.23)
    c.save()
    c.globalCompositeOperation = 'lighter'
    for (const [x, y0, v, b] of this.dust) {
      const px = x * 1600 + Math.sin(t * 0.8 + v * 24) * 19
      const py = ((((y0 + 10 + t * (0.016 + 0.052 * v) * (game.floor === 1 ? 1 : -1)) % 1) + 1) % 1) * H
      c.fillStyle = game.floor === 0 && x < 0.35 ? '#62dcff' : theme
      c.globalAlpha = (0.52 + 0.42 * Math.sin(t * 2 + v * 83)) * b
      c.fillRect(px, py, b * 3 + 1, b * 4 + 1)
      if (b > 0.87) this.glow(px, py, 12, c.fillStyle, 0.7)
    }
    c.restore()
    if (game.player.action?.index === 3) {
      c.fillStyle = '#1d00157d'
      c.fillRect(-50, -50, 1700, H + 100)
    }
  }
  shadow(a) {
    const c = this.c
    c.save()
    c.translate(a.x, this.y(a.y))
    c.scale(this.unit, this.unit * 0.2)
    const radius = a.type === 'hero' ? 126 : 154
    const g = c.createRadialGradient(0, 0, 1, 0, 0, radius)
    g.addColorStop(0, '#01000afc')
    g.addColorStop(0.5, '#01000ac9')
    g.addColorStop(1, '#01000a00')
    c.fillStyle = g
    c.fillRect(-radius, -radius, radius * 2, radius * 2)
    c.restore()
    if (a.charge > 0) {
      const f = 1 - a.charge / (a.slam ? 1 : a.wind)
      const length = a.slam ? 830 : a.type === 'wyrm' ? 1570 : a.range + (a.type === 'wolf' ? 66 : 30)
      c.save()
      c.translate(a.x + (a.slam ? 0 : a.dir * length * 0.5), this.y(a.y))
      c.scale(1, this.unit)
      c.beginPath()
      if (a.slam) c.ellipse(0, 0, length * 0.5, 135, 0, 0, tau)
      else {
        const halfHeight = a.type === 'wyrm' ? 46 : 72
        c.roundRect(-length * 0.5, -halfHeight, length, halfHeight * 2, 30)
      }
      c.globalAlpha = 0.15 + 0.39 * f
      c.fillStyle = a.type === 'wyrm' ? '#00caff' : '#ff1442'
      c.fill()
      c.lineWidth = 2 + f * 3
      c.globalAlpha = 0.87
      c.strokeStyle = a.type === 'wyrm' ? '#aeeaff' : '#ff4a59'
      c.stroke()
      c.restore()
    }
  }
  actor(a, ghost = false) {
    const { c, t } = this
    const type = a.type
    const h = type === 'hero',
      frame = pose(a, t)
    const running = h && a.moving && !a.action && !a.stun
    const sheet = running ? 'sprint' : type
    const cell = running ? Math.floor(a.step * 17) % 8 : frame
    const [sx, sy, w, b, ox, oy] = frames[sheet][cell]
    const scale = sizes[a.type] * (1 + (a.y - 698) / 1400) * (running ? 1.05 : 1)
    const face = h ? a.dir : -a.dir
    const lift =
      type === 'wyrm'
        ? 68 + Math.sin(t * 5) * 22
        : a.moving
          ? Math.abs(Math.sin(a.step * 31.4)) * 9
          : a.strike > 0 && type === 'wolf'
            ? Math.sin(a.strike * 11) * 40
            : 0
    c.save()
    c.translate(a.x, this.y(a.y))
    c.scale(face * this.unit, this.unit)
    if (!ghost && (a.charge || a.type === 'king')) this.glow(0, -114, 220, '#f1264a', 0.3)
    if (h && !frame) {
      this.glow(66, -55, 105, '#24caff', 0.29)
      this.glow(86, 0, 133, '#009dff', 0.33, 0.17)
    }
    c.save()
    c.translate(0, -lift)
    // Small angular weight shifts keep feet planted between drawn key poses.
    if (!frame) c.rotate(Math.sin(t * 2.7 + a.step) * 0.008)
    if (a.stun) c.rotate((h ? -1 : 1) * a.stun * 0.46)
    c.scale(scale, scale)
    c.translate(-ox, -oy)
    const mask = masks[sheet + cell]
    if (mask) c.clip(new Path2D(mask))
    const paint = () => c.drawImage(this.art[sheet], sx, sy, w, b, sx, sy, w, b)
    if (h && a.invulnerable > 0 && !a.action && Math.floor(t * 18) % 2) c.globalAlpha *= 0.65
    paint()
    if (a.flash > 0 || ghost) {
      c.globalCompositeOperation = 'lighter'
      c.globalAlpha *= ghost ? 0.42 : a.flash * 6
      paint()
    }
    c.restore()
    if (type === 'wolf' && frame === 0) this.glow(-190 * scale, -173 * scale, 29, '#ff1527', 0.86, 0.5)
    if (type === 'knight' && frame === 0) this.glow(-28 * scale, -389 * scale, 26, '#ff1527', 0.8, 0.48)
    if (h && frame === 0) {
      const f = (t * 0.75) % 1
      this.glow(mix(-26, 91, f), mix(-126, -8, f), 18, '#68faff', 0.85)
    }
    if (!h && !ghost) {
      const wide = a.type === 'king' ? 290 : type === 'knight' ? 144 : 116
      const up = { wolf: 189, knight: 325, wyrm: 320, king: 416 }[a.type]
      c.translate(0, -up * (1 + (a.y - 698) / 1400))
      c.scale(face, 1)
      if (a.type === 'king') {
        c.font = '600 20px Cinzel'
        c.fillStyle = 'white'
        c.textAlign = 'center'
        c.fillText('Ashen King', 0, -15)
      }
      c.fillStyle = '#060813'
      c.strokeStyle = '#b0b2c9b5'
      c.lineWidth = 1.4
      c.beginPath()
      c.moveTo(-wide / 2 - 5, 0)
      c.lineTo(-wide / 2, -5)
      c.lineTo(wide / 2, -5)
      c.lineTo(wide / 2 + 5, 0)
      c.lineTo(wide / 2, 5)
      c.lineTo(-wide / 2, 5)
      c.closePath()
      c.fill()
      c.stroke()
      c.fillStyle = '#ec2541'
      c.fillRect(-wide / 2, -2.5, (wide * a.hp) / a.max, 5)
      c.fillStyle = '#ff8591'
      c.fillRect(-wide / 2, -2.5, (wide * a.hp) / a.max, 1.4)
    }
    c.restore()
  }
  arc(combo, f, color) {
    const c = this.c
    c.rotate([-0.14, -0.58, 0.38, 0.31][combo] + (f - 0.3) * 0.25)
    c.scale(combo === 3 ? 0.83 : 1, combo === 0 ? 0.32 : 0.66)
    const span = combo === 3 ? 3 : 1
    for (let j = 0; j < span; j++) {
      c.save()
      c.translate(0, ((j - 1) * 49 * (span - 1)) / 2)
      const reach = (combo === 2 ? 343 : 303) * (1 - (1 - f) ** 4 * 0.22)
      const g = c.createLinearGradient(-60, 0, reach, 0)
      g.addColorStop(0, color + '00')
      g.addColorStop(0.6, color + 'c0')
      g.addColorStop(0.97, '#eeffff')
      for (const thick of [58, 19, 5]) {
        c.fillStyle = thick === 19 ? '#eaffff' : g
        c.globalAlpha = thick === 58 ? 0.42 * (1 - f) : 1 - f * f
        const end = reach + (thick === 5 ? 20 : 0)
        c.beginPath()
        c.moveTo(-110, -204)
        c.bezierCurveTo(end, -190, end + 144, 83, -42, 183)
        c.bezierCurveTo(end + 122 - thick, 62, end - thick, -159, -110, -204)
        c.fill()
      }
      c.restore()
    }
  }
  effect(e) {
    const { c, unit } = this,
      f = e.age / e.duration,
      u = 1 - f
    const color = e.color
    c.save()
    c.translate(e.x, this.y(e.y))
    c.scale(unit, unit)
    c.globalCompositeOperation = 'lighter'
    if (e.kind === 'cut') {
      c.scale(e.dir, 1)
      this.arc(e.combo, f, color)
    } else if (e.kind === 'spark') {
      const t = e.age
      c.translate(e.vx * t, e.vy * t + 490 * t * t)
      c.rotate(Math.atan2(e.vy + 980 * t, e.vx))
      c.globalAlpha = u
      c.fillStyle = color
      c.fillRect(0, 0, 24 * u, e.width)
    } else if (e.kind === 'impact' || e.kind === 'beam') {
      c.rotate(e.angle)
      this.glow(0, 0, 129 * u, color, 0.9)
      for (const l of [1, 0.33]) {
        const w = (e.kind === 'beam' ? 880 : 185) * l
        this.glow(0, 0, w, color, u, 0.056)
        c.fillStyle = '#fffeef'
        c.globalAlpha = u
        c.beginPath()
        c.moveTo(-w, 0)
        c.lineTo(0, 9 * u)
        c.lineTo(w, 0)
        c.lineTo(0, -9 * u)
        c.fill()
        c.rotate(1.57)
      }
    } else if (e.kind === 'cast') {
      this.glow(0, 0, 116, color, 0.85)
      this.glow(0, 0, 55, '#ffffff', 0.85)
    } else if (e.kind === 'boom') {
      const r = e.r * (1 - u ** 3)
      this.glow(0, 0, r * 1.18, color, u ** 2 * 1.6)
      if (e.flat) c.scale(1, 0.29)
      c.strokeStyle = color
      c.globalAlpha = u
      for (let i = 0; i < 3; i++) {
        c.beginPath()
        c.lineWidth = (i === 0 ? 13 : 4) * u
        c.arc(0, 0, r * (1 - 0.14 * i), 0, tau)
        c.stroke()
      }
      c.lineWidth = 4 * u
      c.beginPath()
      for (let i = 0; i <= 64; i++) {
        const d = r * (0.93 + rand(0.16))
        c.lineTo(Math.cos((i * tau) / 64) * d, Math.sin((i * tau) / 64) * d)
      }
      c.stroke()
    } else if (e.kind === 'text') {
      c.globalCompositeOperation = 'source-over'
      c.globalAlpha = Math.min(1, u * 3)
      c.translate(0, -Math.sqrt(f) * 103)
      c.textAlign = 'center'
      c.font = 'italic 600 ' + (e.big ? 56 : e.small ? 25 : 42) + 'px "Barlow Condensed"'
      c.strokeStyle = '#040514'
      c.lineWidth = 6
      c.strokeText(e.label, 0, 0)
      c.fillStyle = color
      c.fillText(e.label, 0, 0)
    }
    c.restore()
  }
  draw(game) {
    const { c, canvas, H } = this
    const scale = canvas.width / 1600
    c.setTransform(scale, 0, 0, scale, 0, 0)
    c.save()
    c.translate(rand(this.shake) - 800 * this.zoom, rand(this.shake) - this.ground * this.zoom)
    c.scale(1 + this.zoom, 1 + this.zoom)
    this.scene(game)
    const actors = [game.player, ...game.enemies].sort((a, b) => a.y - b.y)
    for (const a of actors) this.shadow(a)
    for (const e of this.fx)
      if (e.a) {
        c.save()
        c.globalAlpha = (1 - e.age / e.duration) * (e.kind === 'echo' ? 0.42 : 0.85)
        this.actor(e.a, true)
        c.restore()
      }
    // Preserve the hunter's silhouette when a large enemy steps across him.
    for (const a of actors) {
      if (a !== game.player && a.y >= game.player.y && Math.abs(a.x - game.player.x) < 168) {
        c.save()
        c.globalAlpha = 0.54 + (0.46 * Math.abs(a.x - game.player.x)) / 168
        this.actor(a)
        c.restore()
      } else this.actor(a)
    }
    for (const s of game.shots) {
      const color = s.enemy ? '#21ceff' : '#a440ff'
      for (let i = 6; i >= 0; i--)
        this.glow(s.x - i * 17 * s.dir, this.y(s.y - 108), (90 - i * 8) * this.unit, color, 0.88 - i * 0.12)
      this.glow(s.x, this.y(s.y - 108), 39 * this.unit, '#ffffff', 1)
    }
    for (const e of this.fx) if (!e.a) this.effect(e)
    c.restore()
    if (this.light > 0) {
      c.fillStyle = 'rgba(230,221,255,' + this.light + ')'
      c.fillRect(0, 0, 1600, H)
    }
    if (this.red > 0) {
      const g = c.createRadialGradient(800, H / 2, 120, 800, H / 2, 948)
      g.addColorStop(0, 'transparent')
      g.addColorStop(1, 'rgba(232,0,28,' + this.red + ')')
      c.fillStyle = g
      c.fillRect(0, 0, 1600, H)
    }
  }
}
