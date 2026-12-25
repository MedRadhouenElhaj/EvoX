import { BALANCE as B } from '../../src/data/balance'
import { BRANCH_DIET, FORMS, type Diet, type FormId } from '../../src/data/forms'
import { BOAR, ELDER, SPECIES } from '../../src/data/species'
import { MAP, dist, inHollow, nearestHaven, pondE, type Vec } from '../../src/data/world'
import { findPath, isFree, lineClear } from '../../src/sim/nav'
import { evolveBlock } from '../../src/sim/progression'
import { Sim, type Creature, type Input } from '../../src/sim/sim'

const none = (): Input => ({ x: 0, z: 0, attack: false, ability: false })
const dir = (a: Vec, b: Vec, s = 1) => { const d = dist(a, b) || 1; return { x: ((b.x - a.x) / d) * s, z: ((b.z - a.z) / d) * s } }

const facing = (p: Vec & { facing: number }, t: Vec) => Math.cos(Math.atan2(t.x - p.x, t.z - p.z) - p.facing) > 0.92
const side = new WeakMap<Sim, number>()

/** Fights like a person with a quarter second of reaction time, using only signals shown on screen. */
export function boarBot(s: Sim, attack: boolean): Input {
  const p = s.player, b = s.boar!, i = none(), a = MAP.arena
  const fd = { x: Math.sin(b.facing), z: Math.cos(b.facing) }, rel = { x: p.x - b.x, z: p.z - b.z }, off = fd.z * rel.x - fd.x * rel.z
  // Pick a side once per charge: the open floor when aimed straight at us, otherwise whichever side we are on.
  if (b.mood !== 'charge-windup' && b.mood !== 'charge') side.delete(s)
  else if (!side.has(s) && b.mood === 'charge-windup' && b.t < BOAR.charge.lock) side.set(s, Math.sign(Math.abs(off) < 0.9 ? fd.z * (a.x - p.x) - fd.x * (a.z - p.z) || 1 : off))
  const sg = side.get(s) ?? 1
  const lateral = { x: fd.z * sg, z: -fd.x * sg }
  const inward = dist(p, a) > a.r - 2.5 ? dir(p, a, 0.8) : { x: 0, z: 0 }
  if (b.mood === 'charge-windup' && b.t < BOAR.charge.lock - 0.1) Object.assign(i, lateral)
  else if (b.mood === 'charge') Object.assign(i, lateral)
  else if (b.mood === 'stomp-windup' && b.t < BOAR.stomp.windup - 0.25) Object.assign(i, dir(p, b, -1))
  else if (b.mood === 'recover' && attack && b.t > 0.45) {
    const gap = dist(p, b) - SPECIES.boar.radius
    if (gap > 1.1) Object.assign(i, dir(p, b))
    i.attack = gap < 1.5
    i.ability = gap < (s.form.ability === 'leap' ? 7 : 4) && facing(p, b)
    i.ability2 = i.ability && p.abilityCd > 0
  } else {
    if (dist(p, b) < 6) Object.assign(i, dir(p, b, -1))
    if (['venom', 'flame', 'gust'].includes(s.form.ability!) && attack && dist(p, b) < 6.5) { i.ability = true; if (Math.abs(i.x) + Math.abs(i.z) < 0.1) Object.assign(i, dir(p, b, 0.2)) }
  }
  i.x += inward.x; i.z += inward.z
  return i
}

/** Best of eight directions away from a spot, staying on open den floor. */
function escape(p: Vec, from: Vec, home: Vec) {
  let best = { x: 0, z: 0 }, score = -Infinity
  for (let k = 0; k < 8; k++) {
    const v = { x: Math.sin((k * Math.PI) / 4), z: Math.cos((k * Math.PI) / 4) }, a = { x: p.x + v.x, z: p.z + v.z }, q = { x: p.x + v.x * 2.2, z: p.z + v.z * 2.2 }
    const n = dist(q, from) - Math.max(0, dist(q, home) - 6) * 1.5 - (isFree(q.x, q.z, 0.5, false) && isFree(a.x, a.z, 0.5, false) ? 0 : 5)
    if (n > score) { score = n; best = v }
  }
  return best
}

