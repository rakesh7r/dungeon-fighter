import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../src/game.js'

const still = { x: 0, y: 0, attack: false }
function simulate(game, seconds, input = still) {
  for (let i = 0; i < 120 * seconds; i++) game.update(1 / 120, input)
}

test('enemies wait for first input, and retry restores the start of the floor', () => {
  const g = new Game()
  simulate(g, 20)
  assert.equal(g.phase, 'ready')
  g.press(3)
  simulate(g, 40)
  assert.equal(g.phase, 'dead')
  assert.ok(g.kills > 0)
  g.retry()
  assert.equal(g.phase, 'ready')
  assert.equal(g.totalKills, 0)
  assert.equal(g.xp, 0)
  assert.equal(g.player.hp, g.maxHP)
  assert.equal(g.player.mp, g.maxMP)
})

test('a dodge cancels a slash, prevents damage, and cannot repeat during recovery', () => {
  const g = new Game()
  g.player.x = 630
  g.press(0)
  simulate(g, 0.05)
  g.press(1)
  simulate(g, 0.1)
  assert.equal(g.player.action.index, 1)
  g.injure(12, -1)
  assert.equal(g.player.hp, g.maxHP)
  simulate(g, 0.29)
  g.press(1)
  assert.equal(g.queue, null)
  g.injure(12, -1)
  assert.equal(g.player.hp, g.maxHP - 12)
})

test('blast homes, damages a group, spends mana and respects cooldown', () => {
  const g = new Game()
  g.enemies[1].x = 976
  g.press(2)
  simulate(g, 0.6)
  assert.ok(g.enemies[0].hp < g.enemies[0].max)
  assert.ok(g.enemies[1].hp < g.enemies[1].max)
  assert.equal(g.enemies[2].hp, g.enemies[2].max)
  assert.ok(g.player.mp < 80)
  g.press(2)
  assert.equal(g.queue, null)
  g.player.mp = 0
  g.press(3)
  assert.equal(g.queue, null)
})

for (const choice of [0, 1, 2])
  test('full run, blessing ' + choice, () => {
    const g = new Game()
    for (let floor = 0; floor < 3; floor++) {
      for (let i = 0; i < 120 * 90; i++) {
        const boss = g.enemies.find((e) => e.type === 'king')
        if (g.enemies.length && !g.player.cooldowns[3] && i % 90 === 0) g.press(3)
        if (g.enemies.length && !g.player.cooldowns[2] && i % 60 === 0) g.press(2)
        if (boss?.charge > 0 && boss.charge < 0.18 && !g.player.cooldowns[1]) g.press(1)
        g.update(1 / 120, { ...still, attack: true })
        if (g.phase !== 'playing') break
      }
      assert.equal(g.kills, g.total)
      assert.equal(g.phase, floor === 2 ? 'won' : 'clear')
      assert.equal(g.floor, floor)
      g.advance(choice)
    }
    assert.equal(g.totalKills, 28)
    assert.equal(g.level, 7)
  })
