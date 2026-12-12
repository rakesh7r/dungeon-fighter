import './style.css'
import { Game, skills, floors } from './game.js'
import { Renderer, loadArt } from './renderer.js'
import * as audio from './audio.js'

const $ = (sel) => document.querySelector(sel)
const arena = $('#arena'),
  overlay = $('#overlay'),
  panel = $('#panel')
const render = new Renderer(arena, await loadArt())
const held = new Set()
const axes = { x: 0, y: 0 }
let attack = false,
  menu = '',
  toastTime = 0,
  finishTime = 0
let game = new Game(onEvent)
function toast(message, duration = 1.4) {
  $('#toast').textContent = message
  toastTime = duration
}
function onEvent(kind, data) {
  render.event(kind, data)
  audio.sound(kind, data)
  if (kind === 'level') toast('Level ' + game.level + '  •  +15% Power')
  if (kind === 'denied') toast(data.mana ? 'Not enough mana' : skills[data.index].name + ' recharging', 0.72)
  if (['won', 'clear', 'dead'].includes(kind)) finishTime = 0.65
  if (kind === 'enter') toast('')
}
$('.skills').innerHTML = skills
  .map(
    (s) => `
  <button class="skill" aria-label="${s.name}, ${s.key}" title="${s.tip} ${s.cost ? s.cost + ' MP' : ''}">
    <div class="icon"><div class="art"></div><div class="shade"></div><kbd>${s.key}</kbd></div>
    <strong>${s.name}</strong>
  </button>`,
  )
  .join('')