/** Same reaction time and same signals, for the elders. */
export function elderBot(s: Sim, e: Creature, attack: boolean): Input {
  const p = s.player, i = none(), fd = { x: Math.sin(e.facing), z: Math.cos(e.facing) }, off = fd.z * (p.x - e.x) - fd.x * (p.z - e.z), gap = dist(p, e) - SPECIES[e.species].radius
  const pup = s.creatures.filter(c => c.species === 'spider' && c.life === 'alive' && dist(c, p) < 3).sort((a, b) => dist(a, p) - dist(b, p))[0]
  const charging = e.mood === 'charge' || (e.mood === 'charge-windup' && e.t < ELDER.charge[e.species as 'cinderback'].lock - 0.1)
  if (!charging && e.mood !== 'charge-windup') side.delete(s)
  else if (!side.has(s)) side.set(s, Math.sign(Math.abs(off) < 0.6 ? fd.z * (e.home.x - p.x) - fd.x * (e.home.z - p.z) || 1 : off))
  // Step off ground about to erupt, and sideways out of the path of wind blades.
  const hot = s.eruptions.find(q => dist(p, q) < ELDER.erupt.radius + 0.7 && q.t < ELDER.erupt.fuse - 0.15)
  if (hot) { Object.assign(i, escape(p, hot, e.home)); return i }
  const blade = s.blades.map(b => ({ b, ahead: (p.x - b.x) * b.dx + (p.z - b.z) * b.dz, side: (p.x - b.x) * b.dz - (p.z - b.z) * b.dx })).filter(q => q.ahead > -0.2 && q.ahead < 4.5 && Math.abs(q.side) < 0.8).sort((a, b) => a.ahead - b.ahead)[0]
  if (blade) { const g = Math.sign(blade.side) || 1; return Object.assign(i, { x: blade.b.dz * g, z: -blade.b.dx * g }) }
  if (attack && s.gulpable(e)) { if (dist(p, e) > 3) Object.assign(i, dir(p, e)); else Object.assign(i, dir(p, e, 0.3)); i.attack = dist(p, e) < 4.5; return i }
  if (charging) { const g = side.get(s) ?? 1; Object.assign(i, { x: fd.z * g, z: -fd.x * g }) }
  else if (e.leap && (e.mood === 'leap' || e.mood === 'leap-windup')) { if (dist(p, e.leap.to) < ELDER.leap.radius + 0.7) { Object.assign(i, escape(p, e.leap.to, e.home)); return i } }
  else if (e.mood === 'windup') Object.assign(i, escape(p, e, e.home))
  else if (e.mood === 'recover' && attack && e.t > 0.4) { if (gap > 1.1) Object.assign(i, dir(p, e)); i.attack = gap < 1.5; i.ability = gap < 4 && facing(p, e); i.ability2 = i.ability && p.abilityCd > 0 }
  else if (pup && attack) { if (pup.mood === 'windup') Object.assign(i, dir(p, pup, -1)); else { Object.assign(i, dir(p, pup, 0.4)); i.attack = Math.floor(s.time * 4) % 3 !== 0 } }
  else if (dist(p, e) < 4.5) { Object.assign(i, escape(p, e, e.home)); return i }
  if (dist(p, e.home) > 6) { const h = dir(p, e.home, 0.8); i.x += h.x; i.z += h.z }
  return i
}

