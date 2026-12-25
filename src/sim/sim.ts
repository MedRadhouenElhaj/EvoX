import { ABILITIES, BALANCE as B, SIGNATURE, type AbilityId } from '../data/balance'
import { FORMS, type Diet, type FormId } from '../data/forms'
import { BOAR, ELDER, ELDERS, HUNTERS, ORDINARY, SPECIES, type SpeciesId } from '../data/species'
import { MAP, dist, inArena, inHollow, rng, waterAt, type Vec, type Water } from '../data/world'
import { MUTATION, type MutationId } from '../data/mutations'
import { findPath, isFree, lineClear, moveBody } from './nav'
import { applyDeath, evolve, learned, maxHealth, newProgress, refreshUnlocks, toggleMutation, wears, type EvolveContext, type Progress } from './progression'

export interface Input { x: number; z: number; attack: boolean; ability: boolean; /** Hybrids only. */ ability2?: boolean }
export const NO_INPUT: Input = { x: 0, z: 0, attack: false, ability: false }

export type Life = 'alive' | 'remains' | 'consumed'
export type Mood = 'idle' | 'wander' | 'flee' | 'pursue' | 'windup' | 'recover' | 'return' | 'charge-windup' | 'charge' | 'stomp-windup' | 'leap-windup' | 'leap' | 'cast-windup' | 'cast' | 'lunge'

export interface Creature extends Vec {
  id: number
  species: SpeciesId
  home: { x: number; z: number; r: number }
  facing: number
  health: number
  life: Life
  mood: Mood
  t: number
  /** Seconds since entering the remains state. */
  deadFor: number
  target: Vec | null
  path: Vec[]
  repath: number
  /** Venom or fire, wounding over time. */
  venom: { left: number; dps: number; slow: number; burn?: boolean } | null
  moving: boolean
  hurtAt: number
  /** Last moment an inhale had hold of it. */
  pulledAt: number
  /** Elders only: jumps left in this chain, and broods called. */
  leap?: { from: Vec; to: Vec; t: number; chain: number }
  brood?: number
  /** Casts left in this volley. */
  casts?: number
  /** Boar and charging elders. */
  charge?: { dx: number; dz: number; left: number; hit: boolean; chain: number }
  hop?: number
}

export interface Projectile extends Vec { id: number; dx: number; dz: number; left: number; stage: 0 | 1 | 2 }

/** Friendly whirlwind. Orbiting ones circle the player instead of travelling. */
export interface Tornado extends Vec { id: number; dx: number; dz: number; left: number; stage: 0 | 1 | 2; orbit: number | null; next: Map<number, number> }
/** Ground about to erupt. */
export interface Eruption extends Vec { id: number; t: number }
/** Enemy wind blade. */
export interface Blade extends Vec { id: number; dx: number; dz: number; left: number }

export type SimEvent =
  | { type: 'swing' } | { type: 'gulp'; id: number; x: number; z: number } | { type: 'hit'; id: number; x: number; z: number; amount: number; poison?: boolean; burn?: boolean }
  | { type: 'hurt'; amount: number; x: number; z: number } | { type: 'kill'; id: number; species: SpeciesId }
  | { type: 'consume'; species: SpeciesId; diet: Diet | null; biomass: number; heal: number; x: number; z: number }
  | { type: 'unlock'; form: FormId } | { type: 'learn'; id: MutationId } | { type: 'evolve'; form: FormId } | { type: 'death'; lost: number } | { type: 'respawn' }
  | { type: 'ability'; id: AbilityId } | { type: 'ability-rejected'; reason: 'landing' } | { type: 'land'; x: number; z: number; radius: number }
  | { type: 'venom-hit'; x: number; z: number } | { type: 'deep-water' } | { type: 'stomp'; x: number; z: number; radius: number }
  | { type: 'boar-wake' } | { type: 'boar-reset' } | { type: 'boar-crash' } | { type: 'victory' } | { type: 'elder-wake'; species: SpeciesId } | { type: 'elder-reset'; species: SpeciesId } | { type: 'elder-crash'; x: number; z: number } | { type: 'elder-eaten'; species: SpeciesId; left: number } | { type: 'brood'; x: number; z: number } | { type: 'erupt'; x: number; z: number } | { type: 'volley'; x: number; z: number } | { type: 'enemy-attack'; id: number } | { type: 'save' }

type Action =
  | { kind: 'charge'; dx: number; dz: number; left: number; hit: Set<number> }
  | { kind: 'leap'; from: Vec; to: Vec; t: number }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const angleTo = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z)
const turn = (from: number, to: number, max: number) => from + Math.max(-max, Math.min(max, wrap(to - from)))

export class Sim {
  time = 0
  events: SimEvent[] = []
  creatures: Creature[] = []
  projectiles: Projectile[] = []
  tornados: Tornado[] = []
  eruptions: Eruption[] = []
  blades: Blade[] = []
  progress: Progress
  player = {
    x: MAP.hollow.x, z: MAP.hollow.z, y: 0, facing: 0, alive: true, moving: false, water: 'land' as Water,
    attackCd: 0, pendingHit: 0, held: 0, inhaling: false, /** Mouth full after a gulp: no biting or inhaling. */ swallow: 0, abilityCd: 0, ability2Cd: 0, /** Apex leap: a second jump is ready. */ again: false, action: null as Action | null, /** Fire breath in progress. */ flame: null as { t: number; hit: Set<number> } | null, deadFor: 0, consuming: null as { id: number; t: number } | null,
  }
  private respawns: { species: SpeciesId; home: number; t: number }[] = []
  private lastCombat = -99
  private lastDeepNote = -99
  private nextId = 1
  private rand: () => number
  constructor(progress: Progress = newProgress(), seed = 1) {
    this.progress = progress
    this.rand = rng(seed)
    for (const s of ORDINARY) SPECIES[s].homes.forEach((_, i) => this.spawn(s, i))
    if (!progress.victory) this.spawn('boar', 0)
    for (const e of ELDERS) if (!progress.elders.includes(SPECIES[e].elder!)) this.spawn(e, 0)
  }

  get maxHealth() { return maxHealth(this.progress) }
  has(m: MutationId) { return wears(this.progress, m) }
  toggleMutation(id: MutationId) {
    const block = toggleMutation(this.progress, id, this.context)
    if (!block) this.emit({ type: 'save' })
    return block
  }
  get form() { return FORMS[this.progress.form] }
  get boar() { return this.creatures.find(c => c.species === 'boar') }
  /** Layers of bramble still blunting damage to the boar. */
  get brambles() { return ELDERS.length - this.progress.elders.length }
  /** The boar or elder currently fighting the player, nearest first. */
  get fight() { return this.creatures.filter(c => (c.species === 'boar' || SPECIES[c.species].elder) && c.life === 'alive' && this.hunting(c)).sort((a, b) => dist(a, this.player) - dist(b, this.player))[0] }
  get safe() { return inHollow(this.player) }
  get inCombat() { return this.time - this.lastCombat < B.outOfCombatDelay || this.creatures.some(c => c.life === 'alive' && this.hunting(c)) }
  get context(): EvolveContext { return { inHollow: this.safe, alive: this.player.alive, inCombat: this.inCombat } }
  get canEvolve() { const c = this.context; return c.alive && c.inHollow && !c.inCombat }

