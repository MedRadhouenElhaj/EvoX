import { BALANCE as B } from './data/balance'
import { MAP } from './data/world'
import { Controls } from './input/input'
import { Assets } from './render/assets'
import { View, type Quality } from './render/view'
import { SaveStore, defaultSettings } from './save/save'
import { newProgress } from './sim/progression'
import { NO_INPUT, Sim } from './sim/sim'
import { UI } from './ui/ui'

const canvas = document.querySelector<HTMLCanvasElement>('#view')!
const ui = new UI(document.querySelector<HTMLElement>('#ui')!)
const controls = new Controls(canvas)
const assets = new Assets()
const store = new SaveStore(() => localStorage)

let sim = new Sim()
let settings = defaultSettings()
let taught: string[] = []
let view: View
let playing = false
let intro = 0
let introOn = false
let victoryIn = 0
let checkpoint = 0
let moved = 0
/** Brief freeze on impact, so bites and gulps land with weight. */
let hitStop = 0
const stats = { fps: 0, frame: 0, worst: 0, auto: 'high' as Quality, scale: 1 }

const save = () => store.save(sim.progress, settings, taught)
const paused = () => !playing || ui.open || document.hidden

function applySettings() {
  view.shakeOn = settings.shake && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const q = settings.quality === 'auto' ? stats.auto : settings.quality
  view.setPixelScale(settings.quality === 'auto' ? stats.scale : 1)
  view.setQuality(q)
  ui.setTouch(settings.touch === 'on' || (settings.touch === 'auto' && (touched || matchMedia('(pointer: coarse)').matches)))
}
let touched = false
controls.onTouch = () => { if (!touched) { touched = true; applySettings() } }

function teach(step: string) { if (!taught.includes(step)) { taught.push(step); save() } }

function resume() { ui.close(); controls.clear(); controls.enabled = true; acc = 0 }
function openPause() {
  endIntro()
  if (!playing || ui.open) return
  controls.clear(); controls.enabled = false
  save()
  ui.pause(settings, s => { settings = s; applySettings(); save() }, resume, confirmFresh)
}
function openEvolution() {
  if (!playing || ui.open || !sim.canEvolve) return
  controls.clear(); controls.enabled = false
  const show = () => ui.evolution(sim, id => { if (sim.evolve(id) === null) { pump(); teach('evolve'); resume() } else show() }, id => { sim.toggleMutation(id); pump(); show() }, resume)
  show()
}
function confirmFresh() {
  const back = () => { ui.close(); if (playing) { openPause() } else showTitle(true) }
  ui.dialog('Start a new game?', 'This erases your saved forms, biomass and diet knowledge. It cannot be undone.', [{ label: 'Keep my progress', kind: 'main', act: back }, { label: 'Erase and start over', kind: 'bad', act: () => { store.clear(); taught = []; begin(new Sim(newProgress(), Date.now()), true) } }])
}
function begin(s: Sim, fresh: boolean) {
  sim = s
  sim.player.facing = 0
  view.snapshot(sim)
  playing = true
  victoryIn = 0; moved = 0
  save()
  ui.showHud(true)
  resume()
  // Opening glance at the lair, skipped by any input.
  if (fresh) { introOn = true; intro = 5.2; ui.showHud(false); ui.setCaption('The Bramble Boar rules the north of this woodland.') }
}
function endIntro() { if (!introOn) return; introOn = false; intro = 0; view.lookAt = null; ui.setCaption(null); ui.showHud(true) }
controls.onAny = endIntro
controls.onKey = code => {
  if (code === 'Escape') { if (!playing) return; if (ui.open) { if (!victoryIn) resume() } else openPause() }
  if (code === 'KeyQ' && intro <= 0) { if (document.querySelector('.evo')) resume(); else openEvolution() }
}
ui.onPause = openPause
ui.onEvolve = openEvolution

function showTitle(hasSave: boolean) {
  const start = () => begin(hasSave ? new Sim(sim.progress, Date.now()) : new Sim(newProgress(), Date.now()), !hasSave)
  ui.title(hasSave, start, confirmFresh)
}

