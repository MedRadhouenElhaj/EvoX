import './ui.css'
import { BALANCE as B } from '../data/balance'
import { BRANCHES, BRANCH_ABILITY, BRANCH_DIET, DIETS, FORMS, FORM_IDS, HYBRIDS, type Branch, type Diet, type FormId } from '../data/forms'
import { ELDERS, SPECIES, type SpeciesId } from '../data/species'
import { HAVENS, MAP, dist, nearestHaven, type Vec } from '../data/world'
import { MUTATIONS, MUTATION_IDS } from '../data/mutations'
import { evolveBlock, learned, missing, mutationCount, price, slots, wears } from '../sim/progression'
import type { Sim, SimEvent } from '../sim/sim'
import type { View } from '../render/view'
import type { Settings } from '../save/save'
import { ICONS, type IconId } from './icons'

const NAME: Record<Branch, string> = { armored: 'Armored', amphibious: 'Amphibious', venomous: 'Venomous', ember: 'Ember', winged: 'Winged' }
const BRANCH = Object.fromEntries(BRANCHES.map(b => [b, { name: NAME[b], diet: BRANCH_DIET[b], icon: BRANCH_ABILITY[b] as IconId }])) as Record<Branch, { name: string; diet: Diet; icon: IconId }>
const PLURAL: Record<Diet, string> = { beetle: 'beetles', frog: 'frogs', spider: 'spiders', salamander: 'salamanders', moth: 'moths' }
const ABILITY_NAME = { charge: 'Charge', leap: 'Leap', venom: 'Venom', flame: 'Flame', gust: 'Tornado' }
const ABILITY_VERB = { charge: 'charge', leap: 'leap', venom: 'spit venom', flame: 'breathe fire', gust: 'send out a tornado' }
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const color = (b: Branch | null) => `var(--${b ?? 'jelly'})`
const stageName = (id: FormId) => { const f = FORMS[id]; return f.hybrid ? f.name : f.branch ? `${BRANCH[f.branch].name} ${['', 'I', 'II', 'Apex'][f.stage]}` : 'Base form' }
const ELDER_NAME = Object.fromEntries(ELDERS.map(e => [SPECIES[e].elder!, SPECIES[e].name])) as Record<Diet, string>

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '', parent?: HTMLElement) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html) e.innerHTML = html
  parent?.append(e)
  return e
}
interface Float { el: HTMLElement; x: number; y: number; z: number; t: number }
interface Choice { label: string; kind?: 'main' | 'bad'; act: () => void }

export class UI {
  hud: HTMLElement; attack: HTMLButtonElement; ability: HTMLButtonElement; ability2: HTMLButtonElement
  stick: HTMLElement; base: HTMLElement; knob: HTMLElement
  onPause = () => {}
  onEvolve = () => {}
  private hp: HTMLElement; private hpLag: HTMLElement; private hpText: HTMLElement; private bio: HTMLElement; private form: HTMLElement; private objective: HTMLElement
  private diets: Record<Diet, HTMLElement>
  private hint: HTMLElement; private evolveBtn: HTMLButtonElement; private toasts: HTMLElement; private warn: HTMLElement; private boss: HTMLElement; private bossBar: HTMLElement
  private map: CanvasRenderingContext2D; private mapBase: HTMLCanvasElement
  private floatsBox: HTMLElement; private floats: Float[] = []; private bars = new Map<number, HTMLElement>(); private alerts = new Map<number, HTMLElement>()
  private vignette: HTMLElement; private veil: HTMLElement; private caption: HTMLElement
  private sheet: HTMLElement | null = null
  private last: Record<string, unknown> = {}
  private hurt = 0