const buttons = [...document.querySelectorAll('.skill')]
function label(el, value) {
  if (el.textContent !== value) el.textContent = value
}
function updateHUD() {
  const p = game.player
  label($('#level'), 'Lv. ' + game.level)
  label($('#floor'), 'FLOOR ' + String(game.floor + 1).padStart(2, '0'))
  label($('h1'), game.area.name)
  label($('#kills'), game.kills + ' / ' + game.total)
  for (const [key, value, max] of [
    ['health', p.hp, game.maxHP],
    ['mana', p.mp, game.maxMP],
    ['experience', game.xp, game.goal],
  ]) {
    const el = $('.' + key)
    const fill = el.querySelector('i')
    if (key === 'experience') fill.style.width = (value / max) * 100 + '%'
    else fill.style.transform = 'scaleX(' + value / max + ')'
    label(el.querySelector('span'), Math.floor(value) + ' / ' + max)
  }
  for (const [index, b] of buttons.entries()) {
    const t = p.cooldowns[index],
      s = skills[index]
    const shade = b.querySelector('.shade')
    shade.style.setProperty('--cd', Math.min(100, (100 * t) / game.cooldown(index)) + '%')
    label(shade, t > 0 && index !== 0 ? (t > 1 ? Math.ceil(t).toString() : t.toFixed(1)) : '')
    b.classList.toggle('low', p.mp < s.cost)
  }
  const combo = $('#combo')
  if (combo.dataset.chain !== String(game.chain)) {
    combo.dataset.chain = game.chain
    combo.innerHTML = game.chain >= 2 ? '<b>' + game.chain + '</b> HIT' + (game.chain > 1 ? 'S' : '') : ''
  }
}
function resetInputs() {
  attack = false
  held.clear()
  axes.x = axes.y = 0
  $('#stick i').style.transform = ''
  game.queue = null
}
function open(mode) {
  resetInputs()
  menu = mode
  overlay.hidden = !mode
  if (!mode) return
  let content = ''
  const button = (id, text, primary = false) =>
    '<button data-action="' + id + '" class="' + (primary ? 'primary' : '') + '">' + text + '</button>'
  const heading = (tag, title) => '<div class="floor"><i></i>' + tag + '<i></i></div><h2>' + title + '</h2>'
  if (mode === 'pause') {
    content =
      heading('RIFTBOUND', 'Game Paused') +
      button('resume', 'Resume', true) +
      button('help', 'Controls') +
      button('retry', 'Restart floor')
  } else if (mode === 'help') {
    content =
      heading('RIFTBOUND', 'Controls') +
      `<dl>
      <dt>Move</dt><dd>WASD, arrow keys or the touch stick.</dd>
      <dt>Slash</dt><dd>Hold J, left click or the skill to chase and chain three strikes. Each hit returns 5 MP.</dd>
      <dt>Dash</dt><dd>Space or Shift. Dodge through red attack zones using your movement direction.</dd>
      <dt>Void Blast</dt><dd>K or Q. Fire a tracking orb that explodes for area damage. 25 MP.</dd>
      <dt>Eclipse</dt><dd>L or E. Strike all monsters four times while invulnerable. 60 MP.</dd>
      <dt>Game</dt><dd>Esc pauses. M toggles sound.</dd>
    </dl><p>Defeat each wave to descend. Gaining a level increases power and maximum health, restores 38 HP and refills mana.</p>` +
      button('resume', 'Back to game', true)
  } else if (mode === 'clear') {
    content =
      heading('FLOOR 0' + (game.floor + 1), 'Floor Cleared') +
      '<p>Choose a blessing and enter ' +
      floors[game.floor + 1].name +
      ' with full health and mana.</p>' +
      button('0', 'Fury<span>+22% attack power</span>') +
      button('1', 'Vitality<span>+60 maximum HP</span>') +
      button('2', 'Focus<span>+35 max MP, +6 MP per second and 18% shorter spell cooldowns</span>')
  } else {
    const won = mode === 'won'
    content =
      heading(won ? 'VICTORY' : 'FLOOR 0' + (game.floor + 1), won ? 'Dungeon Conquered' : 'Hunter Fallen') +
      '<p>Level ' +
      game.level +
      ' &nbsp; · &nbsp; ' +
      game.totalKills +
      ' kills &nbsp; · &nbsp; Best combo ' +
      game.bestChain +
      '</p>' +
      (won ? '' : button('retry', 'Retry floor', true)) +
      button('restart', 'New run', won)
  }
  panel.innerHTML = content
  panel.querySelector('button').focus({ preventScroll: true })
}
function pause() {
  if (menu === 'pause' || menu === 'help') open('')
  else if (!menu && !finishTime) open('pause')
}
function toggleSound() {
  audio.toggle()
  $('#sound').classList.toggle('off', audio.muted)
  $('#sound').title = audio.muted ? 'Unmute (M)' : 'Mute (M)'
  $('#sound').setAttribute('aria-label', audio.muted ? 'Unmute sound' : 'Mute sound')
}
panel.onclick = (e) => {
  const el = e.target.closest('button')
  if (!el) return
  audio.unlock()
  audio.sound('ui')
  const act = el.dataset.action
  if (act === 'help') return open('help')
  if (act === 'restart') game = new Game(onEvent)
  if (act === 'retry') game.retry()
  if (['0', '1', '2'].includes(act)) game.advance(Number(act))
  open('')
}
$('#pause').onclick = pause
$('#controls').onclick = () => {
  if (!finishTime) open('help')
}
$('#sound').onclick = toggleSound
const aliases = { KeyJ: 0, Space: 1, ShiftLeft: 1, ShiftRight: 1, KeyK: 2, KeyQ: 2, KeyL: 3, KeyE: 3 }
const moveKeys = ['KeyA', 'KeyW', 'KeyD', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    pause()
    return
  }
  if (e.code === 'KeyM') {
    toggleSound()
    return
  }
  if (menu) return
  if (e.code === 'KeyC') {
    if (!finishTime) open('help')
    return
  }
  if (!(e.code in aliases) && !moveKeys.includes(e.code)) return
  e.preventDefault()
  audio.unlock()
  held.add(e.code)
  if (e.code in aliases) game.press(aliases[e.code])
})
window.addEventListener('keyup', (e) => held.delete(e.code))
window.addEventListener('blur', () => {
  resetInputs()
  if (game.phase === 'playing' && !menu) open('pause')
})
for (const [index, b] of [...buttons, arena].entries()) {
  const id = index % 4
  b.onpointerdown = (e) => {
    if (e.button !== 0 || menu) return
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    audio.unlock()
    if (id === 0) attack = true
    game.press(id)
  }
  b.onlostpointercapture = () => {
    if (id === 0) attack = false
  }
  if (b !== arena)
    b.onclick = (e) => {
      if (e.detail === 0 && !menu) {
        audio.unlock()
        game.press(id)
      }
    }
}
const stick = $('#stick')
function stickMove(e) {
  if (!stick.hasPointerCapture(e.pointerId)) return
  const r = stick.getBoundingClientRect()
  const x = e.clientX - r.left - r.width / 2,
    y = e.clientY - r.top - r.height / 2
  const length = Math.max(Math.hypot(x, y), 0.28 * r.width)
  axes.x = Math.abs(x / length) > 0.27 ? x / length : 0
  axes.y = Math.abs(y / length) > 0.27 ? y / length : 0
  $('#stick i').style.transform =
    'translate(' + (x / length) * r.width * 0.32 + 'px,' + (y / length) * r.height * 0.32 + 'px)'
}
stick.onpointerdown = (e) => {
  audio.unlock()
  stick.setPointerCapture(e.pointerId)
  stickMove(e)
}
stick.onpointermove = stickMove
stick.onlostpointercapture = () => {
  axes.x = axes.y = 0
  $('#stick i').style.transform = ''
}
window.addEventListener('resize', () => {
  render.resize()
  render.draw(game)
})
const down = (...keys) => Number(keys.some((k) => held.has(k)))
let last = performance.now()
function frame(now) {
  const dt = Math.min(0.064, (now - last) / 1000)
  last = now
  if (!menu) {
    render.tick(dt)
    if (toastTime > 0 && (toastTime -= dt) <= 0) toast('', 0)
    if (finishTime > 0 && (finishTime -= dt) <= 0) {
      finishTime = 0
      open(game.phase)
    }
    const input = {
      x: axes.x || down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
      y: axes.y || down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp'),
      attack: attack || held.has('KeyJ'),
    }
    let remain = dt
    while (remain > 0) {
      const step = Math.min(remain, 1 / 120)
      if (render.hitStop > 0) render.hitStop -= step
      else game.update(step, input)
      remain -= step
    }
    render.draw(game)
    if (game.phase === 'playing') audio.score(game.floor)
    updateHUD()
  }
  requestAnimationFrame(frame)
}
await document.fonts.ready
$('#loading').remove()
requestAnimationFrame(frame)
