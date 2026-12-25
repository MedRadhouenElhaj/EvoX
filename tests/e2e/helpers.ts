import { expect, type Page } from '@playwright/test'

export type Hook = { sim: any; view: any; stats: any; ui: any; controls: any; settings: any; taught: string[]; save(): void; skipIntro(): void }
declare global { interface Window { __evox: Hook } }

/** Opens the game, starts it, and fails the test on any console or page error. */
export async function open(page: Page, opts: { save?: unknown; button?: string } = {}) {
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(e.message))
  if (opts.save !== undefined) await page.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('evox.save', s); sessionStorage.setItem('seeded', '1') } }, typeof opts.save === 'string' ? opts.save : JSON.stringify(opts.save))
  await page.goto('/')
  if (opts.button !== '') await start(page, opts.button)
  return errors
}
export async function start(page: Page, button = 'Play') {
  await page.getByRole('button', { name: button, exact: true }).click({ timeout: 30_000 })
  await page.evaluate(() => window.__evox.skipIntro())
  await expect(page.locator('.hud')).not.toHaveClass(/off/)
}
export const player = (page: Page) => page.evaluate(() => { const p = window.__evox.sim.player; return { x: p.x, z: p.z, moving: p.moving, alive: p.alive } })
export const progress = (page: Page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__evox.sim.progress)))
export const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('evox.save')!))
export const seed = (over: object = {}, taught = ['move', 'attack', 'inhale', 'consume', 'evolve', 'ability']) => ({ version: 5, savedAt: 1, resume: 'hollow', taught, settings: { quality: 'auto', shake: true, touch: 'auto' },
  progress: { form: 'slime', unlocked: ['slime'], purchased: ['slime'], biomass: 0, health: 100, victory: false, elders: [], mantis: 0, mutations: [], ...over, diet: { beetle: 0, frog: 0, spider: 0, salamander: 0, moth: 0, ...(over as any).diet } } })
/** Leaves one creature in front of the player in a quiet spot outside the hollow. */
export const stage = (page: Page, species: string, hp: number) => page.evaluate(([sp, h]) => {
  const { sim, view } = window.__evox, c = sim.creatures.find((q: any) => q.species === sp)
  sim.creatures = [c]
  Object.assign(sim.player, { x: 0, z: 15, facing: Math.PI })
  Object.assign(c, { x: 0, z: 13.6, health: h, mood: 'recover', t: 30 })
  view.focus.set(0, 0, 15)
}, [species, hp] as const)