  constructor(private root: HTMLElement) {
    const h = (this.hud = el('div', 'hud off', '', root))
    this.vignette = el('div', 'vignette', '', h)
    this.floatsBox = el('div', 'floats', '', h)
    const st = el('div', 'stats', '', h)
    const bar = el('div', 'bar', '<i class="lag"></i><i></i>', st)
    ;[this.hpLag, this.hp] = [...bar.children] as HTMLElement[]
    this.hpText = el('b', '', '', bar)
    bar.setAttribute('role', 'meter'); bar.setAttribute('aria-label', 'Health')
    const chips = el('div', 'chips', '', st)
    this.bio = el('div', 'chip bio', '', chips); this.bio.title = 'Biomass'
    this.form = el('div', 'chip shape', '', chips)
    const dt = el('div', 'diets', '', st)
    this.diets = Object.fromEntries((Object.keys(PLURAL) as Diet[]).map(d => { const c = el('div', 'chip', '', dt); c.title = `${SPECIES[d].name}s eaten`; return [d, c] })) as unknown as Record<Diet, HTMLElement>
    this.objective = el('div', 'objective', '', st)

    const corner = el('div', 'corner', '', h)
    const cv = el('canvas', 'map', '', corner)
    cv.width = cv.height = 232
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Map')
    this.map = cv.getContext('2d')!
    this.mapBase = this.drawMapBase()
    const pause = el('button', 'round', ICONS.pause, corner)
    pause.setAttribute('aria-label', 'Pause')
    pause.onclick = () => this.onPause()

    this.boss = el('div', 'boss', '<span></span><div class="bar"><i></i></div>', h)
    this.boss.hidden = true
    this.bossBar = this.boss.querySelector('i')!
    this.toasts = el('div', 'toasts', '', h)
    this.toasts.setAttribute('role', 'status')
    this.stick = el('div', 'stick', '', h)
    this.base = el('div', 'base', '<i></i>', this.stick)
    this.knob = this.base.firstChild as HTMLElement
    const act = el('div', 'action', '', h)
    this.ability2 = el('button', 'act second', '', act)
    this.ability = el('button', 'act ability', '', act)
    this.attack = el('button', 'act attack', `${ICONS.bite}<em>Attack</em><kbd>Space</kbd>`, act)
    this.attack.setAttribute('aria-label', 'Attack')
    this.attack.tabIndex = this.ability.tabIndex = this.ability2.tabIndex = -1
    this.evolveBtn = el('button', 'evolve-btn', '', h)
    this.evolveBtn.hidden = true
    this.evolveBtn.onclick = () => this.onEvolve()
    this.hint = el('div', 'hint', '', h)
    this.hint.hidden = true
    this.warn = el('div', 'warnbar', `${ICONS.warn}<span></span>`, h)
    this.warn.hidden = true
    this.caption = el('div', 'caption', '', root)
    this.caption.hidden = true
    this.veil = el('div', 'veil', '', root)
  }

  get open() { return !!this.sheet }
  setTouch(on: boolean) { document.documentElement.classList.toggle('touch', on) }
  get touch() { return document.documentElement.classList.contains('touch') }
  showHud(on: boolean) { this.hud.classList.toggle('off', !on) }
  setCaption(t: string | null) { this.caption.hidden = !t; if (t) this.caption.textContent = t }

  private set(key: string, v: unknown, f: () => void) { if (this.last[key] !== v) { this.last[key] = v; f() } }

  update(sim: Sim, view: View, dt: number, saveOk: boolean, taught: string[]) {
    const g = sim.progress, f = sim.form, p = sim.player, max = sim.maxHealth
    this.set('hp', `${Math.ceil(g.health)}/${max}`, () => {
      const k = `scaleX(${g.health / max})`
      this.hp.style.transform = this.hpLag.style.transform = k
      this.hpText.innerHTML = `${ICONS.heart}${Math.ceil(g.health)} / ${max}`
    })
    this.set('bio', g.biomass, () => { this.bio.innerHTML = `${ICONS.biomass}${g.biomass}`; this.pop(this.bio) })
    this.set('form', f.id, () => {
      this.form.style.setProperty('--c', color(f.branch))
      this.form.innerHTML = `${f.branch ? ICONS[BRANCH[f.branch].icon] : ICONS.slime}${f.stage > 1 ? f.name : f.branch ? stageName(f.id) : 'Slime'}`
      for (const [b, a, k] of [[this.ability, f.ability, 'E'], [this.ability2, f.ability2, 'R']] as const) {
        b.hidden = !a
        if (!a) continue
        b.style.setProperty('--c', color((Object.keys(BRANCH) as Branch[]).find(q => BRANCH[q].icon === a)!))
        b.innerHTML = `${ICONS[a]}<em>${ABILITY_NAME[a]}</em><kbd>${k}</kbd>`
        b.setAttribute('aria-label', ABILITY_NAME[a])
      }
    })
    for (const d of Object.keys(this.diets) as Diet[]) this.set(d, g.diet[d], () => { this.diets[d].innerHTML = `${ICONS[d]}${g.diet[d]}`; if (g.diet[d]) this.pop(this.diets[d]) })
    this.ability.style.setProperty('--cd', String(Math.round((p.abilityCd / (sim.cooldown(0) || 1)) * 60) / 60))
    if (f.ability2) this.ability2.style.setProperty('--cd', String(Math.round((p.ability2Cd / sim.cooldown(1)) * 60) / 60))
    this.attack.style.setProperty('--cd', String(Math.round((p.attackCd / B.attack.cooldown) * 20) / 20))
    const obj = objective(sim)
    this.set('obj', obj.text, () => { this.objective.innerHTML = `<i class="point">${ICONS.point}</i><span></span>`; this.objective.lastElementChild!.textContent = obj.text; this.last.aim = null })
    // The camera never turns, so a screen angle is a compass bearing.
    const far = !!obj.at && dist(obj.at, p) > 3, aim = far ? Math.round((Math.atan2(obj.at!.x - p.x, p.z - obj.at!.z) * 180) / Math.PI / 5) * 5 : 'off'
    this.set('aim', aim, () => { const i = this.objective.firstElementChild as HTMLElement; i.hidden = !far; if (far) i.style.rotate = `${aim}deg` })
    const ready = sim.canEvolve, choices = FORM_IDS.filter(id => !evolveBlock(g, id, sim.context) && (id !== 'slime' || g.purchased.length > 1)).length
    const label = !ready ? '' : `Evolve${this.touch ? '' : ' (Q)'}${choices ? ` · ${choices} ready` : ''}`
    this.set('evo', label, () => { this.evolveBtn.hidden = !label; this.evolveBtn.textContent = label })
    const hint = this.hintText(sim, taught)
    this.set('hint', hint, () => { this.hint.hidden = !hint; this.hint.innerHTML = hint ?? '' })
    this.set('warn', saveOk, () => { this.warn.hidden = saveOk; this.warn.querySelector('span')!.textContent = 'Progress cannot be saved in this browser right now.' })
    const b = sim.fight, n = sim.brambles
    const name = !b ? '' : b.species === 'boar' ? `Bramble Boar${n ? ` · ${n} bramble layer${n > 1 ? 's' : ''}` : ''}` : sim.gulpable(b) ? `${SPECIES[b.species].name} is weak. Hold Attack to swallow it!` : SPECIES[b.species].name
    this.set('boss', name, () => { this.boss.hidden = !name; this.boss.firstElementChild!.textContent = name })
    if (b) this.bossBar.style.transform = `scaleX(${Math.max(0, b.health / SPECIES[b.species].health)})`
    this.hurt = Math.max(0, this.hurt - dt * 1.8)
    const low = p.alive && g.health < max * 0.3 ? 0.45 : 0
    this.vignette.style.opacity = String(Math.max(this.hurt, low))
    this.drawOverlays(sim, view, dt)
    this.drawMap(sim)
  }