  private hunting(c: Creature) { return SPECIES[c.species].hostile && c.mood !== 'idle' && c.mood !== 'wander' && c.mood !== 'return' }
  private emit(e: SimEvent) { this.events.push(e) }
  drain() { const e = this.events; this.events = []; return e }

  evolve(id: FormId) {
    const block = evolve(this.progress, id, this.context)
    if (block) return block
    this.player.abilityCd = this.player.ability2Cd = 0
    this.player.again = false
    this.player.action = this.player.flame = null
    this.tornados = []
    this.emit({ type: 'evolve', form: id })
    this.emit({ type: 'save' })
    return null
  }

  spawn(species: SpeciesId, home: number): Creature {
    const def = SPECIES[species], h = def.homes[home]
    const boss = species === 'boar' || !!def.elder
    const p = boss ? { x: h.x, z: h.z } : this.pointNear(h, h.r, def.radius, species === 'frog')
    const c: Creature = { id: this.nextId++, species, home: h, ...p, facing: boss ? 0 : this.rand() * 6.28, health: def.health, life: 'alive', mood: 'idle', t: this.rand() * 2, deadFor: 0, target: null, path: [], repath: 0, venom: null, moving: false, hurtAt: -9, pulledAt: -9 }
    this.creatures.push(c)
    return c
  }

  private pointNear(h: Vec, r: number, radius: number, preferLand = false): Vec {
    for (let i = 0; i < 30; i++) {
      const a = this.rand() * 6.283, d = Math.sqrt(this.rand()) * (r + i * 0.1), x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d
      if (isFree(x, z, radius, false) && !inHollow({ x, z }, 1.5) && (!preferLand || waterAt(x, z) === 'land')) return { x, z }
    }
    return { x: h.x, z: h.z }
  }

  step(dt: number, input: Input) {
    this.time += dt
    this.stepPlayer(dt, input)
    for (const c of this.creatures) if (c.life === 'alive') this.stepCreature(c, dt)
    this.stepProjectiles(dt)
    this.stepFlame(dt)
    this.stepTornados(dt)
    this.stepHazards(dt)
    this.stepRemains(dt)
    this.stepConsume(dt)
    this.stepRespawns(dt)
  }

  // ---------------------------------------------------------------- player

  private stepPlayer(dt: number, input: Input) {
    const p = this.player
    p.attackCd = Math.max(0, p.attackCd - dt)
    p.abilityCd = Math.max(0, p.abilityCd - dt)
    p.ability2Cd = Math.max(0, p.ability2Cd - dt)
    if (!p.alive) {
      p.deadFor += dt
      p.moving = p.inhaling = false
      if (p.deadFor >= B.death.transition) this.respawnPlayer()
      return
    }
    p.water = waterAt(p.x, p.z)
    p.held = input.attack ? p.held + dt : 0
    p.swallow = Math.max(0, p.swallow - dt)
    p.inhaling = false
    if (p.action) return this.stepAction(dt)
    // Holding on something too big to swallow keeps biting; otherwise a hold becomes an inhale.
    const big = this.nearest(B.attack.reach, B.attack.halfArc)
    p.inhaling = p.held > B.inhale.delay && p.swallow === 0 && p.pendingHit === 0 && !(big && !this.gulpable(big))
    const len = Math.hypot(input.x, input.z)
    p.moving = len > 0.15
    if (p.moving) {
      const k = Math.min(1, len), f = this.form
      const speed = p.water === 'land' || f.flies ? B.player.speed * f.pace * (this.has('spring') ? MUTATION.speed : 1) : f.canSwim ? f.swimSpeed : B.player.speed * B.player.shallowFactor
      const drag = p.inhaling ? B.inhale.moveFactor : p.flame ? 0.6 : 1
      p.facing = turn(p.facing, Math.atan2(input.x, input.z), 14 * dt)
      const hit = moveBody(p, (input.x / len) * k * speed * drag * dt, (input.z / len) * k * speed * drag * dt, B.player.radius, f.canSwim)
      if (hit === 'deep' && this.time - this.lastDeepNote > 4) { this.lastDeepNote = this.time; this.emit({ type: 'deep-water' }) }
    }
    this.separate()
    if (p.inhaling) this.inhale(dt)
    else if (input.attack && p.swallow === 0 && p.attackCd === 0 && p.pendingHit === 0) {
      if (!p.moving) { const n = this.nearest(B.attack.reach, Math.PI); if (n) p.facing = angleTo(p, n) }
      p.attackCd = B.attack.cooldown
      p.pendingHit = B.attack.windup
      this.emit({ type: 'swing' })
    }
    if (p.pendingHit > 0) {
      // Lunge into the bite, stopping at the target's skin.
      const ahead = this.nearest(B.attack.reach + 0.6, B.attack.halfArc), room = ahead ? dist(p, ahead) - SPECIES[ahead.species].radius - B.player.radius : 1
      const d = Math.min(B.chomp.lunge * dt, Math.max(0, room))
      moveBody(p, Math.sin(p.facing) * d, Math.cos(p.facing) * d, B.player.radius, this.form.canSwim)
      p.pendingHit = Math.max(0, p.pendingHit - dt)
      if (p.pendingHit === 0) {
        const t = this.nearest(B.attack.reach, B.attack.halfArc)
        if (t) {
          const s = SPECIES[t.species], a = angleTo(p, t), k = t.species === 'boar' || s.elder ? 0 : B.chomp.shove
          this.damage(t, B.attack.damage * (this.has('razor') ? MUTATION.bite : 1))
          // A killing bite leaves the meal in reach.
          if (k && t.life === 'alive') moveBody(t, Math.sin(a) * k, Math.cos(a) * k, s.radius, s.swims, true)
        }
      }
    }
    if (input.ability && p.abilityCd === 0) this.useAbility(0)
    else if (input.ability2 && p.ability2Cd === 0) this.useAbility(1)
  }

  gulpable(c: Creature) {
    const d = SPECIES[c.species]
    return c.life === 'alive' && d.gulpAt > 0 && c.health <= d.health * (d.gulpAt + (this.has('gullet') ? MUTATION.gullet : 0))
  }

