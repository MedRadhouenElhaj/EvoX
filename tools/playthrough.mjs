// Plays whole runs in real Chrome through real input events. Usage: node tools/playthrough.mjs [shots dir]
import { chromium, devices } from '@playwright/test'
const shots = process.argv[2]
const runs = [['phoenix', ['ember1', 'winged1', 'cinderwing', 'cinderwing3'], 'keys'], ['bulwark', ['armored1', 'amphibious1', 'tideshell', 'tideshell3'], 'touch'], ['tempest', ['winged1', 'winged2', 'winged3'], 'keys']]
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const results = await Promise.all(runs.map(async ([diet, goals, mode]) => {
  const { defaultBrowserType, ...phone } = devices['iPhone 14 landscape']
  const c = await b.newContext(mode === 'touch' ? phone : { viewport: { width: 1100, height: 660 } }), p = await c.newPage(), errors = []
  p.on('console', m => m.type() === 'error' && errors.push(m.text())); p.on('pageerror', e => errors.push(e.message))
  await p.goto('http://127.0.0.1:5199'); await p.getByRole('button', { name: 'Play' }).click({ timeout: 30000 })
  await p.waitForTimeout(6000) // watch the opening shot through
  await p.evaluate(async a => {
    const { RunBot } = await import('/tests/unit/bot.ts'), sim = __evox.sim
    window.want = null; window.deaths = 0
    // The bot may only ask to evolve; the click happens in the real menu.
    const eyes = Object.create(sim, { evolve: { value: id => { window.want = id } } })
    const bot = new RunBot(eyes, a)
    window.think = () => { window.want = null; const i = bot.input(); return { ...i, want: window.want, won: sim.progress.victory, time: sim.time, form: sim.progress.form, open: __evox.ui.open } }
  }, goals)
  const cdp = await c.newCDPSession(p), held = new Set(), box = async s => { const r = await p.locator(s).boundingBox(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 } }
  const S = { x: 130, y: p.viewportSize().height - 90 }, atk = mode === 'touch' ? await box('.act.attack') : null
  let abil = null, abil2 = null, down = [], ended = 'timeout', form = 'slime', t = {}, stuck = 0
  const key = async (k, on) => { if (on === held.has(k)) return; on ? held.add(k) : held.delete(k); await (on ? p.keyboard.down(k) : p.keyboard.up(k)) }
  const fingers = async i => {
    const next = []
    if (Math.hypot(i.x, i.z) > 0.1) { const l = Math.max(1, Math.hypot(i.x, i.z)); next.push({ id: 1, x: S.x + (i.x / l) * 52, y: S.y + (i.z / l) * 52 }) }
    if (i.attack) next.push({ id: 2, ...atk })
    if (i.ability && abil) next.push({ id: 3, ...abil })
    if (i.ability2 && abil2) next.push({ id: 4, ...abil2 })
    const same = next.length === down.length && next.every(n => down.some(d => d.id === n.id))
    if (same) { if (next.length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: next }) }
    else {
      if (down.length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      const base = next.map(n => (n.id === 1 ? { id: 1, ...S } : n))
      for (let k = 1; k <= base.length; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: base.slice(0, k) })
      if (next.length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: next })
    }
    down = next
  }
  const release = () => (mode === 'touch' ? fingers({ x: 0, z: 0 }) : Promise.all([...held].map(k => key(k, false))))
  for (const end = Date.now() + 1200000; Date.now() < end; ) {
    const i = await p.evaluate(() => think()); t = i
    if (i.won) { ended = 'won'; break }
    if (i.want) {
      await release()
      const btn = p.locator('.evolve-btn'); if (!(await btn.isVisible())) { stuck ||= Date.now(); if (Date.now() - stuck > 20000) { ended = 'STUCK: no Evolve button'; break } continue }
      stuck = 0
      mode === 'touch' ? await btn.tap() : await btn.click()
      if (/^[a-z]+3?$/.test(i.want) && !/^(armored|amphibious|venomous|ember|winged)/.test(i.want)) { const tab = p.getByRole('tab', { name: 'Hybrids' }); mode === 'touch' ? await tab.tap() : await tab.click() }
      const f = p.locator(`[data-form=${i.want}] button`); mode === 'touch' ? await f.tap() : await f.click()
      await p.waitForTimeout(500); form = i.want; abil = await box('.act.ability').catch(() => null); abil2 = (await p.locator('.act.second').isVisible()) ? await box('.act.second') : null
      console.log(`${diet}: evolved to ${i.want} at ${(i.time / 60).toFixed(1)} min`); continue
    }
    if (mode === 'touch') await fingers(i)
    else { await key('w', i.z < -0.38); await key('s', i.z > 0.38); await key('a', i.x < -0.38); await key('d', i.x > 0.38); await key('Space', i.attack); await key('e', i.ability); await key('r', !!i.ability2) }
    await p.waitForTimeout(35)
  }
  await release()
  if (shots) await p.screenshot({ path: `${shots}/run_${diet}.png` })
  let after = ''
  if (ended === 'won') {
    await p.getByRole('button', { name: 'Keep exploring' }).click({ timeout: 10000 })
    await p.reload(); await p.getByRole('button', { name: 'Continue' }).click({ timeout: 30000 })
    after = await p.evaluate(() => { const g = __evox.sim.progress; return `reloaded: victory ${g.victory}, ${g.form}, diet ${JSON.stringify(g.diet)}, boar gone ${!__evox.sim.boar}` })
  }
  return `${diet} (${mode}): ${ended} after ${(t.time / 60).toFixed(1)} min as ${form}; ${after}; errors ${errors.length} ${errors.join(' | ')}`
}))
console.log(results.join('\n')); await b.close()
process.exit(results.every(r => r.includes(': won')) ? 0 : 1)
