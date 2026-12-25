import { describe, expect, it } from 'vitest'
import { type FormId } from '../../src/data/forms'
import { ELDER, ELDERS, SPECIES } from '../../src/data/species'
import { MAP } from '../../src/data/world'
import { Sim } from '../../src/sim/sim'
import { STEP, boarBot, elderBot } from './bot'

const arena = (form: FormId, seed: number) => { const s = new Sim(undefined, seed); s.creatures = s.creatures.filter(c => c.species === 'boar'); s.progress.form = form; s.progress.elders = ['beetle', 'frog', 'spider']; Object.assign(s.player, { x: 0, z: MAP.arena.z + 9, facing: Math.PI }); return s }

describe('elders', () => {
  const den = (id: (typeof ELDERS)[number], form: FormId, seed: number) => { const s = new Sim(undefined, seed), h = SPECIES[id].homes[0]; s.creatures = s.creatures.filter(c => c.species === id); (s as any).respawns = []; s.progress.form = form; Object.assign(s.player, { x: h.x, z: h.z - 5.5, facing: 0 }); return s }
  it.each(ELDERS)('%s can be dodged at base speed', id => {
    let hits = 0
    for (let seed = 1; seed <= 6; seed++) { const s = den(id, 'slime', seed); let woke = false; for (let t = 0; t < 60; t += STEP) { const e = s.creatures[0]; woke ||= e.mood !== 'idle'; s.step(STEP, elderBot(s, e, false)); hits += s.drain().filter(q => q.type === 'hurt').length; s.progress.health = 100 } expect(woke).toBe(true) }
    console.log(id, 'hits while only dodging, 6 minutes:', hits); expect(hits).toBeLessThanOrEqual(6)
  })
  it.each(ELDERS.flatMap(e => (['slime', 'armored1', 'amphibious1', 'venomous1', 'armored2', 'amphibious2', 'venomous2'] as FormId[]).map(f => [e, f] as const)))('%s falls to %s', (id, form) => {
    const out: string[] = []; let wins = 0
    for (let seed = 1; seed <= 4; seed++) {
      const s = den(id, form, seed); let t = 0; const e = s.creatures[0]
      for (; t < 240 && s.player.alive && s.progress.elders.length === 0; t += STEP) s.step(STEP, e.life === 'alive' ? elderBot(s, e, true) : { x: Math.sign(Math.round(e.x - s.player.x)), z: Math.sign(Math.round(e.z - s.player.z)), attack: false, ability: false })
      if (s.progress.elders.length) wins++
      out.push(`${s.progress.elders.length ? 'win' : 'loss'} ${t.toFixed(0)}s hp ${s.progress.health.toFixed(0)}`)
    }
    console.log('elder', id, form, out.join(' | ')); expect(wins).toBeGreaterThanOrEqual(form.endsWith('2') ? 3 : 2)
  })
  it('one swallowed elder pays once, stays gone, and strips one layer of brambles', () => {
    const s = den('cinderback', 'slime', 1), e = s.creatures[0], boar = s.spawn('boar', 0)
    s.damage(boar, 100); const first = SPECIES.boar.health - boar.health
    expect(s.gulpable(e)).toBe(false); e.health = SPECIES.cinderback.health * 0.1; Object.assign(s.player, { x: e.x, z: e.z - 3, facing: 0 })
    let eaten = 0; for (let t = 0; t < 3; t += STEP) { s.step(STEP, { x: 0, z: 0, attack: true, ability: false }); eaten += s.drain().filter(q => q.type === 'elder-eaten').length }
    expect(eaten).toBe(1); expect(s.progress).toMatchObject({ elders: ['beetle'], biomass: 20 }); expect(s.brambles).toBe(2)
    const h = boar.health; s.damage(boar, 100); expect(h - boar.health).toBeGreaterThan(first * 1.3)
    expect(new Sim(s.progress).creatures.some(c => c.species === 'cinderback')).toBe(false)
  })
  it('leaving the den resets the elder, and called spiders never pile up', () => {
    const s = den('broodmother', 'slime', 2), e = s.creatures[0]; s.damage(e, 200)
    for (let t = 0; t < 40; t += STEP) { s.step(STEP, elderBot(s, e, false)); s.progress.health = 100; if (t > 20 && t < 20.02) { e.health = 60; e.brood = 0 } }
    expect(s.creatures.filter(c => c.species === 'spider').length).toBeGreaterThan(0); expect(s.creatures.filter(c => c.species === 'spider').length).toBeLessThanOrEqual(ELDER.brood.cap)
    Object.assign(s.player, { x: 0, z: 32 }); for (let t = 0; t < 16; t += STEP) s.step(STEP, { x: 0, z: 0, attack: false, ability: false })
    expect(e.health).toBe(SPECIES.broodmother.health); expect(e.mood).toBe('idle')
  })
})

describe('bramble boar', () => {
  it('every attack is avoidable with base movement alone', () => {
    let hits = 0
    for (let seed = 1; seed <= 8; seed++) { const s = arena('slime', seed); for (let t = 0; t < 60; t += STEP) { s.step(STEP, boarBot(s, false)); hits += s.drain().filter(e => e.type === 'hurt').length; s.progress.health = 100 } expect(s.boar!.mood).not.toBe('idle') }
    console.log('hits while only dodging, 8 minutes:', hits)
    expect(hits).toBeLessThanOrEqual(4)
  })
  it.each(['armored2', 'amphibious2', 'venomous2'] as FormId[])('%s can win', form => {
    const out: string[] = []
    let wins = 0
    for (let seed = 1; seed <= 6; seed++) {
      const s = arena(form, seed); let t = 0, won = 0
      for (; t < 720 && s.player.alive && !s.progress.victory; t += STEP) { s.step(STEP, boarBot(s, true)); won += s.drain().filter(e => e.type === 'victory').length }
      if (s.progress.victory) { wins++; expect(won).toBe(1) }
      out.push(`${s.progress.victory ? 'win' : 'loss'} ${t.toFixed(0)}s hp ${s.progress.health.toFixed(0)}`)
    }
    console.log(form, out.join(' | ')); expect(wins).toBeGreaterThanOrEqual(5)
  })
  it('leaving resets the boar without refunding the player, and victory is permanent', () => {
    const s = arena('armored2', 1); s.progress.biomass = 9; s.progress.health = 50
    const run = (n: number) => { for (let t = 0; t < n; t += STEP) s.step(STEP, { x: 0, z: 0, attack: false, ability: false }) }
    run(0.5); s.damage(s.boar!, 100); s.player.z = MAP.arena.z + 25; run(0.1)
    expect(s.boar!.health).toBe(SPECIES.boar.health); expect(s.progress).toMatchObject({ biomass: 9, health: 50 })
    s.damage(s.boar!, 9999); expect(s.progress.victory).toBe(true); run(60); expect(s.creatures.filter(c => c.species === 'boar' && c.life === 'alive')).toHaveLength(0)
    expect(new Sim(s.progress).boar).toBeUndefined()
  })
})
