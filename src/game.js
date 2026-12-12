export const floors = [
  {
    name: 'The Hollow Gate',
    art: 'gate',
    waves: [
      ['wolf', 'knight', 'wolf'],
      ['knight', 'wolf', 'knight'],
      ['wolf', 'knight', 'wolf'],
    ],
  },
  {
    name: 'Frostfang Crypt',
    art: 'ice',
    waves: [
      ['wolf', 'wyrm', 'wolf'],
      ['wyrm', 'knight', 'wyrm'],
      ['knight', 'wyrm', 'knight'],
    ],
  },
  {
    name: 'The Ashen Throne',
    art: 'fire',
    waves: [['knight', 'wolf', 'knight'], ['wyrm', 'wolf', 'wyrm'], ['knight', 'wyrm', 'wolf'], ['king']],
  },
]
export const skills = [
  {
    name: 'Slash',
    key: 'J',
    cost: 0,
    time: 0.32,
    tip: 'Hold to pursue and chain three cuts. Hits restore mana.',
  },
  {
    name: 'Dash',
    key: 'Space',
    cost: 0,
    time: 1.35,
    tip: 'Evade through attacks in your movement direction.',
  },
  { name: 'Void Blast', key: 'K', cost: 25, time: 3.5, tip: 'Fire a tracking orb that explodes on impact.' },
  { name: 'Eclipse', key: 'L', cost: 60, time: 15, tip: 'Call down a storm of blades on every enemy.' },
]
const types = {
  wolf: { hp: 112, damage: 12, pace: 210, range: 204, wind: 0.49, recovery: 1.15, xp: 35 },
  knight: { hp: 211, damage: 21, pace: 130, range: 246, wind: 0.78, recovery: 1.5, xp: 55 },
  wyrm: { hp: 165, damage: 15, pace: 170, range: 705, wind: 0.76, recovery: 1.86, xp: 45 },
  king: { hp: 2140, damage: 30, pace: 195, range: 302, wind: 0.61, recovery: 0.89, xp: 160 },
}
export const clamp = (n, min, max) => Math.min(max, Math.max(n, min))
const distance = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.65)
const confine = (a) => {
  a.x = clamp(a.x, 95, 1505)
  a.y = clamp(a.y, 633, 752)
}
function actor(type, x, y) {
  return { type, x, y, dir: type === 'hero' ? 1 : -1, moving: false, step: 0, flash: 0, stun: 0, kb: 0 }
}
export class Game {
  constructor(emit = () => {}) {
    this.emit = emit
    this.level = 1
    this.xp = 0
    this.goal = 100
    this.power = 1
    this.maxHP = 150
    this.focus = 0
    this.totalKills = 0
    this.bestChain = 0
    this.enter(0)
  }
  enter(index) {
    this.floor = index
    this.area = floors[index]
    this.kills = this.wave = this.clock = this.chain = this.chainTime = 0
    this.total = this.area.waves.flat().length
    this.phase = 'ready'
    this.queue = null
    this.nextIn = null
    this.player = {
      ...actor('hero', 350, 711),
      hp: this.maxHP,
      mp: this.maxMP,
      invulnerable: 0,
      action: null,
      cooldowns: [0, 0, 0, 0],
      combo: 0,
      comboTime: 0,
    }
    this.shots = []
    this.spawn()
    this.checkpoint = Object.fromEntries(
      ['level', 'goal', 'xp', 'power', 'maxHP', 'focus', 'totalKills', 'bestChain'].map((k) => [k, this[k]]),
    )
    this.emit('enter')
  }
  retry() {
    Object.assign(this, this.checkpoint)
    this.enter(this.floor)
  }
  advance(choice) {
    if (this.phase !== 'clear') return
    if (choice === 0) this.power += 0.22
    if (choice === 1) this.maxHP += 60
    if (choice === 2) this.focus++
    this.enter(this.floor + 1)
  }
  spawn() {
    const first = this.wave === 0
    const left = !first && this.player.x > 800
    this.enemies = this.area.waves[this.wave].map((type, i) => {
      const spec = types[type]
      const hp = Math.round(spec.hp * (type === 'king' ? 1 : 1 + this.floor * 0.58))
      const x = type === 'king' ? 1120 : [826, 1132, 1370][i]
      const e = {
        ...actor(type, left ? 1600 - x : x, [716, 669, 737][i]),
        ...spec,
        hp,
        max: hp,
        dir: left ? 1 : -1,
        wait: 0.15 + i * 0.38,
        charge: 0,
        strike: 0,
        serial: 0,
        damage: spec.damage + this.floor * 3,
        step: i * 0.83,
      }
      if (!first) this.emit('spawn', e)
      return e
    })
  }
  start() {
    if (this.phase === 'ready') this.phase = 'playing'
  }
  press(index) {
    this.start()
    if (this.phase !== 'playing') return
    const p = this.player
    if (p.cooldowns[index] > 0.24 || p.mp < skills[index].cost) {
      if (index !== 0) this.emit('denied', { index, mana: p.mp < skills[index].cost })
      return
    }
    this.queue = { index, ttl: 0.48 }
  }
  nearest(a) {
    return this.enemies.reduce((n, e) => (e.hp > 0 && (!n || distance(a, e) < distance(a, n)) ? e : n), null)
  }
  act(index, dx, dy, target) {
    const p = this.player
    if (p.cooldowns[index] > 0 || p.mp < skills[index].cost || p.stun > 0) return
    if (p.action && !(index === 1 && p.action.index === 0)) return
    const skill = skills[index]
    const combo = p.comboTime > 0 ? p.combo : 0
    const duration = [combo === 2 ? 0.44 : 0.32, 0.19, 0.42, 0.92][index]
    if (index !== 1 && target) p.dir = Math.sign(target.x - p.x) || p.dir
    this.queue = null
    p.mp -= skill.cost
    p.cooldowns[index] = index === 0 ? duration : this.cooldown(index)
    const action = (p.action = { index, t: 0, duration, combo, hits: 0 })
    if (index === 0) {
      p.combo = (combo + 1) % 3
      p.comboTime = 0.8
      action.lunge = target ? clamp(distance(p, target) - 140, 0, 115) : 45
    }
    if (index === 1) {
      p.dir = Math.sign(dx) || p.dir
      action.vx = dx || (!dy ? p.dir : 0)
      action.vy = dy
      p.invulnerable = 0.32
    }
    if (index === 3) p.invulnerable = 1.05
    this.emit('skill', { ...p, index })
  }
  get maxMP() {
    return 100 + 35 * this.focus
  }
  get regen() {
    return 5 + 6 * this.focus
  }
  cooldown(index) {
    return skills[index].time * (index >= 2 ? 1 - 0.18 * this.focus : 1)
  }
  animateAction(dt) {
    const p = this.player,
      a = p.action
    a.t += dt
    const f = a.t / a.duration
    if (a.index === 1) {
      p.x += a.vx * dt * 1870
      p.y += a.vy * dt * 700
      this.emit('trail', p)
    } else if (a.index === 0) {
      if (f < 0.4) p.x += (p.dir * a.lunge * dt) / (a.duration * 0.4)
      if (f >= 0.31 && !a.hits) {
        a.hits = 1
        const end = a.combo === 2
        this.emit('cut', { ...p, combo: a.combo })
        for (const e of this.enemies) {
          const ahead = (e.x - p.x) * p.dir
          if (
            e.hp > 0 &&
            ahead >= -95 &&
            ahead < (end ? 310 : 267) &&
            Math.abs(e.y - p.y) < (end ? 121 : 91)
          ) {
            this.hurt(e, [24, 29, 46][a.combo], end ? 540 : 165, end)
            p.mp = Math.min(this.maxMP, p.mp + 5)
          }
        }
      }
    } else if (a.index === 2 && f >= 0.36 && !a.hits) {
      a.hits = 1
      const target = this.nearest(p)
      this.shots.push({ x: p.x + p.dir * 94, y: p.y, dir: p.dir, target, speed: 1230, life: 1.6 })
    } else if (a.index === 3 && a.hits < 4 && f >= 0.2 + a.hits * 0.19) {
      a.hits++
      for (const e of this.enemies)
        if (e.hp > 0) {
          this.emit('eclipse', { ...e, serial: a.hits })
          this.hurt(e, a.hits === 4 ? 55 : 25, 120, a.hits === 4)
        }
    }
    if (f >= 1) p.action = null
  }
  hurt(e, amount, force, heavy) {
    const p = this.player
    const damage = Math.round(amount * this.power)
    e.hp = Math.max(0, e.hp - damage)
    e.flash = 0.115
    const dir = Math.sign(e.x - p.x) || p.dir
    e.kb = force * dir * (e.type === 'king' ? 0.2 : 1)
    if (e.type !== 'king' && (!e.charge || (heavy && e.type !== 'knight'))) {
      e.stun = heavy ? 0.27 : 0.11
      e.charge = 0
    }
    this.bestChain = Math.max(this.bestChain, ++this.chain)
    this.chainTime = 1.7
    this.emit('hit', { ...e, damage, heavy, dir })
    if (e.hp > 0) return
    this.emit('kill', e)
    this.kills++
    this.totalKills++
    this.xp += e.xp
    while (this.xp >= this.goal) {
      this.xp -= this.goal
      this.goal += 40
      this.level++
      this.power += 0.15
      this.maxHP += 20
      p.hp = Math.min(this.maxHP, p.hp + 38)
      p.mp = this.maxMP
      this.emit('level', p)
    }
  }
  injure(damage, dir) {
    const p = this.player
    if (p.action?.index === 1 && p.hp > 0) this.emit('evade', p)
    if (p.invulnerable > 0 || p.hp <= 0) return
    p.hp = Math.max(0, p.hp - damage)
    p.invulnerable = 0.52
    p.kb = dir * 520
    if (!p.action) p.stun = 0.21
    p.flash = 0.14
    this.chain = 0
    this.emit('injury', { ...p, damage })
    if (!p.hp) this.finish('dead')
  }
  enemy(e, dt) {
    const p = this.player
    e.wait -= dt
    e.strike -= dt
    e.moving = false
    if (e.stun > 0 || e.strike > 0) return
    if (e.charge > 0) {
      e.charge = Math.max(0, e.charge - dt)
      if (e.charge > 0) return
      e.strike = 0.28
      e.wait = e.recovery
      if (e.type === 'wyrm') {
        this.shots.push({
          x: e.x + e.dir * 62,
          y: e.y,
          dir: e.dir,
          speed: 570,
          life: 3,
          enemy: true,
          damage: e.damage,
        })
      } else if (e.slam) {
        this.emit('slam', e)
        if (Math.abs(e.x - p.x) < 417) this.injure(e.damage + 7, Math.sign(p.x - e.x))
      } else {
        e.x += e.dir * (e.type === 'wolf' ? 66 : 30)
        this.emit('swing', e)
        const ahead = (p.x - e.x) * e.dir
        if (ahead >= -55 && ahead < e.range && Math.abs(e.y - p.y) < 72) this.injure(e.damage, e.dir)
      }
      return
    }
    const dx = p.x - e.x,
      dy = p.y - e.y
    e.dir = Math.sign(dx) || e.dir
    if (Math.abs(dx) < e.range && Math.abs(dy) < 40 && e.wait <= 0) {
      e.charge = e.wind
      e.slam = e.type === 'king' && ++e.serial % 3 === 0
      if (e.slam) e.charge = 1
      this.emit('wind', e)
      return
    }
    if (e.wait > e.recovery - 0.49) return
    const vx = Math.abs(dx) > e.range * 0.71 ? e.dir : Math.abs(dx) < 110 ? -e.dir : 0
    const vy = Math.abs(dy) > 13 ? Math.sign(dy) : 0
    e.x += vx * dt * e.pace
    e.y += vy * dt * e.pace * 0.45
    e.moving = !!(vx || vy)
    if (e.moving) e.step += dt
  }
  projectiles(dt) {
    for (const s of this.shots) {
      s.life -= dt
      if (!s.enemy) {
        if (!s.target?.hp) s.target = this.nearest(s)
        if (s.target) {
          s.dir = Math.sign(s.target.x - s.x) || s.dir
          s.y += clamp(s.target.y - s.y, -dt * 670, dt * 670)
        }
      }
      s.x += s.dir * s.speed * dt
      if (s.enemy) {
        if (distance(s, this.player) < 76) {
          this.injure(s.damage, s.dir)
          this.emit('burst', s)
          s.life = 0
        }
      } else if ((s.target && distance(s, s.target) < 85) || s.x < 12 || s.x > 1588) {
        this.emit('burst', s)
        for (const e of this.enemies) if (e.hp > 0 && distance(e, s) < 328) this.hurt(e, 81, 630, true)
        s.life = 0
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0)
  }
  finish(phase) {
    this.phase = phase
    this.shots = []
    this.emit(phase)
  }
  update(dt, input) {
    if (input.x || input.y || input.attack) this.start()
    if (this.phase !== 'playing') return
    this.clock += dt
    this.chainTime -= dt
    if (this.chainTime <= 0) this.chain = 0
    const p = this.player
    for (const a of [p, ...this.enemies]) {
      a.flash = Math.max(0, a.flash - dt)
      a.stun = Math.max(0, a.stun - dt)
      a.x += a.kb * dt
      a.kb *= Math.exp(-11 * dt)
    }
    p.cooldowns = p.cooldowns.map((t) => Math.max(0, t - dt))
    p.mp = Math.min(this.maxMP, p.mp + this.regen * dt)
    p.invulnerable -= dt
    p.comboTime -= dt
    const target = this.nearest(p)
    let dx = input.x,
      dy = input.y
    const requested = this.queue?.index ?? (input.attack ? 0 : -1)
    if (this.queue && (this.queue.ttl -= dt) <= 0) this.queue = null
    if (requested >= 0) {
      if (
        requested === 0 &&
        target &&
        !dx &&
        !dy &&
        !p.action &&
        (distance(target, p) > 300 || Math.abs(target.y - p.y) > 85)
      ) {
        dx = Math.abs(target.x - p.x) > 170 ? Math.sign(target.x - p.x) : 0
        dy = Math.abs(target.y - p.y) > 20 ? Math.sign(target.y - p.y) : 0
      } else this.act(requested, dx, dy, target)
    }
    p.moving = !p.action && !p.stun && !!(dx || dy)
    if (p.moving) {
      p.dir = Math.sign(dx) || p.dir
      p.x += dx * 475 * dt
      p.y += dy * 212 * dt
      p.step += dt
    }
    if (p.action) this.animateAction(dt)
    confine(p)
    this.projectiles(dt)
    this.enemies = this.enemies.filter((e) => e.hp > 0)
    for (const e of this.enemies) {
      if (!p.hp) return
      this.enemy(e, dt)
      for (const other of this.enemies) {
        if (other === e || e.charge) continue
        const gap = e.x - other.x
        if (Math.abs(gap) < 164 && Math.abs(e.y - other.y) < 65)
          e.x += (gap >= 0 ? 1 : -1) * (164 - Math.abs(gap)) * dt * 3
      }
      confine(e)
    }
    if (!this.enemies.length && p.hp > 0) {
      this.nextIn = (this.nextIn ?? 1.15) - dt
      if (this.nextIn <= 0) {
        this.nextIn = null
        if (++this.wave < this.area.waves.length) this.spawn()
        else this.finish(this.floor === floors.length - 1 ? 'won' : 'clear')
      }
    }
  }
}