let last = performance.now(), acc = 0, slowFor = 0, fastFrames = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const real = Math.min(0.25, (now - last) / 1000)
  last = now
  stats.frame += (real * 1000 - stats.frame) * 0.05
  stats.fps = 1000 / Math.max(1, stats.frame)
  if (intro > 0) {
    intro -= real
    view.lookAt = intro > 2.2 ? { x: 0, z: MAP.arena.z + 3 } : null
    if (intro <= 0) endIntro()
  }
  const stop = paused() || intro > 0
  hitStop = Math.max(0, hitStop - real)
  if (!stop && hitStop === 0) {
    // Cap catch-up so a long interruption never fast-forwards the fight.
    acc = Math.min(acc + real, B.step * B.maxCatchUpSteps)
    while (acc >= B.step) {
      acc -= B.step
      view.snapshot(sim)
      const i = sim.player.alive ? controls.read() : NO_INPUT
      sim.step(B.step, i)
      controls.consumed()
      if (i.x || i.z) { moved += B.step; if (moved > 0.8) teach('move') }
      pump()
      if (paused()) break
    }
    checkpoint += real
    if (checkpoint > 10) { checkpoint = 0; save() }
    if (victoryIn > 0 && (victoryIn -= real) <= 0) { controls.clear(); controls.enabled = false; ui.victory(sim, () => { victoryIn = 0; resume() }) }
  }
  pump()
  view.update(sim, stop ? 1 : acc / B.step, Math.min(real, 0.05), stop)
  ui.update(sim, view, stop ? 0 : real, store.ok || store.locked, taught)
  adapt(real, stop)
}

function pump() {
  for (const e of sim.drain()) {
    view.handle(e, sim)
    ui.handle(e, sim)
    if (e.type === 'save') save()
    if (e.type === 'hit' && !e.poison) { teach('attack'); hitStop = 0.05 }
    if (e.type === 'gulp') { teach('attack'); teach('inhale'); hitStop = 0.07 }
    if (e.type === 'consume') teach('consume')
    if (e.type === 'ability') teach('ability')
    if (e.type === 'victory') victoryIn = 2.6
    if (e.type === 'death') controls.clear()
  }
}

/** Automatic quality: lower render scale first, then shadows and foliage. Input handling is never touched. */
function adapt(real: number, stop: boolean) {
  if (settings.quality !== 'auto' || stop || document.hidden) { slowFor = 0; return }
  slowFor = real > 1 / 42 ? slowFor + real : Math.max(0, slowFor - real * 1.5)
  fastFrames++
  if (slowFor < 2 || fastFrames < 90) return
  slowFor = 0; fastFrames = 0
  if (stats.scale > 0.75) stats.scale -= 0.15
  else if (stats.auto !== 'low') { stats.auto = stats.auto === 'high' ? 'medium' : 'low'; stats.scale = 1 }
  else return
  applySettings()
}

async function boot() {
  const r = store.load()
  if (r.kind === 'ok') { settings = r.data.settings; taught = r.data.taught; sim = new Sim(r.data.progress, Date.now()) }
  const bar = ui.loading(), failed = await assets.load(bar, ['slime', sim.progress.form])
  if (failed.length) {
    ui.dialog('Some of the woodland did not load', `Missing: ${failed.join(', ')}. Check your connection and try again. Your saved progress is not affected.`, [{ label: 'Try again', kind: 'main', act: () => void boot() }])
    return
  }
  try { view = new View(canvas, assets) } catch (e) {
    console.warn(e)
    ui.dialog('3D graphics are unavailable', 'EvoX needs WebGL 2. Turn on hardware acceleration or try another browser.', [{ label: 'Reload', kind: 'main', act: () => location.reload() }])
    return
  }
  view.build()
  addEventListener('resize', () => { controls.clear(); view.resize() })
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); ui.dialog('The graphics stopped', 'Your progress is saved. Reload to continue.', [{ label: 'Reload', kind: 'main', act: () => location.reload() }]) })
  addEventListener('blur', () => { if (playing && intro <= 0 && !ui.open) openPause() })
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { save(); openPause() } })
  addEventListener('pagehide', () => { if (playing) save() })
  controls.bindStick(ui.stick, ui.base, ui.knob)
  controls.bindButton(ui.attack, 'attack')
  controls.bindButton(ui.ability, 'ability')
  controls.bindButton(ui.ability2, 'ability2')

  applySettings()
  view.snapshot(sim)
  if (r.kind === 'unreadable') recovery(r.raw, r.reason)
  else showTitle(r.kind === 'ok')
  requestAnimationFrame(t => { last = t; frame(t) })
  void assets.rest()
}

function recovery(raw: string, reason: string) {
  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
    a.download = 'evox-unreadable-save.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }
  ui.dialog('Your save could not be read', `Reason: ${reason}. Nothing has been deleted.\nStarting a new game keeps a copy of the old save in this browser. You can also download it first.`, [
    { label: 'Try reading it again', kind: 'main', act: () => location.reload() }, { label: 'Download the old save', act: download },
    { label: 'Start a new game', act: () => { if (store.setAside(raw)) begin(new Sim(newProgress(), Date.now()), true); else ui.toast('The old save could not be copied, so it was left in place.', 'warn', 'var(--danger)', 5000) } },
  ])
}

if (import.meta.env.DEV) Object.assign(window, { __evox: { get sim() { return sim }, get view() { return view }, get settings() { return settings }, get taught() { return taught }, stats, controls, ui, save, skipIntro: endIntro } })
void boot()
