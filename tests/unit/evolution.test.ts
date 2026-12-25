import { describe, expect, it } from 'vitest'
import { ABILITIES, BALANCE as B } from '../../src/data/balance'
import { BRANCHES, DIETS, FORMS, FORM_IDS, HYBRIDS, type FormId } from '../../src/data/forms'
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
    const p = newProgress(); for (const d of DIETS) p.diet[d] = 25; p.elders = [...DIETS]; refreshUnlocks(p); expect([...p.unlocked].sort()).toEqual([...FORM_IDS].sort())
    for (const h of HYBRIDS) { expect(FORMS[h].ability2).toBeTruthy(); expect(FORMS[h].ability2).not.toBe(FORMS[h].ability) }
  })
})

describe('the tree', () => {
  it('has 36 forms, a hybrid for every pair of branches, and an apex for every line', () => {
    expect(FORM_IDS).toHaveLength(36); expect(new Set(HYBRIDS.map(h => [...FORMS[h].hybrid!].sort().join())).size).toBe((BRANCHES.length * (BRANCHES.length - 1)) / 2)
    for (const h of HYBRIDS) expect(FORMS[`${h}3`]).toMatchObject({ stage: 3, tier: 2, requires: [h], hybrid: FORMS[h].hybrid })
    expect(new Set(FORM_IDS.map(f => FORMS[f].name)).size).toBe(36)
  })
  it('a hybrid apex needs the hybrid, both elders and 20 of each prey', () => {
    const p = newProgress(); p.biomass = 500; p.diet.salamander = p.diet.moth = 20; p.elders = ['moth']; refreshUnlocks(p); expect(p.unlocked).toContain('cinderwing'); expect(p.unlocked).not.toContain('cinderwing3')
    p.elders.push('salamander'); expect(refreshUnlocks(p)).toEqual(['cinderwing3']); expect(evolveBlock(p, 'cinderwing3', SAFE)).toBe('needs-form')
    for (const f of ['ember1', 'winged1', 'cinderwing', 'cinderwing3'] as FormId[]) expect(evolve(p, f, SAFE)).toBeNull()
    expect(slots(p)).toBe(3)
  })
})

describe('new abilities', () => {
  it('fire hits what is ahead once and keeps burning; the apex breathes all round', () => {
    const e = lone('ember1'), a = put(e, 'mantis', 0, 0.5), back = put(e, 'mantis', 0, 6); run(e, 0.5, { ability: true }); expect(SPECIES.mantis.health - a.health).toBeLessThan(ABILITIES.flame[0].damage + 4); expect(a.venom).toMatchObject({ burn: true, slow: 0 }); expect(back.health).toBe(SPECIES.mantis.health)
    const x = lone('ember3'), f = put(x, 'mantis', 0, 0.5), b = put(x, 'mantis', 0, 6); run(x, 0.6, { ability: true }); expect(f.health).toBeLessThan(SPECIES.mantis.health); expect(b.health).toBeLessThan(SPECIES.mantis.health)
  })
  it('a tornado travels and ticks; the apex pair orbits, then fades', () => {
    const w = lone('winged1'), c = put(w, 'scorpion', 0, -1); const hits = run(w, 2, { ability: true }).filter(e => e.type === 'hit').length; expect(hits).toBeGreaterThanOrEqual(2); expect(c.health).toBeLessThan(SPECIES.scorpion.health); expect(w.tornados).toHaveLength(0)
    const a = lone('winged3'); a.player.z = 12; run(a, 1, { ability: true }); expect(a.tornados).toHaveLength(2); for (const t of a.tornados) expect(Math.hypot(t.x - a.player.x, t.z - a.player.z)).toBeCloseTo(1.9, 1); run(a, 3); expect(a.tornados).toHaveLength(0)
  })
  it('winged forms cross deep water at full speed', () => {
    const go = (f: FormId) => { const s = lone(f); Object.assign(s.player, { x: MAP.pond.x - 9, z: MAP.pond.z }); run(s, 1, { x: 1 }); return s.player.x - (MAP.pond.x - 9) }; expect(go('winged1')).toBeGreaterThan(4); expect(go('amphibious1')).toBeGreaterThan(4)
  })
  it('hybrid tornadoes and fire carry the other parent', () => {
    const hit = (f: FormId, key: 'ability' | 'ability2') => { const s = lone(f), c = put(s, 'scorpion', 0, 0.8); run(s, 0.4, { [key]: true }); return c.venom }
    expect(hit('duskwing', 'ability2')).toMatchObject({ slow: ABILITIES.venom[0].slow }); expect(hit('cinderwing', 'ability2')).toMatchObject({ burn: true }); expect(hit('hexflame', 'ability2')!.slow).toBeGreaterThan(0)
  })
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
    const p = newProgress(); Object.assign(p.diet, { beetle: 10, frog: 10 }); p.biomass = 50; expect(learned(p)).toEqual(['thick', 'spring']); expect(toggleMutation(p, 'thick', SAFE)).toBe('full')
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
    const s = lone('slime'); s.progress.mantis = 2; s.damage(put(s, 'scorpion', 0, 2), 999); expect(run(s, B.consume.time + 0.1).filter(e => e.type === 'learn')).toEqual([{ type: 'learn', id: 'razor' }])
  })
})

it('a version 3 save gains what it already earned, and unearned mutations are dropped', () => {
  const old = { ...newProgress(), form: 'armored2', unlocked: ['slime', 'armored1', 'armored2'], purchased: ['slime', 'armored1', 'armored2'], diet: { beetle: 30, frog: 0, spider: 0 }, elders: ['beetle'] } as any; delete old.mantis; delete old.mutations
  const r = validate({ version: 3, savedAt: 1, taught: [], settings: {}, progress: old }); expect(r.migrated).toBe(true); expect(r.data.progress.unlocked).toContain('armored3'); expect(r.data.progress).toMatchObject({ mantis: 0, mutations: [] })
  const v = validate({ version: 5, savedAt: 1, taught: [], settings: {}, progress: { ...r.data.progress, mutations: ['razor', 'thick', 'dragon'], health: 125 } }); expect(v.data.progress.mutations).toEqual(['thick']); expect(v.data.progress.health).toBe(125)
})

const NEW: FormId[] = [...BRANCHES.map(b => `${b}3` as FormId), ...HYBRIDS, ...HYBRIDS.map(h => `${h}3` as FormId)]
describe('new forms in fights', () => {
  it.each(NEW)('%s beats every elder and the boar', form => {
    const line: string[] = []
    for (const id of [...ELDERS, 'boar'] as SpeciesId[]) {
      const times: string[] = []; let wins = 0
      for (let seed = 1; seed <= 4; seed++) {
        const s = new Sim(undefined, seed), h = SPECIES[id].homes[0]; s.creatures = s.creatures.filter(c => c.species === id); (s as any).respawns = []; s.progress.form = form
        const boar = id === 'boar'; if (boar) s.progress.elders = [...DIETS]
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