  private pop(e: HTMLElement) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop') }

  private hintText(sim: Sim, taught: string[]): string | null {
    const t = this.touch, key = (k: string) => `<kbd>${k}</kbd>`, p = sim.player
    if (!p.alive || !this.boss.hidden) return null
    if (!taught.includes('move')) return t ? 'Drag on the left side to move.' : `Move with ${key('W')} ${key('A')} ${key('S')} ${key('D')} or the arrow keys.`
    if (!taught.includes('attack')) return sim.nearest(5, Math.PI) ? (t ? 'Tap Attack to chomp.' : `Tap ${key('Space')} or click to chomp.`) : 'Leave the hollow and follow the path. Beetles graze nearby.'
    if (!taught.includes('inhale')) return t ? 'Now hold Attack to inhale small prey and swallow it whole.' : `Now hold ${key('Space')} to inhale small prey and swallow it whole.`
    if (!taught.includes('consume')) return sim.creatures.some(c => c.life === 'remains') ? 'Stay close to the remains to consume them.' : 'Inhale a beetle, or chomp it until it stops moving.'
    if (!taught.includes('evolve') && sim.progress.unlocked.length > 1 && FORM_IDS.some(id => id !== 'slime' && sim.progress.unlocked.includes(id) && sim.progress.biomass >= price(sim.progress, id))) return sim.safe ? (sim.inCombat ? 'Wait for the danger to pass, then evolve.' : null) : 'You can evolve. Return to a safe hollow, the bright rings on your map.'
    if (!taught.includes('ability') && sim.form.ability) return t ? `Tap ${ABILITY_NAME[sim.form.ability]} to use your new ability.` : `Press ${key('E')} to ${ABILITY_VERB[sim.form.ability]}.`
    return null
  }