/** Plays a whole run: grows through a list of forms, swallows the elders, then challenges the boar. */
export class RunBot {
  private path: Vec[] = []
  private until = 0
  private goal: Vec = MAP.hollow
  constructor(private s: Sim, private goals: FormId[]) {}
  /** What to hunt now: whatever the next form still lacks. */
  private get diet(): Diet {
    const g = this.s.progress, next = this.goals.find(f => !g.purchased.includes(f)), f = FORMS[next ?? this.goals[this.goals.length - 1]]
    return (Object.keys(f.needs) as Diet[]).find(d => g.diet[d] < f.needs[d]!) ?? BRANCH_DIET[f.branch!]
  }
  private go(to: Vec, i: Input) {
    const { s } = this, p = s.player, swim = s.form.canSwim
    if (s.time > this.until || dist(this.goal, to) > 2) { this.until = s.time + 1; this.goal = to; this.path = lineClear(p, to, 0.5, swim) ? [] : findPath(p, to, 0.5, swim) ?? [] }
    while (this.path.length && dist(p, this.path[0]) < 0.6) this.path.shift()
    Object.assign(i, dir(p, this.path[0] ?? to))
  }
  input(): Input {
    const { s } = this, g = s.progress, p = s.player, i = none()
    if (!p.alive) return i
    const want = [...this.goals].reverse().find(f => !g.purchased.includes(f) && !['locked', 'biomass', 'needs-form'].includes(evolveBlock(g, f, { inHollow: true, alive: true, inCombat: false }) ?? ''))
    if (want) {
      if (s.canEvolve) { s.evolve(want); return i }
      if (!inHollow(p, -1)) this.go(nearestHaven(p), i)
      return i
    }
    const foes = s.creatures.filter(c => SPECIES[c.species].elder && c.life !== 'consumed').sort((a, b) => dist(a, p) - dist(b, p)), elder = foes[0]
    if (elder && dist(p, elder.home) < 12) {
      if (elder.life === 'remains') { this.go(elder, i); return i }
      if (s.fight === elder) return elderBot(s, elder, true)
    }
    const ready = FORMS[g.form].stage >= 2 && g.health > 85, last = this.goals[this.goals.length - 1]
    const grow = !g.purchased.includes(last) && this.goals.includes(last)
    if (ready && elder) { this.go(elder, i); return i }
    const boar = s.boar
    if ((ready && !grow) || (boar && boar.mood !== 'idle' && boar.mood !== 'return' && boar.life === 'alive' && dist(p, MAP.arena) < 13)) {
      if (boar && boar.mood !== 'idle' && boar.mood !== 'return' && dist(p, MAP.arena) < 14) return boarBot(s, true)
      this.go({ x: MAP.arena.x, z: MAP.arena.z + 6 }, i)
      return i
    }
    const remains = s.creatures.filter(c => c.life === 'remains' && c.species !== 'boar' && dist(p, c) < 8 && (s.form.canSwim || pondE(c.x, c.z) > 1))[0]
    if (remains) { if (dist(p, remains) > 1) this.go(remains, i); return i }
    const wind = s.creatures.find(c => c.life === 'alive' && c.mood === 'windup' && dist(c, p) < 3)
    if (wind) { Object.assign(i, dir(p, wind, -1)); return i }
    const foe = s.creatures.find(c => c.life === 'alive' && (c.mood === 'pursue' || c.mood === 'recover') && c.species !== 'boar' && dist(c, p) < 4)
    const hurt = g.health < 45 && this.diet === 'spider'
    const pick = (c: Creature) => c.life === 'alive' && (c.species === (hurt ? 'beetle' : this.diet)) && (s.form.canSwim || pondE(c.x, c.z) > 1.12) && foes.every(e => dist(c, e.home) > 9)
    const prey = foe ?? s.creatures.filter(pick).sort((a, b) => dist(p, a) - dist(p, b))[0]
    if (!prey) { const h = SPECIES[this.diet].homes; this.go(h[Math.floor(s.time / 20) % (h.length - 1)], i); return i }
    const gap = dist(p, prey) - SPECIES[prey.species].radius
    if (gap > 1) this.go(prey, i)
    i.attack = gap < (s.gulpable(prey) ? 4 : 1.5)
    i.ability = !!FORMS[g.form].ability && gap < 4 && s.form.ability !== 'leap'
    return i
  }
}
export const STEP = B.step
