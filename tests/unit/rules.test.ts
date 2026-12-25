import { describe, expect, it } from 'vitest'
import { ABILITIES, BALANCE as B } from '../../src/data/balance'
import { DIETS, FORMS, type FormId } from '../../src/data/forms'
import { ORDINARY, SPECIES, type SpeciesId } from '../../src/data/species'
import { MAP, SOLIDS, dist, inHollow, waterAt } from '../../src/data/world'
import { applyDeath, evolve, evolveBlock, newProgress, price, refreshUnlocks } from '../../src/sim/progression'
import { NO_INPUT, Sim, type Creature, type Input, type SimEvent } from '../../src/sim/sim'

const SAFE = { inHollow: true, alive: true, inCombat: false }
const run = (s: Sim, sec: number, input: Input | ((s: Sim) => Input) = NO_INPUT) => {
  const ev: SimEvent[] = []
  for (let i = 0; i < Math.round(sec / B.step); i++) { s.step(B.step, typeof input === 'function' ? input(s) : input); ev.push(...s.drain()) }
  return ev
}
/** Empty world with the player on open ground. */
const empty = (form: FormId = 'slime') => {
  const s = new Sim()
  s.creatures = []
  ;(s as any).respawns = []
  s.progress.form = form
  s.player.x = 0; s.player.z = 3; s.player.facing = Math.PI
  return s
}
const put = (s: Sim, sp: SpeciesId, x: number, z: number): Creature => { const c = s.spawn(sp, 0); c.x = x; c.z = z; c.home = { x, z, r: 1 }; c.t = 99; return c }

describe('progression', () => {
  it('unlocks at 8 and 25, in any form, and Stage II only after Stage I', () => {
    const p = newProgress()
    p.diet.frog = 4; expect(refreshUnlocks(p)).toEqual([])
    p.diet.frog = 8; expect(refreshUnlocks(p)).toEqual(['amphibious1'])
    expect(refreshUnlocks(p)).toEqual([])
    p.diet.frog = 25; expect(refreshUnlocks(p)).toEqual(['amphibious2'])
    const q = newProgress(); q.diet.beetle = 25
    expect(refreshUnlocks(q)).toEqual(['armored1', 'armored2'])
  })
  it('keeps unlocked and purchased separate and requires Stage I to be bought first', () => {
    const p = newProgress(); p.diet.beetle = 25; p.biomass = 100; refreshUnlocks(p)
    expect(p.purchased).toEqual(['slime'])
    expect(evolveBlock(p, 'armored2', SAFE)).toBe('needs-form')
    expect(evolve(p, 'armored1', SAFE)).toBeNull(); expect(p.biomass).toBe(80)
    expect(evolve(p, 'armored2', SAFE)).toBeNull(); expect(p.biomass).toBe(20)
  })
  it('charges once on repeated taps', () => {
    const p = newProgress(); p.diet.spider = 8; p.biomass = 40; refreshUnlocks(p)
    expect(evolve(p, 'venomous1', SAFE)).toBeNull()
    expect(evolve(p, 'venomous1', SAFE)).toBe('current')
    expect(p.biomass).toBe(20)
  })
  it('switching back costs 10, the slime is free, health share is kept', () => {
    const p = newProgress(); p.diet.beetle = 8; p.biomass = 35; p.health = 40; refreshUnlocks(p)
    evolve(p, 'armored1', SAFE); expect(p.health).toBe(40)
    expect(price(p, 'slime')).toBe(0); evolve(p, 'slime', SAFE); expect(p.biomass).toBe(15)
    evolve(p, 'armored1', SAFE); expect(p.biomass).toBe(5); expect(p.health).toBe(40)
  })
  it('leaves state unchanged when blocked', () => {
    const p = newProgress(); p.diet.beetle = 8; p.biomass = 19; refreshUnlocks(p)
    const before = JSON.stringify(p)
    expect(evolve(p, 'armored1', SAFE)).toBe('biomass')
    p.biomass = 20
    expect(evolve(p, 'armored1', { ...SAFE, inHollow: false })).toBe('not-safe')
    expect(evolve(p, 'armored1', { ...SAFE, inCombat: true })).toBe('combat')
    expect(evolve(p, 'armored1', { ...SAFE, alive: false })).toBe('dead')
    expect(evolve(p, 'amphibious1', SAFE)).toBe('locked')
    p.biomass = 19; expect(JSON.stringify(p)).toBe(before)
  })
  it('death takes 20% rounded down and keeps everything else', () => {
    const p = newProgress(); p.biomass = 14; p.health = 0; p.diet.beetle = 9; p.victory = true; refreshUnlocks(p)
    expect(applyDeath(p)).toBe(2)
    expect(p).toMatchObject({ biomass: 12, health: 100, victory: true, unlocked: ['slime', 'armored1'], diet: { beetle: 9 } })
    p.biomass = 4; expect(applyDeath(p)).toBe(0)
  })
})