  handle(e: SimEvent, sim: Sim) {
    switch (e.type) {
      case 'hit': { const c = sim.creatures.find(q => q.id === e.id); this.float(e.x, (c && SPECIES[c.species].radius > 1 ? 2.4 : 1.1) + Math.random() * 0.3, e.z, `${e.burn ? ICONS.flame : e.poison ? ICONS.venom : ''}${Math.round(e.amount)}`, e.burn ? 'burn' : e.poison ? 'poison' : ''); break }
      case 'hurt': this.hurt = 0.85; this.float(sim.player.x, 1.3, sim.player.z, `−${Math.round(e.amount)}`, 'hurt'); break
      case 'consume': {
        this.float(e.x, 1, e.z, `${ICONS.biomass}+${e.biomass}`, 'gain')
        if (e.heal >= 1) this.float(e.x + 0.7, 0.6, e.z, `${ICONS.heart}+${Math.round(e.heal)}`, 'gain')
        const d = e.diet
        if (d && sim.progress.diet[d] === 1 && !SPECIES[e.species].elder) { const br = (Object.keys(BRANCH) as Branch[]).find(b => BRANCH[b].diet === d)!; this.toast(`${SPECIES[d].name}: eat ${FORMS[`${br}1` as FormId].threshold} to unlock the ${BRANCH[br].name} branch.`, d, color(br)) }
        break
      }
      case 'unlock': { const f = FORMS[e.form]; this.toast(`${stageName(e.form)} unlocked. Evolve at a safe hollow for ${price(sim.progress, e.form)} biomass.`, BRANCH[f.branch!].icon, color(f.branch), 5500); break }
      case 'learn': { const m = MUTATIONS[e.id]; this.toast(`Mutation learned: ${m.name}. ${m.blurb} Wear it at a safe hollow.`, m.icon, 'var(--jelly)', 5500); break }
      case 'evolve': this.toast(`You are now ${FORMS[e.form].name}.`, 'slime', color(FORMS[e.form].branch)); break
      case 'deep-water': this.toast('Too deep. Amphibious forms can swim here, and winged forms glide over.', 'warn', 'var(--amphibious)'); break
      case 'ability-rejected': this.toast('No room to land there. Leap is still ready.', 'leap', 'var(--amphibious)', 1600); break
      case 'boar-wake': this.toast(sim.brambles ? `Brambles blunt your attacks. Swallow ${sim.brambles === ELDERS.length ? 'the five Elders' : `${sim.brambles} more Elder${sim.brambles > 1 ? 's' : ''}`} to strip them.` : 'The boar is bare! Sidestep its charge, then strike while it recovers.', 'boar', 'var(--danger)', 5500); break
      case 'elder-wake': this.toast(TIPS[e.species] ?? '', SPECIES[e.species].elder!, 'var(--danger)', 5500); break
      case 'elder-reset': this.toast(`You left the den. ${SPECIES[e.species].name} has recovered.`, SPECIES[e.species].elder!, 'var(--danger)'); break
      case 'elder-eaten': this.toast(e.left ? `${SPECIES[e.species].name} swallowed! The boar loses a layer of brambles. ${e.left} left.` : `${SPECIES[e.species].name} swallowed! The boar's brambles are gone.`, 'boar', 'var(--jelly)', 6000); break
      case 'boar-reset': if (sim.player.alive) this.toast('You left the arena. The boar has recovered.', 'boar', 'var(--danger)'); break
      case 'death': this.veil.innerHTML = `<div>You were defeated<small>${e.lost ? `You lost ${e.lost} biomass. ` : ''}Your forms and diet knowledge are safe.</small></div>`; this.veil.classList.add('on'); break
      case 'respawn': this.veil.classList.remove('on'); break
    }
  }

  toast(text: string, icon: IconId, c = 'var(--jelly)', ms = 3200) {
    if ([...this.toasts.children].some(t => t.textContent === text)) return
    while (this.toasts.children.length > 2) this.toasts.firstChild!.remove()
    const t = el('div', 'toast', `${ICONS[icon]}<span></span>`, this.toasts)
    t.style.setProperty('--c', c)
    t.querySelector('span')!.textContent = text
    setTimeout(() => t.classList.add('bye'), ms)
    setTimeout(() => t.remove(), ms + 400)
  }

  private float(x: number, y: number, z: number, html: string, cls: string) {
    if (this.floats.length > 24) this.floats.shift()!.el.remove()
    this.floats.push({ el: el('div', `float ${cls}`, html, this.floatsBox), x: x + (Math.random() - 0.5) * 0.5, y, z, t: 0 })
  }

