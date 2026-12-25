import { describe, expect, it } from 'vitest'
import { FORMS, type Diet, type FormId } from '../../src/data/forms'
import { SPECIES } from '../../src/data/species'
import { MAP } from '../../src/data/world'
import { Sim } from '../../src/sim/sim'
import { RunBot, STEP, boarBot } from './bot'

const arena = (form: FormId, seed: number) => { const s = new Sim(undefined, seed); s.creatures = s.creatures.filter(c => c.species === 'boar'); s.progress.form = form; Object.assign(s.player, { x: 0, z: MAP.arena.z + 9, facing: Math.PI }); return s }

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
      for (; t < 240 && s.player.alive && !s.progress.victory; t += STEP) { s.step(STEP, boarBot(s, true)); won += s.drain().filter(e => e.type === 'victory').length }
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

describe('full runs', () => {
  it.each([['beetle', 'armored1', 'armored2'], ['frog', 'amphibious1', 'amphibious2'], ['spider', 'venomous1', 'venomous2']] as [Diet, FormId, FormId][])('a fresh player eating %ss reaches Stage II and wins', (diet, one, two) => {
    const s = new Sim(undefined, 3), bot = new RunBot(s, diet, one, two), log: string[] = []; let deaths = 0
    for (let t = 0; t < 2400 && !s.progress.victory; t += STEP) {
      s.step(STEP, bot.input())
      for (const e of s.drain()) { if (e.type === 'death') deaths++; if (e.type === 'evolve') log.push(`${FORMS[e.form].name} ${(t / 60).toFixed(1)}m`) }
    }
    console.log(diet, log.join(', '), s.progress.victory ? `won ${(s.time / 60).toFixed(1)}m` : 'NO WIN', `deaths ${deaths}`, JSON.stringify(s.progress.diet), s.progress.form, s.progress.health.toFixed(0))
    expect(s.progress.purchased).toContain(two); expect(s.progress.victory).toBe(true)
  })
})