  /** Drags in whatever is ahead. Prey that is small or weak enough is swallowed whole at the mouth. */
  private inhale(dt: number) {
    const p = this.player, deep = this.has('breath'), I = { ...B.inhale, range: B.inhale.range * (deep ? MUTATION.breathRange : 1), pull: B.inhale.pull * (deep ? MUTATION.breathPull : 1) }
    for (const c of [...this.creatures]) {
      if (c.life === 'consumed' || c.species === 'boar') continue
      const d = SPECIES[c.species], gap = dist(p, c), a = angleTo(c, p)
      if (d.elder && c.life === 'alive' && !this.gulpable(c)) continue
      if (gap > I.range + d.radius || (gap > 1.2 && Math.abs(wrap(angleTo(p, c) - p.facing)) > I.halfArc)) continue
      const weak = c.life === 'remains' || this.gulpable(c)
      // Slow at the edge, irresistible up close.
      const v = weak ? I.pull * (1.15 - 0.75 * Math.min(1, gap / I.range)) : I.tug
      const step = Math.min(v * dt, Math.max(0, gap - (weak ? 0.2 : d.radius + B.player.radius)))
      moveBody(c, Math.sin(a) * step, Math.cos(a) * step, weak ? 0.2 : d.radius, d.swims, true)
      if (c.life === 'alive') {
        this.lastCombat = this.time
        if (!d.hostile && c.mood !== 'flee') this.setMood(c, 'flee', 2.4)
        else if (d.hostile && !this.hunting(c) && !this.safe) this.setMood(c, 'pursue')
      }
      if (!weak) continue
      c.pulledAt = this.time
      c.hop = undefined
      if (dist(p, c) > I.mouth + B.player.radius * 0.5) continue
      p.swallow = I.swallow
      this.emit({ type: 'gulp', id: c.id, x: c.x, z: c.z })
      if (c.life === 'alive') this.defeat(c)
      this.consume(c)
      return
    }
  }
  /** Caught in the current: helpless until it breaks. */
  pulled(c: Creature) { return this.time - c.pulledAt < 0.1 }

  /** Large creatures block the player; small ones are nudged aside. */
  private separate() {
    const p = this.player
    for (const c of this.creatures) {
      if (c.life !== 'alive' || this.pulled(c)) continue
      const m = SPECIES[c.species].radius + B.player.radius * 0.8, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-6
      if (d >= m) continue
      const push = m - d
      if (c.species === 'boar' || SPECIES[c.species].elder) moveBody(p, (dx / d) * push, (dz / d) * push, B.player.radius, this.form.canSwim)
      else moveBody(c, (-dx / d) * push, (-dz / d) * push, SPECIES[c.species].radius, SPECIES[c.species].swims, true)
    }
  }

  nearest(range: number, halfArc: number): Creature | null {
    const p = this.player
    let best: Creature | null = null, bd = Infinity
    for (const c of this.creatures) {
      if (c.life !== 'alive') continue
      const d = dist(p, c) - SPECIES[c.species].radius
      if (d > range || d >= bd) continue
      if (d > 0.3 && Math.abs(wrap(angleTo(p, c) - p.facing)) > halfArc) continue
      best = c; bd = d
    }
    return best
  }

  get abilityStats() {
    const f = this.form
    return f.ability ? ABILITIES[f.ability][f.tier] : null
  }

  /** Where a leap would land right now, and whether the spot is allowed. */
  leapTarget(): { x: number; z: number; ok: boolean } | null {
    const f = this.form, p = this.player
    if (f.ability !== 'leap' && f.ability2 !== 'leap') return null
    let d: number = ABILITIES.leap[f.tier].distance
    // Shorten the arc to land beside an enemy ahead, instead of sailing over it.
    const t = this.nearest(d, 0.5)
    if (t) d = Math.min(d, Math.max(1.2, dist(p, t) - SPECIES[t.species].radius - B.player.radius))
    const x = p.x + Math.sin(p.facing) * d, z = p.z + Math.cos(p.facing) * d
    return { x, z, ok: isFree(x, z, B.player.radius, f.canSwim) }
  }

  /** Full recharge time of an ability slot, after mutations. */
  cooldown(slot: 0 | 1) { const f = this.form, a = slot ? f.ability2 : f.ability; return a ? ABILITIES[a][f.tier].cooldown * (this.has('quicken') ? MUTATION.cooldown : 1) : 0 }

  private useAbility(slot: 0 | 1) {
    const p = this.player, f = this.form, s = f.tier, dx = Math.sin(p.facing), dz = Math.cos(p.facing), id: AbilityId | null = slot ? f.ability2 : f.ability
    if (!id) return
    let wait = this.cooldown(slot)
    if (id === 'charge') p.action = { kind: 'charge', dx, dz, left: ABILITIES.charge[s].distance, hit: new Set() }
    else if (id === 'leap') {
      const to = this.leapTarget()!
      if (!to.ok) {
        // Short pause so a held button does not repeat the warning; the ability itself stays ready.
        wait = 0.3
        if (slot) p.ability2Cd = wait; else p.abilityCd = wait
        this.emit({ type: 'ability-rejected', reason: 'landing' })
        return
      }
      p.action = { kind: 'leap', from: { x: p.x, z: p.z }, to: { x: to.x, z: to.z }, t: 0 }
      if (s === 2) { p.again = !p.again; if (p.again) wait = ABILITIES.leap[2].duration + SIGNATURE.secondLeap }
    } else if (id === 'flame') {
      const t = this.nearest(ABILITIES.flame[s].range, 1)
      if (t && s < 2) p.facing = angleTo(p, t)
      p.flame = { t: 0, hit: new Set() }
    } else if (id === 'gust') {
      const a = ABILITIES.gust[s], t = this.nearest(a.distance, 0.9), ang = t && s < 2 ? angleTo(p, t) : p.facing
      if (s === 2) for (const o of [0, Math.PI]) this.tornados.push({ id: this.nextId++, x: p.x, z: p.z, dx: 0, dz: 0, left: a.distance, stage: s, orbit: ang + o, next: new Map() })
      else { p.facing = ang; this.tornados.push({ id: this.nextId++, x: p.x + Math.sin(ang) * 0.8, z: p.z + Math.cos(ang) * 0.8, dx: Math.sin(ang), dz: Math.cos(ang), left: a.distance, stage: s, orbit: null, next: new Map() }) }
    } else {
      const a = ABILITIES.venom[s], t = this.nearest(a.range, a.halfCone), ang = t ? angleTo(p, t) : p.facing
      p.facing = ang
      for (const o of s === 2 ? [-SIGNATURE.fan, 0, SIGNATURE.fan] : [0]) this.projectiles.push({ id: this.nextId++, x: p.x + Math.sin(ang) * 0.6, z: p.z + Math.cos(ang) * 0.6, dx: Math.sin(ang + o), dz: Math.cos(ang + o), left: a.range, stage: s })
    }
    if (slot) p.ability2Cd = wait; else p.abilityCd = wait
    this.emit({ type: 'ability', id })
  }