  private drawOverlays(sim: Sim, view: View, dt: number) {
    this.floats = this.floats.filter(f => {
      f.t += dt
      if (f.t > 0.9) { f.el.remove(); return false }
      const s = view.project(f.x, f.y + f.t * 1.1, f.z)
      f.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%)`
      f.el.style.opacity = String(Math.min(1, (0.9 - f.t) * 3))
      return true
    })
    const barOn = new Set<number>(), alertOn = new Set<number>()
    for (const c of sim.creatures) {
      if (c.life !== 'alive' || c.species === 'boar' || SPECIES[c.species].elder) continue
      const max = SPECIES[c.species].health, top = c.species === 'mantis' ? 2.5 : (c.species === 'scorpion' ? 2 : 1.25) + (SPECIES[c.species].flies ?? 0)
      if (c.health >= max && c.mood !== 'windup') continue
      const s = view.project(c.x, top, c.z)
      if (!s.on) continue
      if (c.health < max) {
        barOn.add(c.id)
        let b = this.bars.get(c.id)
        if (!b) { b = el('div', 'hp', `<i></i>${ICONS.venom}${ICONS.flame}`, this.floatsBox); this.bars.set(c.id, b) }
        b.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%)`
        ;(b.firstChild as HTMLElement).style.transform = `scaleX(${Math.max(0, c.health / max)})`
        ;(b.children[1] as SVGElement).style.display = c.venom && !c.venom.burn ? '' : 'none'
        ;(b.children[2] as SVGElement).style.display = c.venom?.burn ? '' : 'none'
      }
      if (c.mood === 'windup') {
        alertOn.add(c.id)
        let a = this.alerts.get(c.id)
        if (!a) { a = el('div', 'alert', '!', this.floatsBox); this.alerts.set(c.id, a) }
        a.style.transform = `translate(${s.x}px, ${s.y - 22}px) translate(-50%, -50%)`
      }
    }
    for (const [m, on] of [[this.bars, barOn], [this.alerts, alertOn]] as const) for (const [id, e] of m) if (!on.has(id)) { e.remove(); m.delete(id) }
  }

  private drawMapBase() {
    const c = document.createElement('canvas'), S = (c.width = c.height = 232), k = S / MAP_SPAN, g = c.getContext('2d')!
    const X = (x: number) => (x + MAP_SPAN / 2) * k
    g.fillStyle = '#6dbb5c'; g.fillRect(0, 0, S, S)
    const disc = (z: { x: number; z: number; r: number }, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(X(z.x), X(z.z), z.r * k, 0, 7); g.fill() }
    disc(MAP.grove, '#c3d94f'); disc(MAP.thicket, '#75609a'); disc(MAP.rocks, '#a5aaa0'); disc(MAP.ember, '#5c3a3c'); disc(MAP.gale, '#dfe3f2'); disc(MAP.meadow, '#b6e566'); disc(MAP.arena, '#8f4a55'); for (const d of Object.values(MAP.dens)) disc(d, '#b98d5c')
    g.strokeStyle = '#ecd08f'; g.lineWidth = 4.5; g.lineCap = g.lineJoin = 'round'
    for (const p of MAP.paths) { g.beginPath(); p.forEach(([x, z], i) => (i ? g.lineTo(X(x), X(z)) : g.moveTo(X(x), X(z)))); g.stroke() }
    const P = MAP.pond
    for (const [s, col] of [[1, '#59c3cf'], [P.deep, '#1f6ea8']] as const) { g.fillStyle = col; g.beginPath(); g.ellipse(X(P.x), X(P.z), P.rx * s * k, P.rz * s * k, 0, 0, 7); g.fill() }
    disc({ x: P.x, z: P.z, r: P.islandR }, '#8fd85a')
    for (const h of HAVENS) { disc(h, '#d8fff0'); g.strokeStyle = '#1f9d74'; g.lineWidth = 4; g.stroke() }
    return c
  }
  private mapT = 0
  private drawMap(sim: Sim) {
    if (++this.mapT % 6) return
    const g = this.map, k = 232 / MAP_SPAN, X = (v: number) => (v + MAP_SPAN / 2) * k, p = sim.player
    g.drawImage(this.mapBase, 0, 0)
    const b = sim.boar
    if (b && b.life === 'alive') { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(b.x), X(b.z), 11, 0, 7); g.fill(); g.fillStyle = '#c22f22'; g.beginPath(); g.moveTo(X(b.x) - 7, X(b.z) - 6); g.lineTo(X(b.x) + 7, X(b.z) - 6); g.lineTo(X(b.x), X(b.z) + 8); g.fill() }
    for (const c of sim.creatures) if (SPECIES[c.species].elder && c.life !== 'consumed') { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(c.x), X(c.z), 10, 0, 7); g.fill(); g.fillStyle = '#e07b1a'; g.beginPath(); g.arc(X(c.x), X(c.z), 6.5, 0, 7); g.fill() }
    g.save(); g.translate(X(p.x), X(p.z)); g.rotate(-p.facing + Math.PI)
    g.fillStyle = '#14312f'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 9); g.lineTo(-9, 9); g.closePath(); g.stroke(); g.fill(); g.restore()
  }

  // ---------------------------------------------------------------- sheets

  close() { this.sheet?.remove(); this.sheet = null }
  private openSheet(cls = '') {
    this.close()
    const s = (this.sheet = el('div', `sheet ${cls}`, '', this.root))
    s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true')
    return s
  }
  private focusFirst() { (this.sheet?.querySelector('button:not(:disabled)') as HTMLElement | null)?.focus({ preventScroll: true }) }

  private choices(box: HTMLElement, list: Choice[]) {
    const st = el('div', 'stack', '', box)
    for (const c of list) { const b = el('button', `btn ${c.kind ?? ''}`, '', st); b.textContent = c.label; b.onclick = c.act }
    return st
  }
  dialog(title: string, text: string, list: Choice[]) {
    const c = el('div', 'card', '', this.openSheet())
    el('h2', '', '', c).textContent = title
    for (const t of text.split('\n')) el('p', '', '', c).textContent = t
    this.choices(c, list)
    this.focusFirst()
  }

  loading() {
    const d = el('div', '', '<h1>EvoX</h1><p>Growing the woodland</p><div class="load"><i></i></div>', this.openSheet('title')), i = d.querySelector('i')!
    return (s: number) => { i.style.transform = `scaleX(${s})` }
  }
  title(hasSave: boolean, start: () => void, fresh: () => void) {
    const d = el('div', '', '<h1>EvoX</h1><p>Hunt, feed and evolve until you can face the Bramble Boar.</p>', this.openSheet('title'))
    this.choices(d, hasSave ? [{ label: 'Continue', kind: 'main', act: start }, { label: 'New game', act: fresh }] : [{ label: 'Play', kind: 'main', act: start }])
    el('p', 'rotate', 'Best played with your phone on its side.', d).style.margin = '14px 0 0'
    this.focusFirst()
  }

  pause(settings: Settings, change: (s: Settings) => void, resume: () => void, fresh: () => void) {
    const c = el('div', 'card', '<h2>Paused</h2>', this.openSheet())
    const st = el('div', 'stack', '', c)
    const row = <K extends keyof Settings>(label: string, key: K, opts: [string, Settings[K]][]) => {
      const r = el('label', 'row', '', st), s = document.createElement('select')
      r.append(label, s)
      opts.forEach(([t], i) => s.add(new Option(t, String(i))))
      s.value = String(opts.findIndex(o => o[1] === settings[key]))
      s.onchange = () => { settings[key] = opts[+s.value][1]; change(settings) }
    }
    row('Graphics', 'quality', [['Automatic', 'auto'], ['High', 'high'], ['Medium', 'medium'], ['Low', 'low']])
    row('Screen shake', 'shake', [['On', true], ['Off', false]])
    row('Touch controls', 'touch', [['Automatic', 'auto'], ['Always', 'on'], ['Never', 'off']])
    this.choices(c, [{ label: 'Resume', kind: 'main', act: resume }, { label: 'New game', act: fresh }]).style.marginTop = '12px'
    ;(c.querySelector('.btn.main') as HTMLElement).focus({ preventScroll: true })
  }

  victory(sim: Sim, go: () => void) {
    const g = sim.progress
    this.dialog('The Bramble Boar has fallen', `You won as ${FORMS[g.form].name}, after eating ${list(DIETS.filter(d => g.diet[d]).map(d => `${g.diet[d]} ${g.diet[d] === 1 ? d : PLURAL[d]}`))}.\nThe woodland is yours. The boar will not return, and every form is still there to unlock.`, [{ label: 'Keep exploring', kind: 'main', act: go }])
  }

  private tab: 'forms' | 'hybrids' | 'mutations' = 'forms'
  evolution(sim: Sim, choose: (id: FormId) => void, mutate: (id: (typeof MUTATION_IDS)[number]) => void, close: () => void) {
    const old = this.sheet?.querySelector('.evo') as HTMLElement | null, scroll = old?.dataset.tab === this.tab ? old.scrollTop : 0
    const g = sim.progress, c = el('div', 'card evo', '', this.openSheet()), known = learned(g), room = slots(g)
    c.dataset.tab = this.tab
    const hd = el('header', '', '<h2>Evolve</h2>', c), r = el('div', '', `<span class="chip bio">${ICONS.biomass}${g.biomass}</span>`, hd), x = el('button', 'btn', '', r)
    x.textContent = 'Close'; x.onclick = close
    const tabs = el('div', 'tabs', '', c)
    tabs.setAttribute('role', 'tablist')
    for (const [id, label] of [['forms', 'Branches'], ['hybrids', 'Hybrids'], ['mutations', `Mutations ${g.mutations.length}/${room}`]] as const) {
      const b = el('button', 'btn tab', '', tabs)
      b.textContent = label; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(this.tab === id))
      b.onclick = () => { this.tab = id; this.evolution(sim, choose, mutate, close) }
    }
    if (this.tab !== 'mutations') this.formTree(sim, c, choose)
    else {
      el('p', 'note', '', c).textContent = room ? `Wear up to ${room} at once. Swapping is free here. ${room < 3 ? 'Stronger forms open more slots.' : ''}` : 'Your first evolution opens a mutation slot. What you learn now is kept.'
      const grid = el('div', 'mutations', '', c)
      for (const id of MUTATION_IDS) {
        const m = MUTATIONS[id], on = wears(g, id), have = known.includes(id), full = !on && g.mutations.length >= room, left = m.learn.n - mutationCount(g, id)
        const what = m.learn.diet ? (left === 1 ? m.learn.diet : PLURAL[m.learn.diet]) : m.learn.hunters ? `hunter${left === 1 ? '' : 's'} (mantis, scorpion or hornet)` : left === 1 ? 'Elder' : 'Elders'
        const d = el('div', `form mutation ${have ? '' : 'locked'} ${on ? 'now' : ''}`, `<span class="glyph">${ICONS[m.icon]}</span><b>${m.name}</b><small>${m.blurb}</small>`, grid)
        d.dataset.mutation = id
        const b = el('button', `btn ${have && (on || !full) ? 'main' : ''}`, '', d)
        b.disabled = !have || full
        b.innerHTML = !have ? `${ICONS.lock}Eat ${left} more ${what}` : on ? `${ICONS.check}Wearing · take off` : full ? (room ? 'Slots full' : 'Needs a slot') : 'Wear'
        b.onclick = () => mutate(id)
      }
    }
    c.scrollTop = scroll
    if (!scroll) this.focusFirst()
  }

  private formTree(sim: Sim, c: HTMLElement, choose: (id: FormId) => void) {
    const g = sim.progress
    const card = (id: FormId, into: HTMLElement) => {
      const f = FORMS[id], block = evolveBlock(g, id, sim.context), cost = price(g, id), open = g.unlocked.includes(id), m = missing(g, id)
      const d = el('div', `form ${open ? '' : 'locked'} ${block === 'current' ? 'now' : ''}`, `${f.stage > (f.hybrid ? 2 : 1) ? '<span class="link"></span>' : ''}<img alt="" loading="lazy" src="${import.meta.env.BASE_URL}previews/${id}.webp"><b></b><small></small>`, into)
      d.dataset.form = id
      d.style.setProperty('--c', color(f.branch))
      d.querySelector('b')!.textContent = !f.branch || (f.hybrid && f.stage < 3) ? f.name : `${f.name} · ${f.stage === 3 ? 'Apex' : `Stage ${f.stage === 2 ? 'II' : 'I'}`}`
      d.querySelector('small')!.textContent = f.blurb
      const b = el('button', `btn ${block ? '' : 'main'}`, '', d)
      b.disabled = !!block
      const eat = list(m.diet.map(([q, n]) => `${n} more ${n === 1 ? q : PLURAL[q]}`)), first = list(f.requires.filter(q => !g.purchased.includes(q)).map(stageName))
      const need = [eat && `Eat ${eat}`, m.elders.length && `Swallow ${list(m.elders.map(e => ELDER_NAME[e]))}`].filter(Boolean).join(' · ') || `Evolve to ${first} first`
      b.innerHTML = block === 'current' ? `${ICONS.check}Current form` : block === 'locked' ? `${ICONS.lock}${need} · ${cost} biomass` : block === 'needs-form' ? `${ICONS.lock}Evolve to ${first} first · ${cost} biomass`
        : block === 'biomass' ? `${ICONS.biomass}Needs ${cost - g.biomass} more biomass (${cost})` : cost === 0 ? 'Return for free' : `${ICONS.biomass}${g.purchased.includes(id) ? 'Switch' : 'Evolve'} for ${cost}`
      b.onclick = () => { b.disabled = true; choose(id) }
    }
    const grid = el('div', 'branches', '', c)
    if (this.tab === 'forms') for (const br of BRANCHES) {
      const i = BRANCH[br], n = g.diet[i.diet], s = el('section', 'branch', `<h3>${ICONS[i.diet]}${i.name}<span>${n} ${n === 1 ? i.diet : PLURAL[i.diet]} eaten</span></h3>`, grid)
      s.style.setProperty('--c', color(br))
      for (const k of [1, 2, 3]) card(`${br}${k}` as FormId, s)
    } else {
      // Closest to growing first.
      const near = (id: (typeof HYBRIDS)[number]) => (g.purchased.includes(id) ? 4 : 0) + FORMS[id].requires.filter(q => g.purchased.includes(q)).length + Object.entries(FORMS[id].needs).reduce((n, [d, k]) => n + Math.min(1, g.diet[d as Diet] / k!), 0)
      const note = el('p', 'note')
      note.textContent = 'Two branches fused into one body, with both abilities. Each can reach its own apex.'
      grid.before(note)
      for (const id of [...HYBRIDS].sort((a, b) => near(b) - near(a))) {
        const [a, b] = FORMS[id].hybrid!, s = el('section', 'branch', `<h3>${ICONS[BRANCH[a].icon]}${ICONS[BRANCH[b].icon]}${NAME[a]} + ${NAME[b]}</h3>`, grid)
        s.style.setProperty('--c', color(a))
        card(id, s); card(`${id}3`, s)
      }
      return
    }
    card('slime', el('footer', '', '', c))
  }
}

