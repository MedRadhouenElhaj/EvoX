import { expect, test } from '@playwright/test'
import { open, progress, saved, seed, start } from './helpers'

test('an unreadable save is explained, kept, and only replaced on request', async ({ page }) => {
  const raw = JSON.stringify(seed({ form: 'dragon' }))
  await open(page, { save: raw, button: '' })
  await expect(page.getByRole('heading', { name: 'Your save could not be read' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('current form is unknown')).toBeVisible()
  await page.waitForTimeout(300); expect(await page.evaluate(() => localStorage.getItem('evox.save'))).toBe(raw)
  const dl = page.waitForEvent('download'); await page.getByRole('button', { name: 'Download the old save' }).click(); expect((await dl).suggestedFilename()).toContain('evox')
  await page.getByRole('button', { name: 'Start a new game' }).click()
  expect(await page.evaluate(() => localStorage.getItem('evox.save.unreadable'))).toBe(raw); expect((await saved(page)).progress.form).toBe('slime')
})
test('a version 1 save is migrated', async ({ page }) => {
  await open(page, { save: { version: 1, form: 'armored1', forms: ['slime', 'armored1'], diet: { beetle: 7, frog: 0, spider: 0 }, biomass: 4, health: 80 }, button: 'Continue' })
  expect(await progress(page)).toMatchObject({ form: 'armored1', biomass: 4, health: 80 }); expect((await saved(page)).version).toBe(2)
})
test('blocked storage still plays and says progress cannot be saved', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } }))
  const errors = await open(page); await expect(page.getByText('Progress cannot be saved')).toBeVisible(); expect(errors).toEqual([])
})
test('full storage shows the same warning', async ({ page }) => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') } })
  await open(page); await expect(page.getByText('Progress cannot be saved')).toBeVisible()
})
test('new game asks first, and cancelling keeps progress', async ({ page }) => {
  await open(page, { save: seed({ biomass: 9 }), button: 'Continue' })
  await page.getByRole('button', { name: 'Pause' }).click(); await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('button', { name: 'Keep my progress' }).click(); expect((await progress(page)).biomass).toBe(9)
  await page.getByRole('button', { name: 'New game' }).click(); await page.getByRole('button', { name: 'Erase and start over' }).click()
  expect((await progress(page)).biomass).toBe(0); expect((await saved(page)).progress.biomass).toBe(0)
})
test('a failed model shows a retry that recovers', async ({ page }) => {
  let fail = true
  await page.route('**/models/frog.glb', r => (fail ? r.abort() : r.continue()))
  await page.goto('/'); await expect(page.getByText('Missing: frog')).toBeVisible({ timeout: 30_000 })
  fail = false; await page.getByRole('button', { name: 'Try again' }).click(); await start(page)
})
test('graphics settings apply, persist, and low quality uses the opaque jelly', async ({ page }) => {
  await open(page); await page.keyboard.press('Escape')
  await page.getByLabel('Graphics').selectOption({ label: 'Low' })
  expect(await page.evaluate(() => { const v = window.__evox.view; return [v.quality, v.sun.castShadow, v.forms.get('slime').jelly[0].material.transparent] })).toEqual(['low', false, false])
  await page.reload(); await start(page, 'Continue'); expect(await page.evaluate(() => window.__evox.view.quality)).toBe('low')
})