describe('combat and consuming', () => {
  it('hits the nearest enemy in the forward arc with damage and cooldown from the rules', () => {
    const s = empty(), front = put(s, 'mantis', 0, 1.2), far = put(s, 'mantis', 0, -3)
    front.mood = far.mood = 'recover'
    run(s, 0.3, { ...NO_INPUT, attack: true })
    expect(front.health).toBe(SPECIES.mantis.health - 12); expect(far.health).toBe(SPECIES.mantis.health)
    run(s, 0.2, { ...NO_INPUT, attack: true }); expect(front.health).toBe(SPECIES.mantis.health - 12)
    run(s, 0.25, { ...NO_INPUT, attack: true }); expect(front.health).toBe(SPECIES.mantis.health - 24)
  })
  it('turns to face an enemy behind when stationary', () => {
    const s = empty(), c = put(s, 'spider', 0, 4.3); s.player.facing = Math.PI; c.mood = 'recover'
    run(s, 0.2, { ...NO_INPUT, attack: true }); expect(c.health).toBe(SPECIES.spider.health - 12)
  })
  it('holding inhales: prey is dragged in, swallowed whole, and rewarded once', () => {
    const s = empty(), c = put(s, 'beetle', 0, -1.5), ev = run(s, 1.6, { ...NO_INPUT, attack: true })
    expect(ev.filter(e => e.type === 'gulp')).toHaveLength(1); expect(ev.filter(e => e.type === 'kill')).toHaveLength(1); expect(ev.filter(e => e.type === 'consume')).toHaveLength(1)
    expect(c.life).toBe('consumed'); expect(s.progress).toMatchObject({ biomass: 3, diet: { beetle: 1 } })
  })
  it('a killing bite leaves prey close enough to eat; a survivor is shoved back', () => {
    const bite = (hp: number) => { const s = empty(), c = put(s, 'beetle', 0, 1.6); c.health = hp; c.mood = 'recover'; c.t = 9; run(s, 0.05, { ...NO_INPUT, attack: true }); const z = c.z; const ev = run(s, 1.2); return { ate: ev.some(e => e.type === 'consume'), moved: z - c.z } }
    expect(bite(1).ate).toBe(true); expect(bite(36)).toMatchObject({ ate: false }); expect(bite(36).moved).toBeGreaterThan(0.4)
  })
  it('a tap only bites, and inhaling misses what is behind or out of range', () => {
    const s = empty(), c = put(s, 'beetle', 0, -1.5); run(s, 0.1, { ...NO_INPUT, attack: true }); run(s, 1); expect(c.life).toBe('alive')
    const q = empty(), back = put(q, 'spider', 0, 6), far = put(q, 'beetle', 0, -8); back.health = 5; back.mood = 'recover'; run(q, 0.9, { ...NO_INPUT, attack: true })
    expect(back.life).toBe('alive'); expect(far.life).toBe('alive')
  })
  it('big creatures must be weakened first, and the boar never fits', () => {
    for (const [sp, share] of [['spider', 0.5], ['mantis', 0.25]] as const) {
      const s = empty(), c = put(s, sp, 0, -1); c.mood = 'recover'; expect(s.gulpable(c)).toBe(false)
      c.health = SPECIES[sp].health * share; expect(run(s, 1.4, { ...NO_INPUT, attack: true }).some(e => e.type === 'gulp')).toBe(true)
    }
    const s = empty(), b = put(s, 'boar', 0, 0); b.health = 1e6; b.home = { x: 0, z: 0, r: 0 }; b.mood = 'recover'
    const ev = run(s, 2, { ...NO_INPUT, attack: true }); expect(ev.some(e => e.type === 'gulp')).toBe(false); expect(ev.filter(e => e.type === 'hit').length).toBeGreaterThanOrEqual(3)
  })
  it('consumes remains automatically after 0.6 s, once, with capped healing', () => {
    const s = empty(), c = put(s, 'beetle', 0, 2); s.progress.health = 95
    s.damage(c, 999); expect(c.life).toBe('remains')
    expect(run(s, 0.5).some(e => e.type === 'consume')).toBe(false)
    const ev = run(s, 0.3).filter(e => e.type === 'consume')
    expect(ev).toHaveLength(1)
    expect(s.progress).toMatchObject({ biomass: 3, health: 100, diet: { beetle: 1 } })
    expect(s.consume(c)).toBe(false); s.damage(c, 5); run(s, 2)
    expect(s.progress.biomass).toBe(3)
  })
  it('cannot consume the living, cancels out of range, and remains expire', () => {
    const s = empty(), c = put(s, 'beetle', 0, 2)
    expect(s.consume(c)).toBe(false)
    s.damage(c, 999); run(s, 0.4); s.player.x = 5; run(s, 0.1); expect(s.player.consuming).toBeNull()
    s.player.x = 0; run(s, 0.4); expect(s.progress.biomass).toBe(0); s.player.x = 9
    run(s, 45); expect(s.creatures).toHaveLength(0); expect(s.progress.biomass).toBe(0)
  })
  it('a dead player cannot heal, and respawns at safety with one penalty', () => {
    const s = empty(), c = put(s, 'beetle', 0, 2); s.progress.biomass = 20
    s.damage(c, 999); s.hurtPlayer(500, c); s.hurtPlayer(500, c)
    expect(s.consume(c)).toBe(false)
    const ev = run(s, 3)
    expect(ev.filter(e => e.type === 'respawn')).toHaveLength(1)
    expect(s.progress).toMatchObject({ biomass: 16, health: 100 }); expect(s.safe).toBe(true); expect(s.player.alive).toBe(true)
  })
  it('armor reduces damage by 25% and 40%', () => {
    for (const [f, hp] of [['slime', 80], ['armored1', 85], ['armored2', 88]] as const) { const s = empty(f); s.hurtPlayer(20, s.player); expect(s.progress.health).toBeCloseTo(hp) }
  })
})