/** World metres across the minimap. */
const MAP_SPAN = MAP.half * 2 + 2
const TIPS: Partial<Record<SpeciesId, string>> = {
  cinderback: 'Old Ironback charges in a line. Lure it into a boulder to stun it, then strike.',
  croaker: 'Old Croaker leaps onto the marked circle. Keep moving, then strike when it tires.',
  broodmother: 'Broodmother pounces and calls her young. Swallow them to heal.',
  magmaw: 'The ground erupts wherever Magmaw sees you. Keep walking, then strike when it cools.',
  stormwing: 'Stormwing throws fans of wind blades. Slip through the gaps, then strike when it lands.',
}
const ZONE: Record<Diet, string> = { beetle: 'west of the beetle grove', frog: 'south of the pond', spider: 'west of the spider thicket', salamander: 'beyond Ember Flats', moth: 'beyond Gale Heights' }

/** What to do next, and where it is. */
export function objective(sim: Sim): { text: string; at?: Vec } {
  const g = sim.progress, p = sim.player
  const near = (l: Vec[]) => [...l].sort((a, b) => dist(a, p) - dist(b, p))[0]
  const prey = (d: Diet) => near(sim.creatures.filter(c => c.species === d && c.life === 'alive' && (sim.form.canSwim || dist(c, MAP.pond) > 4)))
  if (g.victory) { const left = FORM_IDS.length - g.purchased.length; return { text: left ? `Explore freely. ${left} form${left > 1 ? 's' : ''} left to grow.` : 'Every form grown. The wilds are yours.' } }
  // Hybrids are a side path, so the objective never pushes them.
  const ready = (id: FormId) => g.unlocked.includes(id) && !g.purchased.includes(id) && !FORMS[id].hybrid && FORMS[id].requires.every(q => g.purchased.includes(q))
  const apex = FORM_IDS.find(id => FORMS[id].stage === 3 && ready(id)), next = FORM_IDS.find(id => FORMS[id].stage < 3 && ready(id))
  if (apex && g.biomass >= price(g, apex)) return { text: `Evolve to ${stageName(apex)} at a safe hollow.`, at: nearestHaven(p) }
  const strong = g.purchased.some(id => FORMS[id].stage >= 2)
  if (strong) {
    const e = near(sim.creatures.filter(c => ELDERS.includes(c.species as never) && c.life !== 'consumed')) as (typeof sim.creatures)[number] | undefined
    if (!e) return { text: apex ? `Face the Bramble Boar, or gather ${price(g, apex) - g.biomass} more biomass for ${stageName(apex)}.` : 'Defeat the Bramble Boar in the north.', at: MAP.arena }
    const s = SPECIES[e.species]
    return { text: `Elders swallowed: ${g.elders.length} of ${ELDERS.length}. Find ${s.name}, ${ZONE[s.elder!]}.`, at: e }
  }
  if (next) { const c = price(g, next), d = FORMS[next].diet!; return g.biomass >= c ? { text: `Evolve to ${stageName(next)} at a safe hollow.`, at: nearestHaven(p) } : { text: `Gather ${c - g.biomass} more biomass for ${stageName(next)}.`, at: prey(d) } }
  const owned = FORM_IDS.filter(id => FORMS[id].stage === 1 && g.purchased.includes(id)).sort((a, b) => g.diet[FORMS[b].diet!] - g.diet[FORMS[a].diet!])[0]
  if (owned) { const f = FORMS[owned], d = f.diet!; return { text: `Eat ${FORMS[`${f.branch}2` as FormId].threshold - g.diet[d]} more ${PLURAL[d]} for Stage II.`, at: prey(d) } }
  const best = [...DIETS].sort((a, b) => g.diet[b] - g.diet[a])[0], need = FORMS.armored1.threshold
  return g.diet[best] ? { text: `Eat ${need - g.diet[best]} more ${PLURAL[best]} to unlock a new form.`, at: prey(best) } : { text: `Eat ${need} of one prey: follow the paths to find five kinds.`, at: prey('beetle') }
}