  /** Damage from a branch ability; hybrids leave venom or fire with it. */
  private strike(c: Creature, amount: number) {
    const f = this.form
    if (f.infuse === 'venom') { const v = ABILITIES.venom[f.tier]; this.afflict(c, { left: v.duration, dps: v.dps, slow: v.slow }) }
    else if (f.infuse === 'burn') { const v = ABILITIES.flame[f.tier]; this.afflict(c, { left: v.duration, dps: v.dps, slow: 0, burn: true }) }
    this.damage(c, amount * f.power)
  }
  /** Refreshes, never stacks: the stronger wound wins. */
  private afflict(c: Creature, v: NonNullable<Creature['venom']>) {
    if (c.life !== 'alive') return
    if (c.venom && c.venom.dps > v.dps) c.venom.left = Math.max(c.venom.left, v.left)
    else c.venom = v
  }

  private stepFlame(dt: number) {
    const p = this.player, fl = p.flame, f = this.form
    if (!fl) return
    if (!p.alive || p.action) { p.flame = null; return }
    const a = ABILITIES.flame[f.tier], hex = f.infuse === 'venom', reach = a.range * Math.min(1, (fl.t += dt) / (a.time * 0.6))
    for (const c of [...this.creatures]) {
      if (c.life !== 'alive' || fl.hit.has(c.id)) continue
      const gap = dist(p, c) - SPECIES[c.species].radius
      if (gap > reach || (gap > 0.6 && Math.abs(wrap(angleTo(p, c) - p.facing)) > a.halfCone)) continue
      fl.hit.add(c.id)
      this.afflict(c, { left: a.duration, dps: a.dps * (hex ? SIGNATURE.hex : 1), slow: hex ? ABILITIES.venom[f.tier].slow : 0, burn: true })
      this.damage(c, a.damage * f.power)
    }
    if (fl.t >= a.time) p.flame = null
  }

  private stepTornados(dt: number) {
    const p = this.player
    if (!p.alive) this.tornados = []
    this.tornados = this.tornados.filter(w => {
      const a = ABILITIES.gust[w.stage]
      let step = a.speed * dt
      if (w.orbit !== null) {
        // Seconds of life rather than metres.
        w.orbit += a.speed * dt
        w.left -= dt
        const r = 1.9 * Math.min(1, (a.distance - w.left) * 2.5)
        w.x = p.x + Math.sin(w.orbit) * r; w.z = p.z + Math.cos(w.orbit) * r
      }
      for (const c of [...this.creatures]) {
        const d = SPECIES[c.species], gap = dist(w, c)
        if (c.life !== 'alive' || gap > a.radius + d.radius) continue
        const boss = c.species === 'boar' || !!d.elder
        if (boss) step *= 0.45
        else if (gap > 0.2) { const g = angleTo(c, w), m = Math.min(gap, a.drag * dt); moveBody(c, Math.sin(g) * m + w.dx * step * 0.8, Math.cos(g) * m + w.dz * step * 0.8, d.radius, d.swims, true) }
        if (this.time < (w.next.get(c.id) ?? 0)) continue
        w.next.set(c.id, this.time + a.tick)
        this.strike(c, a.damage)
      }
      if (w.orbit !== null) return w.left > 0
      w.x += w.dx * step; w.z += w.dz * step; w.left -= step
      return w.left > 0 && isFree(w.x, w.z, 0.2, true)
    })
  }

  /** Elder attacks that outlive the moment they were thrown. */
  private stepHazards(dt: number) {
    const p = this.player, E = ELDER.erupt, V = ELDER.volley
    this.eruptions = this.eruptions.filter(e => {
      if ((e.t -= dt) > 0) return true
      this.emit({ type: 'erupt', x: e.x, z: e.z })
      if (dist(e, p) < E.radius + B.player.radius * 0.5) this.hurtPlayer(E.damage, e)
      return false
    })
    this.blades = this.blades.filter(b => {
      const d = V.speed * dt
      b.x += b.dx * d; b.z += b.dz * d; b.left -= d
      if (p.alive && dist(b, p) < V.radius + B.player.radius * 0.8 && !(p.action?.kind === 'leap' && p.y > 0.7)) { this.hurtPlayer(V.damage, b); return false }
      return b.left > 0 && isFree(b.x, b.z, 0.1, true)
    })
    if (!p.alive) this.eruptions = this.blades = []
  }

  private stepAction(dt: number) {
    const p = this.player, a = p.action!, f = this.form, s = f.tier
    p.moving = false
    if (a.kind === 'charge') {
      const st = ABILITIES.charge[s], d = Math.min(a.left, st.speed * dt)
      const hit = moveBody(p, a.dx * d, a.dz * d, B.player.radius, this.form.canSwim)
      a.left -= d
      let stop = !!hit || a.left <= 1e-4
      for (const c of this.creatures) {
        if (c.life !== 'alive' || a.hit.has(c.id) || dist(p, c) > st.width + SPECIES[c.species].radius) continue
        a.hit.add(c.id)
        this.strike(c, st.damage)
        if (c.species === 'boar' || SPECIES[c.species].elder) stop = true
      }
      if (!stop) return
      p.action = null
      if (s === 2) {
        const w = SIGNATURE.shockwave
        this.emit({ type: 'land', x: p.x, z: p.z, radius: w.radius })
        for (const c of this.creatures) if (c.life === 'alive' && dist(p, c) < w.radius + SPECIES[c.species].radius) this.damage(c, w.damage * f.power)
      }
      return
    }
    const st = ABILITIES.leap[s]
    a.t = Math.min(1, a.t + dt / st.duration)
    p.x = a.from.x + (a.to.x - a.from.x) * a.t
    p.z = a.from.z + (a.to.z - a.from.z) * a.t
    p.y = Math.sin(a.t * Math.PI) * st.height
    if (a.t < 1) return
    p.y = 0
    p.action = null
    const splash = st.splash * (f.hybrid?.includes('armored') ? SIGNATURE.quake : 1)
    this.emit({ type: 'land', x: p.x, z: p.z, radius: splash })
    for (const c of this.creatures) if (c.life === 'alive' && dist(p, c) < splash + SPECIES[c.species].radius) this.strike(c, st.damage)
  }

  hurtPlayer(raw: number, from: Vec) {
    const p = this.player
    if (!p.alive || (p.action?.kind === 'leap' && p.y > 0.7)) return
    const amount = raw * this.form.damageTaken
    this.lastCombat = this.time
    this.progress.health = Math.max(0, this.progress.health - amount)
    this.emit({ type: 'hurt', amount, x: from.x, z: from.z })
    if (this.progress.health > 0) return
    p.alive = false
    p.deadFor = 0
    p.action = p.flame = null
    p.pendingHit = 0
    p.consuming = null
    p.y = 0
    const lost = applyDeath(this.progress)
    this.emit({ type: 'death', lost })
    this.emit({ type: 'save' })
    this.eruptions = this.blades = []
    this.resetBoar()
  }

