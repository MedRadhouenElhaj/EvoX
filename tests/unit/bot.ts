import { BALANCE as B } from '../../src/data/balance'
import { FORMS, type Diet, type FormId } from '../../src/data/forms'
import { BOAR, SPECIES } from '../../src/data/species'
import { MAP, dist, inHollow, type Vec } from '../../src/data/world'
import { findPath, lineClear } from '../../src/sim/nav'
import { evolveBlock } from '../../src/sim/progression'
import { Sim, type Creature, type Input } from '../../src/sim/sim'

const none = (): Input => ({ x: 0, z: 0, attack: false, ability: false })
const dir = (a: Vec, b: Vec, s = 1) => { const d = dist(a, b) || 1; return { x: ((b.x - a.x) / d) * s, z: ((b.z - a.z) / d) * s } }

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
    i.ability = gap < 4
  } else {
    if (dist(p, b) < 6) Object.assign(i, dir(p, b, -1))
    if (s.form.ability === 'venom' && attack) { i.ability = true; if (Math.abs(i.x) + Math.abs(i.z) < 0.1) Object.assign(i, dir(p, b, 0.2)) }
  }
  i.x += inward.x; i.z += inward.z
  return i
}

/** Plays a whole run: hunts one diet, evolves, then challenges the boar. */
export class RunBot {
  private path: Vec[] = []
  private until = 0
  private goal: Vec = MAP.hollow
  constructor(private s: Sim, private diet: Diet, private one: FormId, private two: FormId) {}
  private go(to: Vec, i: Input) {
    const { s } = this, p = s.player, swim = s.form.canSwim
    if (s.time > this.until || dist(this.goal, to) > 2) { this.until = s.time + 1; this.goal = to; this.path = lineClear(p, to, 0.5, swim) ? [] : findPath(p, to, 0.5, swim) ?? [] }
    while (this.path.length && dist(p, this.path[0]) < 0.6) this.path.shift()
    Object.assign(i, dir(p, this.path[0] ?? to))
  }
  input(): Input {
    const { s } = this, g = s.progress, p = s.player, i = none()
    if (!p.alive) return i
    const want = [this.two, this.one].find(f => !g.purchased.includes(f) && !['locked', 'biomass', 'needs-stage-1'].includes(evolveBlock(g, f, { inHollow: true, alive: true, inCombat: false }) ?? ''))
    if (want) {
      if (s.canEvolve) { s.evolve(want); return i }
      if (!inHollow(p, -1)) this.go(MAP.hollow, i)
      return i
    }
    const ready = g.form === this.two && g.health > 85
    const boar = s.boar
    if (ready || (boar && boar.mood !== 'idle' && boar.mood !== 'return' && boar.life === 'alive' && dist(p, MAP.arena) < 13)) {
      if (boar && boar.mood !== 'idle' && boar.mood !== 'return' && dist(p, MAP.arena) < 14) return boarBot(s, true)
      this.go({ x: MAP.arena.x, z: MAP.arena.z + 6 }, i)
      return i
    }
    const remains = s.creatures.filter(c => c.life === 'remains' && c.species !== 'boar' && dist(p, c) < 8)[0]
    if (remains) { if (dist(p, remains) > 1) this.go(remains, i); return i }
    const wind = s.creatures.find(c => c.life === 'alive' && c.mood === 'windup' && dist(c, p) < 3)
    if (wind) { Object.assign(i, dir(p, wind, -1)); return i }
    const foe = s.creatures.find(c => c.life === 'alive' && (c.mood === 'pursue' || c.mood === 'recover') && c.species !== 'boar' && dist(c, p) < 4)
    const hurt = g.health < 45 && this.diet === 'spider'
    const pick = (c: Creature) => c.life === 'alive' && (c.species === (hurt ? 'beetle' : this.diet)) && (s.form.canSwim || dist(c, MAP.pond) > 9)
    const prey = foe ?? s.creatures.filter(pick).sort((a, b) => dist(p, a) - dist(p, b))[0]
    if (!prey) { this.go(SPECIES[this.diet].homes[0], i); return i }
    const gap = dist(p, prey) - SPECIES[prey.species].radius
    if (gap > 1) this.go(prey, i)
    i.attack = gap < (s.gulpable(prey) ? 4 : 1.5)
    i.ability = !!FORMS[g.form].ability && gap < 4 && s.form.ability !== 'leap'
    return i
  }
}
export const STEP = B.step
