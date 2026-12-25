import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { open, player, seed } from './helpers'

const centre = async (p: Page, s: string) => { const b = (await p.locator(s).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
const touch = (c: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', pts: { x: number; y: number; id: number }[]) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts })

test('stick and attack work together, and cancelled touches release everything', async ({ page }) => {
  const errors = await open(page), cdp = await page.context().newCDPSession(page)
  await expect(page.locator('.stick')).toBeVisible()
  const a = await player(page), atk = await centre(page, '.act.attack'), s = { x: 120, y: 250 }
  await touch(cdp, 'touchStart', [{ ...s, id: 1 }]); await touch(cdp, 'touchMove', [{ x: s.x, y: s.y - 60, id: 1 }])
  await touch(cdp, 'touchStart', [{ x: s.x, y: s.y - 60, id: 1 }, { ...atk, id: 2 }])
  await expect.poll(async () => a.z - (await player(page)).z).toBeGreaterThan(1.2)
  expect(await page.evaluate(() => window.__evox.controls.read())).toMatchObject({ x: 0, z: -1, attack: true })
  await touch(cdp, 'touchCancel', []); await expect.poll(() => page.evaluate(() => window.__evox.controls.idle)).toBe(true)
  const b = await player(page); await page.waitForTimeout(300); expect(Math.abs((await player(page)).z - b.z)).toBeLessThan(0.05)
  // Rotating mid-drag also releases the stick.
  await touch(cdp, 'touchStart', [{ ...s, id: 3 }]); await touch(cdp, 'touchMove', [{ x: s.x + 50, y: s.y, id: 3 }])
  await page.setViewportSize({ width: 390, height: 750 })
  await expect.poll(() => page.evaluate(() => window.__evox.controls.idle)).toBe(true)
  await touch(cdp, 'touchEnd', [])
  expect(errors).toEqual([])
})
for (const [name, size] of [['landscape', { width: 750, height: 342 }], ['portrait', { width: 390, height: 664 }], ['small landscape', { width: 568, height: 320 }]] as const)
  test(`controls are at least 48 px, on screen and clear of each other in ${name}`, async ({ page }) => {
    await page.setViewportSize(size)
    await open(page, { save: seed({ form: 'tideshell', unlocked: ['slime', 'armored1', 'amphibious1', 'tideshell'], purchased: ['slime', 'armored1', 'amphibious1', 'tideshell'], diet: { beetle: 12, frog: 12, spider: 0 }, biomass: 20 }, []), button: 'Continue' })
    const sel = ['.act.attack', '.act.ability', '.act.second', '.evolve-btn', '.round'], box = []
    await expect(page.locator('.evolve-btn')).toBeVisible()
    for (const s of sel) { const b = (await page.locator(s).boundingBox())!; expect(Math.min(b.width, b.height), s).toBeGreaterThanOrEqual(48); expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(size.width); expect(b.y + b.height).toBeLessThanOrEqual(size.height); box.push(b) }
    for (const s of ['.stats', '.map', '.base', '.hint']) box.push((await page.locator(s).boundingBox())!)
    for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const a = box[i], b = box[j]; expect(a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1, `${i} overlaps ${j}`).toBe(false) }
    await page.locator('.evolve-btn').tap(); await page.locator('[data-form=slime] button').tap()
    expect(await page.evaluate(() => window.__evox.sim.progress.form)).toBe('slime')
  })