  private respawnPlayer() {
    Object.assign(this.player, { x: MAP.hollow.x, z: MAP.hollow.z, y: 0, facing: 0, alive: true, deadFor: 0, attackCd: 0, abilityCd: 0, ability2Cd: 0, again: false, water: 'land' })
    this.lastCombat = -99
    this.projectiles = []
    this.tornados = []
    for (const c of this.creatures) if (c.life === 'alive' && this.hunting(c)) this.setMood(c, 'return')
    this.emit({ type: 'respawn' })
    this.emit({ type: 'save' })
  }

  // ---------------------------------------------------------------- damage and rewards

  damage(c: Creature, amount: number, poison = false) {
    if (c.life !== 'alive') return
    if ((c.species === 'boar' || SPECIES[c.species].elder) && c.mood === 'recover' && !poison) amount *= BOAR.exposedDamage
    if (c.species === 'boar') amount *= BOAR.brambles[this.brambles]
    c.health -= amount
    this.lastCombat = this.time
    if (!poison) c.hurtAt = this.time
    this.emit({ type: 'hit', id: c.id, x: c.x, z: c.z, amount, poison, burn: poison && c.venom?.burn })
    if (c.health > 0) {
      const d = SPECIES[c.species]
      if (d.hostile) { if (c.species !== 'boar' && !this.hunting(c) && !this.safe) this.setMood(c, 'pursue') }
      else if (c.mood !== 'flee') this.setMood(c, 'flee')
      return
    }
    this.defeat(c)
  }

  /** alive -> remains, once. */
  private defeat(c: Creature) {
    c.health = 0
    c.life = 'remains'
    c.deadFor = 0
    if (SPECIES[c.species].elder) this.eruptions = this.blades = []
    c.venom = null
    c.moving = false
    c.charge = undefined
    this.emit({ type: 'kill', id: c.id, species: c.species })
    if (c.species === 'boar') {
      this.progress.victory = true
      this.emit({ type: 'victory' })
      this.emit({ type: 'save' })
    } else {
      const home = SPECIES[c.species].homes.indexOf(c.home)
      if (home >= 0 && ORDINARY.includes(c.species)) this.respawns.push({ species: c.species, home, t: B.respawn.delay })
    }
  }

  private stepRemains(dt: number) {
    for (const c of this.creatures) if (c.life === 'remains') { c.deadFor += dt; if (ORDINARY.includes(c.species) && c.deadFor > B.consume.remainsLife) c.life = 'consumed' }
    if (this.creatures.some(c => c.life === 'consumed')) this.creatures = this.creatures.filter(c => c.life !== 'consumed')
  }

  private stepConsume(dt: number) {
    const p = this.player
    if (!p.alive || p.action) { p.consuming = null; return }
    const near = (c: Creature) => c.life === 'remains' && c.species !== 'boar' && dist(p, c) <= B.consume.range
    let c = p.consuming && this.creatures.find(x => x.id === p.consuming!.id)
    if (!c || !near(c)) {
      p.consuming = null
      c = this.creatures.filter(near).sort((a, b) => dist(p, a) - dist(p, b))[0]
      if (!c) return
      p.consuming = { id: c.id, t: 0 }
    }
    p.consuming!.t += dt
    if (p.consuming!.t >= B.consume.time) this.consume(c)
  }

  /** The only place rewards are granted. A creature pays out once, on the change from remains to consumed. */
  consume(c: Creature) {
    if (c.life !== 'remains' || c.species === 'boar' || !this.player.alive) return false
    const d = SPECIES[c.species], g = this.progress, knew = learned(g)
    c.life = 'consumed'
    this.player.consuming = null
    const before = g.health
    g.health = Math.min(this.maxHealth, g.health + d.heal)
    g.biomass += d.biomass
    if (d.diet) g.diet[d.diet]++
    if (HUNTERS.includes(c.species)) g.mantis++
    if (d.elder && !g.elders.includes(d.elder)) { g.elders.push(d.elder); this.emit({ type: 'elder-eaten', species: c.species, left: this.brambles }) }
    this.emit({ type: 'consume', species: c.species, diet: d.diet, biomass: d.biomass, heal: g.health - before, x: c.x, z: c.z })
    for (const form of refreshUnlocks(g)) this.emit({ type: 'unlock', form })
    for (const id of learned(g)) if (!knew.includes(id)) this.emit({ type: 'learn', id })
    this.emit({ type: 'save' })
    return true
  }

  private stepRespawns(dt: number) {
    for (const r of this.respawns) r.t -= dt
    this.respawns = this.respawns.filter(r => {
      if (r.t > 0 || dist(this.player, SPECIES[r.species].homes[r.home]) < B.respawn.minPlayerDistance) return true
      this.spawn(r.species, r.home)
      return false
    })
  }

  private stepProjectiles(dt: number) {
    this.projectiles = this.projectiles.filter(b => {
      const a = ABILITIES.venom[b.stage], d = a.speed * dt
      b.x += b.dx * d; b.z += b.dz * d; b.left -= d
      for (const c of this.creatures) {
        if (c.life !== 'alive' || dist(b, c) > SPECIES[c.species].radius + 0.35) continue
        // Refresh, never stack.
        this.afflict(c, { left: a.duration, dps: a.dps, slow: a.slow })
        this.damage(c, a.hit * this.form.power)
        this.emit({ type: 'venom-hit', x: b.x, z: b.z })
        return false
      }
      if (!isFree(b.x, b.z, 0.1, true)) { this.emit({ type: 'venom-hit', x: b.x, z: b.z }); return false }
      return b.left > 0
    })
  }

  // ---------------------------------------------------------------- creatures

  private setMood(c: Creature, m: Mood, t = 0) { c.mood = m; c.t = t; c.path = []; c.repath = 0; c.target = null }

  private stepCreature(c: Creature, dt: number) {
    if (c.venom) {
      const v = c.venom, tick = Math.min(dt, v.left)
      v.left -= tick
      const before = Math.floor(v.left * 2 + 1e-6)
      const dps = v.dps * (c.species === 'boar' ? BOAR.brambles[this.brambles] : 1)
      c.health -= dps * tick
      this.lastCombat = this.time
      // Numbers appear twice a second; damage itself is continuous.
      if (Math.floor((v.left + tick) * 2 + 1e-6) !== before) this.emit({ type: 'hit', id: c.id, x: c.x, z: c.z, amount: dps / 2, poison: true, burn: v.burn })
      if (c.health <= 0) { c.health = 1e-9; this.damage(c, 1, true); return }
      if (v.left <= 0) c.venom = null
    }
    c.t -= dt
    c.moving = false
    if (this.pulled(c)) { c.moving = true; c.leap = undefined; return }
    const slow = c.venom ? 1 - c.venom.slow * (c.species === 'boar' ? 0.5 : 1) : 1
    if (c.species === 'boar') this.stepBoar(c, dt, slow)
    else if (SPECIES[c.species].elder) this.stepElder(c, dt, slow)
    else if (c.species === 'frog') this.stepFrog(c, dt, slow)
    else if (!SPECIES[c.species].hostile) this.stepGrazer(c, dt, slow)
    else this.stepHunter(c, dt, slow)
  }