describe('abilities', () => {
  it('charge hits once per target and stops at solid terrain', () => {
    const s = empty('armored1'), c = put(s, 'mantis', 0, 0); c.mood = 'recover'
    run(s, 0.6, { ...NO_INPUT, ability: true }); expect(c.health).toBe(SPECIES.mantis.health - ABILITIES.charge[0].damage)
    const rock = SOLIDS.find(o => o.kind === 'rock_a')!, q = empty('armored2')
    Object.assign(q.player, { x: rock.x, z: rock.z + rock.r + 1.5, facing: Math.PI })
    run(q, 0.6, { ...NO_INPUT, ability: true }); expect(dist(q.player, rock)).toBeGreaterThanOrEqual(rock.r + B.player.radius - 1e-6)
    expect(q.player.action).toBeNull()
  })
  it('leap rejects blocked landings without spending the cooldown', () => {
    const rock = SOLIDS.find(o => o.kind === 'rock_a')!, s = empty('amphibious1')
    Object.assign(s.player, { x: rock.x, z: rock.z + 5, facing: Math.PI })
    const ev = run(s, 0.05, { ...NO_INPUT, ability: true })
    expect(ev.some(e => e.type === 'ability-rejected')).toBe(true); expect(s.player.action).toBeNull(); expect(s.player.abilityCd).toBeLessThan(0.31)
    const t = empty('amphibious1'); run(t, 0.7, { ...NO_INPUT, ability: true })
    expect(t.player.z).toBeCloseTo(3 - ABILITIES.leap[0].distance); expect(t.player.y).toBe(0)
  })
  it('leap lands beside an enemy ahead and hits it', () => {
    const s = empty('amphibious2'), c = put(s, 'mantis', 0, -1); c.mood = 'recover'
    run(s, 0.8, { ...NO_INPUT, ability: true }); expect(dist(s.player, c)).toBeLessThan(1.6); expect(c.health).toBe(SPECIES.mantis.health - ABILITIES.leap[1].damage)
  })
  it('venom ticks for its full duration, slows, and refreshes instead of stacking', () => {
    const s = empty('venomous1'), c = put(s, 'mantis', 0, -2), a = ABILITIES.venom[0]; c.mood = 'recover'
    run(s, 0.6, { ...NO_INPUT, ability: true }); expect(c.venom).not.toBeNull()
    c.venom = { left: a.duration, dps: a.dps, slow: a.slow }; c.health = 80; c.mood = 'recover'; c.t = 99
    run(s, a.duration + 1); expect(80 - c.health).toBeCloseTo(a.dps * a.duration, 3); expect(c.venom).toBeNull()
    const left: number[] = []
    for (let i = 0; i < 3; i++) { s.projectiles.push({ id: 900 + i, x: c.x, z: c.z + 0.5, dx: 0, dz: -1, left: 5, stage: 0 }); run(s, 0.1); left.push(c.venom!.left); expect(c.venom!.dps).toBe(a.dps) }
    expect(Math.max(...left)).toBeLessThanOrEqual(a.duration)
  })
  it('deep water blocks land forms and carries amphibious ones', () => {
    const go = (f: FormId) => { const s = empty(f); Object.assign(s.player, { x: MAP.pond.x - 15, z: MAP.pond.z }); const ev = run(s, 3, { ...NO_INPUT, x: 1 }); return { s, ev } }
    const land = go('slime'); expect(waterAt(land.s.player.x, land.s.player.z)).toBe('shallow'); expect(land.ev.some(e => e.type === 'deep-water')).toBe(true)
    expect(go('amphibious1').s.player.x).toBeGreaterThan(land.s.player.x + 4)
  })
})

