import { describe, expect, it } from 'vitest'
import { newProgress } from '../../src/sim/progression'
import { BACKUP_KEY, SAVE_KEY, SaveStore, defaultSettings, validate, type Store } from '../../src/save/save'

const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { m, s: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as Store } }
const good = () => ({ version: 5, savedAt: 1, resume: 'hollow', taught: ['move'], settings: defaultSettings(), progress: { ...newProgress(), form: 'armored1', unlocked: ['slime', 'armored1'], purchased: ['slime', 'armored1'], biomass: 7, health: 55, diet: { beetle: 6, frog: 1, spider: 0, salamander: 0, moth: 0 } } })

describe('save', () => {
  it('round-trips', () => {
    const { s } = mem(), st = new SaveStore(() => s), g = good()
    st.save(g.progress as any, g.settings, ['move'])
    const r = st.load(); expect(r.kind).toBe('ok')
    if (r.kind === 'ok') { expect(r.data.progress).toEqual(g.progress); expect(r.data.taught).toEqual(['move']); expect(r.migrated).toBe(false) }
  })
  it('migrates version 1', () => {
    const r = validate({ version: 1, form: 'armored1', forms: ['slime', 'armored1'], diet: { beetle: 5, frog: 0, spider: 0 }, biomass: 2, health: 80 })
    expect(r.migrated).toBe(true); expect(r.data.progress).toMatchObject({ form: 'armored1', purchased: ['slime', 'armored1'], victory: false }); expect(r.data.settings).toEqual(defaultSettings())
  })
  it.each([
    ['unknown form', (d: any) => (d.progress.form = 'dragon')], ['negative biomass', (d: any) => (d.progress.biomass = -1)], ['NaN health', (d: any) => (d.progress.health = null)],
    ['too much health', (d: any) => (d.progress.health = 900)], ['zero health', (d: any) => (d.progress.health = 0)], ['text diet', (d: any) => (d.progress.diet.frog = '3')], ['fractional diet', (d: any) => (d.progress.diet.frog = 1.5)],
    ['unowned form', (d: any) => (d.progress.purchased = ['slime'])], ['purchased but locked', (d: any) => (d.progress.unlocked = ['slime'])], ['newer version', (d: any) => (d.version = 99)], ['no progress', (d: any) => delete d.progress],
  ])('rejects %s, keeps the original, and refuses to overwrite it', (_n, breakIt) => {
    const d = good(); breakIt(d)
    const raw = JSON.stringify(d), { m, s } = mem({ [SAVE_KEY]: raw }), st = new SaveStore(() => s)
    expect(st.load().kind).toBe('unreadable'); expect(st.save(newProgress(), defaultSettings(), [])).toBe(false); expect(m.get(SAVE_KEY)).toBe(raw)
    st.setAside(raw); expect(m.get(BACKUP_KEY)).toBe(raw); expect(st.save(newProgress(), defaultSettings(), [])).toBe(true)
  })
  it('treats broken JSON as unreadable and bad settings as defaults', () => {
    expect(new SaveStore(() => mem({ [SAVE_KEY]: '{oops' }).s).load().kind).toBe('unreadable')
    expect(validate({ ...good(), settings: { quality: 'ultra' } }).data.settings).toEqual(defaultSettings())
  })
  it('reports blocked storage and full storage', () => {
    const st = new SaveStore(() => { throw new Error('SecurityError') }); expect(st.load().kind).toBe('blocked'); expect(st.ok).toBe(false)
    const full = new SaveStore(() => ({ ...mem().s, setItem: () => { throw new Error('QuotaExceededError') } })); expect(full.save(newProgress(), defaultSettings(), [])).toBe(false); expect(full.ok).toBe(false)
  })
})