  private walk(c: Creature, to: Vec, speed: number, dt: number) {
    const d = SPECIES[c.species]
    let goal = to
    c.repath -= dt
    if (c.repath <= 0) {
      c.repath = 0.5 + this.rand() * 0.2
      c.path = lineClear(c, to, d.radius, d.swims) ? [] : findPath(c, to, d.radius, d.swims) ?? []
    }
    while (c.path.length && dist(c, c.path[0]) < 0.6) c.path.shift()
    if (c.path.length) goal = c.path[0]
    const dd = dist(c, goal)
    if (dd < 0.05) return
    const step = Math.min(dd, speed * dt)
    c.facing = turn(c.facing, angleTo(c, goal), 9 * dt)
    c.moving = true
    return moveBody(c, ((goal.x - c.x) / dd) * step, ((goal.z - c.z) / dd) * step, d.radius, d.swims, true)
  }

  private wander(c: Creature, dt: number, slow: number) {
    const d = SPECIES[c.species]
    if (c.mood === 'idle') {
      if (c.t > 0) return
      this.setMood(c, 'wander', 6)
      c.target = this.pointNear(c.home, Math.max(1, c.home.r), d.radius)
    } else if (c.t <= 0 || !c.target || dist(c, c.target) < 0.4) this.setMood(c, 'idle', 1 + this.rand() * 2.5)
    else this.walk(c, c.target, d.speed * slow, dt)
  }

  private stepGrazer(c: Creature, dt: number, slow: number) {
    const d = SPECIES[c.species], p = this.player, b = d.bolt ?? { run: 2.4, rest: 1.1 }
    if (c.mood === 'flee') {
      if (c.t <= 0) { if (dist(c, p) > d.sense || c.t < -b.rest) this.setMood(c, 'idle', 0.4); return }
      c.target ??= this.fleePoint(c, 7)
      if (dist(c, c.target) < 0.6) c.target = this.fleePoint(c, 7)
      this.walk(c, c.target, d.fleeSpeed * slow, dt)
      return
    }
    // Bold until approached closely, then runs in bursts.
    if (p.alive && dist(c, p) < d.sense * 0.6) this.setMood(c, 'flee', b.run)
    else this.wander(c, dt, slow)
  }

