import { describe, expect, it } from 'vitest'
import { ABILITIES, BALANCE as B } from '../../src/data/balance'
import { FORMS, FORM_IDS, HYBRIDS, type FormId } from '../../src/data/forms'
import { ELDERS, SPECIES, type SpeciesId } from '../../src/data/species'
import { MAP } from '../../src/data/world'
import { validate } from '../../src/save/save'
import { evolve, evolveBlock, learned, maxHealth, newProgress, refreshUnlocks, slots, toggleMutation } from '../../src/sim/progression'
import { NO_INPUT, Sim, type Input, type SimEvent } from '../../src/sim/sim'
import { STEP, boarBot, elderBot } from './bot'

const SAFE = { inHollow: true, alive: true, inCombat: false }
const lone = (form: FormId) => { const s = new Sim(); s.creatures = []; (s as any).respawns = []; s.progress.form = form; Object.assign(s.player, { x: 0, z: 3, facing: Math.PI }); return s }
const put = (s: Sim, sp: SpeciesId, x: number, z: number) => { const c = s.spawn(sp, 0); Object.assign(c, { x, z, t: 99, mood: 'recover', home: { x, z, r: 1 } }); return c }
const run = (s: Sim, sec: number, i: Partial<Input> = {}) => { const ev: SimEvent[] = []; for (let t = 0; t < sec; t += STEP) { s.step(STEP, { ...NO_INPUT, ...i }); ev.push(...s.drain()) } return ev }

describe('evolution tree', () => {
  it('apex forms need Stage II and their own elder', () => {
    const p = newProgress(); p.diet.frog = 25; p.biomass = 500; refreshUnlocks(p); expect(p.unlocked).not.toContain('amphibious3')
    p.elders = ['beetle']; expect(refreshUnlocks(p)).toEqual([]); p.elders.push('frog'); expect(refreshUnlocks(p)).toEqual(['amphibious3'])
    evolve(p, 'amphibious1', SAFE); expect(evolveBlock(p, 'amphibious3', SAFE)).toBe('needs-form')
    evolve(p, 'amphibious2', SAFE); expect(evolve(p, 'amphibious3', SAFE)).toBeNull(); expect(p.biomass).toBe(500 - 20 - 60 - 80)
  })
  it('hybrids need both diets and both Stage I forms bought', () => {
    const p = newProgress(); p.biomass = 200; p.diet.beetle = 12; p.diet.spider = 11; refreshUnlocks(p); expect(p.unlocked).not.toContain('thornshell')
    p.diet.spider = 12; expect(refreshUnlocks(p)).toEqual(['thornshell']); evolve(p, 'armored1', SAFE); expect(evolveBlock(p, 'thornshell', SAFE)).toBe('needs-form')
    evolve(p, 'venomous1', SAFE); expect(evolve(p, 'thornshell', SAFE)).toBeNull(); expect(slots(p)).toBe(2)
  })
  it('every form can be reached, and every hybrid has two different abilities', () => {
    const p = newProgress(); p.diet = { beetle: 25, frog: 25, spider: 25 }; p.elders = ['beetle', 'frog', 'spider']; refreshUnlocks(p); expect([...p.unlocked].sort()).toEqual([...FORM_IDS].sort())
    for (const h of HYBRIDS) { expect(FORMS[h].ability2).toBeTruthy(); expect(FORMS[h].ability2).not.toBe(FORMS[h].ability) }
  })
})

describe('new abilities', () => {
  it('hybrid abilities recharge separately', () => {
    const s = lone('thornshell'); run(s, 0.05, { ability: true }); expect(s.player.abilityCd).toBeGreaterThan(3); expect(s.player.ability2Cd).toBe(0)
    run(s, 0.5); run(s, 0.05, { ability2: true }); expect(s.player.ability2Cd).toBeGreaterThan(2)
    const t = lone('armored1'); expect(run(t, 0.2, { ability2: true }).some(e => e.type === 'ability')).toBe(false)
  })
  it('an infused charge poisons, a plain one does not', () => {
    const hit = (f: FormId) => { const s = lone(f), c = put(s, 'mantis', 0, 0); run(s, 0.4, { ability: true }); return c }
    expect(hit('thornshell').venom).not.toBeNull(); const c = hit('armored1'); expect(c.venom).toBeNull(); expect(c.health).toBeLessThan(SPECIES.mantis.health)
  })
  it('Widowmaker spits three, Leviathan leaps twice then waits, Juggernaut ends in a shockwave', () => {
    const w = lone('venomous3'); run(w, 0.03, { ability: true }); expect(w.projectiles).toHaveLength(3)
    const l = lone('amphibious3'); Object.assign(l.player, { x: 0, z: -4, facing: 0 }); const leaps = run(l, 2.2, { ability: true }).filter(e => e.type === 'ability').length; expect(leaps).toBe(2); expect(l.player.abilityCd).toBeGreaterThan(0.5)
    const j = lone('armored3'); j.player.z = 12; expect(run(j, 1, { ability: true }).filter(e => e.type === 'land')).toHaveLength(1)
  })
})