describe('creatures', () => {
  it('populations start at the cap, never exceed it, and return after being eaten', () => {
    const s = new Sim(), count = () => s.creatures.filter(c => ORDINARY.includes(c.species) && c.life === 'alive').length
    const full = ORDINARY.reduce((n, o) => n + SPECIES[o].homes.length, 0); expect(count()).toBe(full)
    for (const c of [...s.creatures]) if (c.species !== 'boar') s.damage(c, 999)
    expect(count()).toBe(0); run(s, B.respawn.delay + 2); expect(count()).toBeGreaterThan(full - 6)
    s.player.x = -45; s.player.z = 45; run(s, 5); s.player.x = 45; run(s, 5); expect(count()).toBe(full)
  })
  it('hostiles stop at the hollow and pursuit ends there', () => {
    const s = empty(), c = put(s, 'mantis', 0, 22); c.home = { x: 0, z: 20, r: 3 }
    Object.assign(s.player, { x: 0, z: 26 - 2 }); c.mood = 'pursue'
    run(s, 0.3); s.player.z = MAP.hollow.z; run(s, 5)
    expect(inHollow(c, 0)).toBe(false); expect(['return', 'idle', 'wander']).toContain(c.mood); expect(s.progress.health).toBeGreaterThan(80); expect(s.canEvolve).toBe(true)
  })
  it('the player can outrun a mantis', () => { expect(SPECIES.mantis.fleeSpeed).toBeLessThan(B.player.speed) })
  it('nothing leaves the map, enters rocks, or walks into deep water over five minutes', () => {
    const s = new Sim(undefined, 5); Object.assign(s.player, { x: 5, z: 8 })
    for (let i = 0; i < 60; i++) {
      run(s, 5, q => { q.progress.health = 100; const a = q.time * 0.23; return { ...NO_INPUT, x: Math.cos(a), z: Math.sin(a * 1.3) } })
      for (const c of s.creatures) {
        expect(Math.abs(c.x)).toBeLessThan(MAP.bound); expect(Number.isFinite(c.x + c.z)).toBe(true)
        if (c.life === 'alive' && !SPECIES[c.species].swims) expect(waterAt(c.x, c.z)).not.toBe('deep')
        expect(inHollow(c, -0.1)).toBe(false)
      }
    }
  })
  it('uses the specified rewards', () => {
    for (const d of DIETS) expect(SPECIES[d]).toMatchObject({ biomass: 3, heal: 10 })
    expect(SPECIES.mantis).toMatchObject({ biomass: 8, heal: 20 }); expect(ORDINARY.reduce((n, o) => n + SPECIES[o].homes.length, 0)).toBe(49)
    expect(FORMS.armored2).toMatchObject({ threshold: 25, cost: 60 }); expect(FORMS.armored1).toMatchObject({ threshold: 8, cost: 20 })
  })
})