  private fleePoint(c: Creature, far: number): Vec {
    const d = SPECIES[c.species], away = angleTo(this.player, c)
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      // Bias back towards home so prey never drifts across the map.
      const strayed = dist(c, c.home) > d.leash ? 0.6 : 0
      const a = away + off + strayed * wrap(angleTo(c, c.home) - away)
      const q = { x: c.x + Math.sin(a) * far, z: c.z + Math.cos(a) * far }
      if (isFree(q.x, q.z, d.radius, d.swims) && !inHollow(q, 1)) return q
    }
    return { x: c.home.x, z: c.home.z }
  }

  private stepFrog(c: Creature, dt: number, slow: number) {
    const d = SPECIES.frog, p = this.player
    if (c.hop) {
      c.hop = Math.max(0, c.hop - dt)
      c.moving = true
      const sp = (c.mood === 'flee' ? d.fleeSpeed : d.speed * 0.55) * slow
      moveBody(c, Math.sin(c.facing) * sp * dt, Math.cos(c.facing) * sp * dt, d.radius, true, true)
      if (c.hop === 0) { c.hop = undefined; c.t = c.mood === 'flee' ? 0.62 : 0.8 + this.rand() * 1.6 }
      return
    }
    const threat = p.alive && dist(c, p) < d.sense
    if (threat && c.mood !== 'flee') this.setMood(c, 'flee', 0.3)
    if (c.t > 0) return
    if (c.mood === 'flee' && !threat) { this.setMood(c, 'return', waterAt(c.x, c.z) === 'land' ? 0.6 : 2.5); return }
    let to: Vec
    if (c.mood === 'flee') {
      const away = angleTo(p, c), pond = angleTo(c, MAP.pond)
      const inWater = waterAt(c.x, c.z) === 'deep'
      // Water is cover, unless that means jumping at the player.
      const a = !inWater && Math.abs(wrap(pond - away)) < 1.9 ? away + wrap(pond - away) * 0.6 : away
      to = { x: c.x + Math.sin(a) * 3, z: c.z + Math.cos(a) * 3 }
    } else {
      if (dist(c, c.home) < c.home.r + 0.6) c.mood = 'idle'
      to = c.mood === 'return' ? c.home : this.pointNear(c.home, Math.max(1, c.home.r), d.radius, true)
    }
    c.facing = angleTo(c, to)
    c.hop = 0.45
  }

  private canChase(c: Creature) {
    const d = SPECIES[c.species]
    return this.player.alive && !this.safe && dist(this.player, c.home) < d.leash + c.home.r && this.player.water !== 'deep'
  }

  private stepHunter(c: Creature, dt: number, slow: number) {
    const d = SPECIES[c.species], p = this.player, at = d.attack!, gap = dist(c, p) - d.radius - B.player.radius
    if (this.hunting(c) && !this.canChase(c)) this.setMood(c, 'return', 14)
    switch (c.mood) {
      case 'pursue':
        if (gap < at.range * 0.7) { this.setMood(c, 'windup', at.windup); this.emit({ type: 'enemy-attack', id: c.id }); return }
        this.walk(c, p, d.fleeSpeed * slow, dt)
        return
      case 'windup':
        // Tracks loosely at first, then commits.
        if (c.t > at.windup * 0.45) c.facing = turn(c.facing, angleTo(c, p), 5 * dt)
        if (c.t > 0) return
        if (at.lunge) { c.charge = { dx: Math.sin(c.facing), dz: Math.cos(c.facing), left: at.lunge, hit: false, chain: 0 }; return this.setMood(c, 'lunge', 1) }
        if (gap < at.range && Math.abs(wrap(angleTo(c, p) - c.facing)) < at.halfArc) this.hurtPlayer(at.damage, c)
        this.setMood(c, 'recover', at.recover)
        return
      case 'lunge': {
        const l = c.charge!, step = Math.min(l.left, 14 * dt)
        const wall = moveBody(c, l.dx * step, l.dz * step, d.radius, d.swims, true)
        l.left -= step
        c.moving = true
        if (!l.hit && gap < 0.1) { l.hit = true; this.hurtPlayer(at.damage, c) }
        if (l.left > 1e-3 && !wall) return
        c.charge = undefined
        this.setMood(c, 'recover', at.recover)
        return
      }
      case 'recover':
        if (c.t <= 0) this.setMood(c, 'pursue')
        return
      case 'return':
        if (dist(c, c.home) < c.home.r + 0.8 || c.t <= 0) { c.health = d.health; this.setMood(c, 'idle', 1) }
        else this.walk(c, c.home, d.speed * 1.8 * slow, dt)
        return
      default:
        if (this.canChase(c) && dist(c, p) < d.sense && lineClear(c, p, 0.2, true)) this.setMood(c, 'pursue')
        else this.wander(c, dt, slow)
    }
  }

  // ---------------------------------------------------------------- elders

  private stepElder(c: Creature, dt: number, slow: number) {
    const p = this.player, d = SPECIES[c.species], L = ELDER.leap, angry = c.health < d.health * ELDER.angryAt
    const gap = dist(c, p) - d.radius - B.player.radius
    const C = c.species === 'cinderback' || c.species === 'broodmother' ? ELDER.charge[c.species] : null
    const K = c.species === 'magmaw' ? ELDER.erupt : c.species === 'stormwing' ? ELDER.volley : null
    const rest = () => this.setMood(c, 'pursue', ELDER.approach.min + this.rand() * (ELDER.approach.max - ELDER.approach.min))
    if (this.hunting(c) && c.mood !== 'leap' && (!p.alive || this.safe || p.water === 'deep' || dist(p, c.home) > d.leash)) {
      c.leap = c.charge = undefined
      this.eruptions = this.blades = []
      this.setMood(c, 'return', 14)
      if (p.alive) this.emit({ type: 'elder-reset', species: c.species })
    }
    switch (c.mood) {
      case 'pursue': {
        if (c.t > 0) { if (gap > (c.species === 'stormwing' ? ELDER.volley.keep : 0.4)) this.walk(c, p, d.speed * slow, dt); return }
        c.facing = angleTo(c, p)
        if (K) { c.casts = angry ? K.angry : K.count; return this.setMood(c, 'cast-windup', K.windup) }
        if (!C) { c.leap = { from: { x: c.x, z: c.z }, to: { x: p.x, z: p.z }, t: 0, chain: angry ? 2 : 1 }; return this.setMood(c, 'leap-windup', L.windup) }
        if (c.species === 'broodmother') {
          const n = c.brood ?? 0, N = ELDER.brood
          if (n < N.at.length && c.health < d.health * N.at[n]) { c.brood = n + 1; return this.callBrood(c) }
          if (gap < d.attack!.range * 0.7) { this.emit({ type: 'enemy-attack', id: c.id }); return this.setMood(c, 'windup', d.attack!.windup) }
        }
        c.charge = { dx: 0, dz: 0, left: 0, hit: false, chain: angry && c.species === 'cinderback' ? 1 : 0 }
        return this.setMood(c, 'charge-windup', C.windup)
      }
      case 'charge-windup': {
        if (c.t > C!.lock) c.facing = turn(c.facing, angleTo(c, p), 7 * dt)
        if (c.t > 0) return
        Object.assign(c.charge!, { dx: Math.sin(c.facing), dz: Math.cos(c.facing), left: C!.distance, hit: false })
        return this.setMood(c, 'charge', 3)
      }
      case 'charge': {
        const ch = c.charge!, step = Math.min(ch.left, C!.speed * slow * dt)
        const crash = moveBody(c, ch.dx * step, ch.dz * step, d.radius, d.swims, true)
        ch.left -= step
        c.moving = true
        if (!ch.hit && dist(c, p) < d.radius + B.player.radius - 0.1) { ch.hit = true; this.hurtPlayer(C!.damage, c); if (!p.alive) return }
        if (!crash && ch.left > 1e-3) return
        if (crash) this.emit({ type: 'elder-crash', x: c.x, z: c.z })
        else if (ch.chain > 0) { ch.chain--; return this.setMood(c, 'charge-windup', C!.windup) }
        c.charge = undefined
        return this.setMood(c, 'recover', crash ? C!.crashRecover : C!.recover)
      }
      case 'cast-windup': case 'cast': {
        c.facing = turn(c.facing, angleTo(c, p), 5 * dt)
        if (c.species === 'stormwing' && gap < ELDER.volley.keep) {
          // Backs off, sliding toward the middle of the den so it never ends up against a wall.
          const away = angleTo(p, c), mid = angleTo(c, c.home), pull = Math.min(1, dist(c, c.home) / 6), m = 6 * slow * dt
          moveBody(c, (Math.sin(away) + Math.sin(mid) * pull) * m, (Math.cos(away) + Math.cos(mid) * pull) * m, d.radius, true, true)
          c.moving = true
        }
        if (c.t > 0) return
        this.cast(c)
        c.casts!--
        return this.setMood(c, c.casts! > 0 ? 'cast' : 'recover', c.casts! > 0 ? K!.gap : K!.recover)
      }
      case 'leap-windup': {
        const l = c.leap!
        c.facing = turn(c.facing, angleTo(c, p), 9 * dt)
        l.to = this.landing(c)
        if (c.t > 0) return
        l.from = { x: c.x, z: c.z }; l.t = 0
        return this.setMood(c, 'leap', L.time)
      }
      case 'leap': {
        const l = c.leap!
        l.t = Math.min(1, l.t + dt / L.time)
        c.x = l.from.x + (l.to.x - l.from.x) * l.t
        c.z = l.from.z + (l.to.z - l.from.z) * l.t
        c.moving = true
        if (l.t < 1) return
        this.emit({ type: 'stomp', x: c.x, z: c.z, radius: L.radius })
        const again = l.chain-- > 0
        if (!again) c.leap = undefined
        this.setMood(c, again ? 'leap-windup' : 'recover', again ? L.again : L.recover)
        if (dist(c, p) < L.radius + B.player.radius * 0.5) this.hurtPlayer(L.damage, c)
        return
      }
      case 'windup': {
        const at = d.attack!
        if (c.t > at.windup * 0.45) c.facing = turn(c.facing, angleTo(c, p), 5 * dt)
        if (c.t > 0) return
        this.setMood(c, 'recover', at.recover)
        if (gap < at.range && Math.abs(wrap(angleTo(c, p) - c.facing)) < at.halfArc) this.hurtPlayer(at.damage, c)
        return
      }
      case 'recover': if (c.t <= 0) rest(); return
      case 'return':
        if (dist(c, c.home) < 0.6 || c.t <= 0) { c.health = d.health; c.venom = null; c.brood = 0; this.setMood(c, 'idle'); c.x = c.home.x; c.z = c.home.z }
        else this.walk(c, c.home, d.speed * 2, dt)
        return
      default:
        if (p.alive && !this.safe && p.water !== 'deep' && dist(p, c) < d.sense) { rest(); this.emit({ type: 'elder-wake', species: c.species }) }
        else c.facing = turn(c.facing, 0, dt)
    }
  }

  /** Where a jump at the player would come down: the nearest open floor short of them. */
  private landing(c: Creature): Vec {
    const p = this.player, r = SPECIES[c.species].radius * 0.7, a = angleTo(c, p)
    for (let d = Math.min(ELDER.leap.reach, dist(c, p)); d > 0.5; d -= 0.4) {
      const q = { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d }
      if (isFree(q.x, q.z, r, false) && !inHollow(q, 1.5)) return q
    }
    return { x: c.x, z: c.z }
  }

  private cast(c: Creature) {
    const p = this.player, V = ELDER.volley
    if (c.species === 'magmaw') { this.eruptions.push({ id: this.nextId++, x: p.x, z: p.z, t: ELDER.erupt.fuse }); return }
    // Alternate volleys are shifted by half a gap, so standing still never works twice.
    const a = angleTo(c, p), shift = c.casts! % 2 ? 0.5 : 0
    for (let i = 0; i < V.blades; i++) { const o = a + (i - (V.blades - 1) / 2 + shift) * V.spread; this.blades.push({ id: this.nextId++, x: c.x + Math.sin(o) * 0.9, z: c.z + Math.cos(o) * 0.9, dx: Math.sin(o), dz: Math.cos(o), left: V.range }) }
    this.emit({ type: 'volley', x: c.x, z: c.z })
  }

  private callBrood(c: Creature) {
    const N = ELDER.brood, here = this.creatures.filter(q => q.species === 'spider' && q.home === c.home && q.life === 'alive').length
    for (let i = 0; i < Math.min(N.count, N.cap - here); i++) {
      const s = this.spawn('spider', 0), q = this.pointNear({ x: c.x + (i ? 1.8 : -1.8), z: c.z }, 0.6, SPECIES.spider.radius)
      // Sharing the den as home, not one of the species' own homes, keeps them out of the respawn list.
      Object.assign(s, { ...q, home: c.home, facing: c.facing })
      this.setMood(s, 'pursue')
    }
    this.emit({ type: 'brood', x: c.x, z: c.z })
    this.setMood(c, 'recover', N.recover)
  }

  // ---------------------------------------------------------------- boar

  resetBoar() {
    const c = this.boar
    if (!c || c.life !== 'alive' || (c.mood === 'idle' && c.health === SPECIES.boar.health)) return
    c.health = SPECIES.boar.health
    c.venom = null
    c.charge = undefined
    this.setMood(c, 'return', 10)
    this.emit({ type: 'boar-reset' })
  }

  private stepBoar(c: Creature, dt: number, slow: number) {
    const p = this.player, d = SPECIES.boar, C = BOAR.charge, S = BOAR.stomp, enraged = c.health < d.health * BOAR.enrageAt
    const awake = this.hunting(c)
    if (awake && !inArena(p, BOAR.resetMargin)) return this.resetBoar()
    const gap = dist(c, p) - d.radius - B.player.radius
    const windup = enraged ? BOAR.enragedWindup : C.windup
    switch (c.mood) {
      case 'pursue': {
        if (gap < S.trigger * 0.55 || (c.t <= 0 && gap < S.trigger)) return this.setMood(c, 'stomp-windup', S.windup)
        if (c.t <= 0) { c.charge = { dx: 0, dz: 0, left: 0, hit: false, chain: enraged ? 1 : 0 }; return this.setMood(c, 'charge-windup', windup) }
        this.boarMove(c, angleTo(c, p), d.speed * (enraged ? 1.3 : 1) * slow * dt, 3 * dt)
        return
      }
      case 'charge-windup': {
        if (c.t > C.lock) c.facing = turn(c.facing, angleTo(c, p), 7 * dt)
        if (c.t > 0) return
        const ch = c.charge!
        ch.dx = Math.sin(c.facing); ch.dz = Math.cos(c.facing); ch.hit = false
        ch.left = Math.min(C.maxDistance, dist(c, p) + C.overshoot)
        this.setMood(c, 'charge', 3)
        return
      }
      case 'charge': {
        const ch = c.charge!, step = Math.min(ch.left, C.speed * slow * dt)
        c.x += ch.dx * step; c.z += ch.dz * step; ch.left -= step
        c.moving = true
        if (!ch.hit && dist(c, p) < d.radius + B.player.radius - 0.1) { ch.hit = true; this.hurtPlayer(C.damage, c) }
        if ((c.mood as Mood) !== 'charge') return // the hit ended the fight
        const crash = this.clampToArena(c)
        if (!crash && ch.left > 1e-3) return
        if (crash) this.emit({ type: 'boar-crash' })
        if (!crash && ch.chain > 0) { ch.chain--; return this.setMood(c, 'charge-windup', windup) }
        c.charge = undefined
        this.setMood(c, 'recover', crash ? C.wallRecover : C.recover)
        return
      }
      case 'stomp-windup':
        if (c.t > 0) return
        this.emit({ type: 'stomp', x: c.x, z: c.z, radius: S.radius })
        this.setMood(c, 'recover', S.recover)
        if (dist(c, p) < S.radius + B.player.radius * 0.5) this.hurtPlayer(S.damage, c)
        return
      case 'recover':
        if (c.t <= 0) this.setMood(c, 'pursue', BOAR.approach.min + this.rand() * (BOAR.approach.max - BOAR.approach.min))
        return
      case 'return':
        if (dist(c, c.home) < 0.5 || c.t <= 0) { this.setMood(c, 'idle'); c.x = c.home.x; c.z = c.home.z; return }
        this.boarMove(c, angleTo(c, c.home), d.speed * 2 * dt, 5 * dt)
        return
      default:
        if (p.alive && inArena(p, -0.5)) { this.setMood(c, 'pursue', 1.2); this.emit({ type: 'boar-wake' }) }
        else c.facing = turn(c.facing, 0, dt)
    }
  }

  private boarMove(c: Creature, ang: number, step: number, maxTurn: number) {
    c.facing = turn(c.facing, ang, maxTurn)
    c.x += Math.sin(c.facing) * step
    c.z += Math.cos(c.facing) * step
    c.moving = true
    this.clampToArena(c)
  }

  private clampToArena(c: Creature) {
    const a = MAP.arena, m = a.r - SPECIES.boar.radius * 0.6, d = dist(c, a)
    if (d <= m) return false
    c.x = a.x + ((c.x - a.x) / d) * m
    c.z = a.z + ((c.z - a.z) / d) * m
    return true
  }
}