describe('mutations', () => {
  it('are learned by eating, limited by slots, free, only changed at safety, and never heal', () => {
    const p = newProgress(); p.diet = { beetle: 10, frog: 10, spider: 0 }; p.biomass = 50; expect(learned(p)).toEqual(['thick', 'spring']); expect(toggleMutation(p, 'thick', SAFE)).toBe('full')
    refreshUnlocks(p); evolve(p, 'armored1', SAFE); p.health = 50
    expect(toggleMutation(p, 'breath', SAFE)).toBe('locked'); expect(toggleMutation(p, 'thick', { ...SAFE, inHollow: false })).toBe('not-safe')
    expect(toggleMutation(p, 'thick', SAFE)).toBeNull(); expect(maxHealth(p)).toBe(125); expect(p.health / 125).toBe(0.5); expect(toggleMutation(p, 'spring', SAFE)).toBe('full')
    for (let i = 0; i < 6; i++) toggleMutation(p, 'thick', SAFE); expect(p.health / maxHealth(p)).toBeCloseTo(0.5); expect(p.biomass).toBe(30)
  })
  it('each one does what it says', () => {
    const far = (m: boolean) => { const s = lone('slime'); if (m) s.progress.mutations = ['spring']; run(s, 1, { z: -1 }); return 3 - s.player.z }; expect(far(true) / far(false)).toBeCloseTo(1.12, 1)
    const bite = (m: boolean) => { const s = lone('slime'), c = put(s, 'mantis', 0, 1.5); if (m) s.progress.mutations = ['razor']; run(s, 0.05, { attack: true }); run(s, 0.3); return SPECIES.mantis.health - c.health }; expect(bite(true)).toBeCloseTo(bite(false) * 1.4)
    const reach = (m: boolean) => { const s = lone('slime'), c = put(s, 'beetle', 0, -3.8); c.mood = 'idle'; if (m) s.progress.mutations = ['breath']; run(s, 0.5, { attack: true }); return c.pulledAt > 0 }; expect(reach(false)).toBe(false); expect(reach(true)).toBe(true)
    const g = lone('slime'), sp = put(g, 'spider', 0, 0); sp.health = SPECIES.spider.health * 0.65; expect(g.gulpable(sp)).toBe(false); g.progress.mutations = ['gullet']; expect(g.gulpable(sp)).toBe(true); expect(g.gulpable(put(g, 'boar', 5, 0))).toBe(false)
    const q = lone('armored1'); q.progress.mutations = ['quicken']; expect(q.cooldown(0)).toBe(ABILITIES.charge[0].cooldown * 0.75)
  })
  it('eating announces a newly learned mutation once', () => {
    const s = lone('slime'); s.progress.mantis = 1; s.damage(put(s, 'mantis', 0, 2), 999); expect(run(s, B.consume.time + 0.1).filter(e => e.type === 'learn')).toEqual([{ type: 'learn', id: 'razor' }])
  })
})

it('a version 3 save gains what it already earned, and unearned mutations are dropped', () => {
  const old = { ...newProgress(), form: 'armored2', unlocked: ['slime', 'armored1', 'armored2'], purchased: ['slime', 'armored1', 'armored2'], diet: { beetle: 30, frog: 0, spider: 0 }, elders: ['beetle'] } as any; delete old.mantis; delete old.mutations
  const r = validate({ version: 3, savedAt: 1, taught: [], settings: {}, progress: old }); expect(r.migrated).toBe(true); expect(r.data.progress.unlocked).toContain('armored3'); expect(r.data.progress).toMatchObject({ mantis: 0, mutations: [] })
  const v = validate({ version: 4, savedAt: 1, taught: [], settings: {}, progress: { ...r.data.progress, mutations: ['razor', 'thick', 'dragon'], health: 125 } }); expect(v.data.progress.mutations).toEqual(['thick']); expect(v.data.progress.health).toBe(125)
})

const NEW: FormId[] = ['armored3', 'amphibious3', 'venomous3', 'tideshell', 'mirefang', 'thornshell']
describe('new forms in fights', () => {
  it.each(NEW)('%s beats every elder and the boar', form => {
    const line: string[] = []
    for (const id of [...ELDERS, 'boar'] as SpeciesId[]) {
      const times: string[] = []; let wins = 0
      for (let seed = 1; seed <= 4; seed++) {
        const s = new Sim(undefined, seed), h = SPECIES[id].homes[0]; s.creatures = s.creatures.filter(c => c.species === id); (s as any).respawns = []; s.progress.form = form
        const boar = id === 'boar'; if (boar) s.progress.elders = ['beetle', 'frog', 'spider']
        Object.assign(s.player, boar ? { x: 0, z: MAP.arena.z + 9, facing: Math.PI } : { x: h.x, z: h.z - 5.5, facing: 0 })
        const e = s.creatures[0]; let t = 0
        for (; t < 720 && s.player.alive && e.life === 'alive'; t += STEP) s.step(STEP, boar ? boarBot(s, true) : elderBot(s, e, true))
        if (e.life !== 'alive') { wins++; times.push(t.toFixed(0)) } else times.push('LOSS')
      }
      line.push(`${id} ${times.join('/')}`); expect(wins, `${form} v ${id}`).toBeGreaterThanOrEqual(3)
    }
    console.log('NEW', form, line.join('  '))
  })
})
