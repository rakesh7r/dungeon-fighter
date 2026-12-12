import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1140, height: 680 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  // Drive the same animation loop and inputs as a real player, without waiting on wall time.
  await page.addInitScript(() => {
    let draw, time
    window.requestAnimationFrame = (fn) => {
      draw = fn
    }
    window.advance = (count) => {
      time ??= performance.now()
      for (let i = 0; i < count; i++) draw((time += 50))
    }
  })
  await page.goto(new URL('../dist/index.html', import.meta.url).href)
  await page.waitForSelector('#loading', { state: 'detached' })
  const advance = (n) => page.evaluate((n) => window.advance(n), n)
  await advance(1)
  await page.keyboard.press('c')
  assert.equal(await page.locator('#panel h2').textContent(), 'Controls')
  await page.keyboard.press('Escape')
  await page.keyboard.down('d')
  await advance(4)
  await page.keyboard.up('d')
  await page.keyboard.press('l')
  await advance(8)
  for (let floor = 0; floor < 3; floor++) {
    await page.keyboard.down('j')
    for (let t = 0; t < 55; t++) {
      if (t % 5 === 1) await page.keyboard.press('k')
      if (t % 15 === 2) await page.keyboard.press('l')
      if (floor === 2 && t >= 16 && t % 2 === 0) await page.keyboard.press('Space')
      await advance(20)
      if (await page.locator('#overlay').isVisible()) break
    }
    await page.keyboard.up('j')
    assert.equal(
      await page.locator('#panel h2').textContent(),
      floor === 2 ? 'Dungeon Conquered' : 'Floor Cleared',
    )
    if (floor < 2) await page.locator('[data-action="0"]').evaluate((button) => button.click())
  }
  assert.deepEqual(errors, [])
  console.log('Completed all floors in Chrome')
} finally {
  await browser.close()
}
