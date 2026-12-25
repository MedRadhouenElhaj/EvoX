// Measures real frame times, draw calls and transfer in the installed Chrome. Run with nothing else busy.
import { chromium } from '@playwright/test'
import os from 'node:os'
const spots = { hollow: [0, 32], haven: [0, -28], grove: [-34, 36], pond: [24, 12], thicket: [-42, -6], rocks: [28, -14], meadow: [4, 62], ember: [54, -42], gale: [-50, -48], arena: [2, -62] }
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage()
await p.goto('http://127.0.0.1:5199')
await p.getByRole('button', { name: 'Play' }).click({ timeout: 30000 })
const gpu = await p.evaluate(() => { const g = __evox.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?' })
console.log(`${os.cpus()[0].model}, ${gpu}\nChrome ${b.version()}, 1440x900 at 2x`)
for (const q of ['high', 'low']) {
  await p.evaluate(q => { const e = __evox; e.skipIntro(); e.settings.quality = q; e.view.setPixelScale(1); e.view.setQuality(q) }, q)
  for (const [n, [x, z]] of Object.entries(spots)) {
    const r = await p.evaluate(async ([x, z]) => {
      const e = __evox; Object.assign(e.sim.player, { x, z }); e.view.focus.set(x, 0, z)
      const keep = setInterval(() => (e.sim.progress.health = 100), 100)
      await new Promise(r => setTimeout(r, 500))
      const d = []; let calls = 0, last = performance.now()
      while (d.length < 120) { await new Promise(requestAnimationFrame); const t = performance.now(); d.push(t - last); last = t; calls = Math.max(calls, e.view.renderer.info.render.calls) }
      clearInterval(keep); d.sort((a, b) => a - b)
      return { avg: d.reduce((a, b) => a + b) / d.length, p95: d[Math.floor(d.length * 0.95)], calls, tris: e.view.renderer.info.render.triangles }
    }, [x, z])
    console.log(`${q.padEnd(5)} ${n.padEnd(8)} ${(1000 / r.avg).toFixed(0).padStart(3)} fps  p95 ${r.p95.toFixed(1)} ms  max draws ${r.calls}  ${(r.tris / 1000).toFixed(0)}k tris`)
  }
}
const mem = await p.evaluate(() => { const i = __evox.view.renderer.info.memory; return `${i.geometries} geometries, ${i.textures} textures, JS heap ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB` })
console.log(mem)
await b.close()
