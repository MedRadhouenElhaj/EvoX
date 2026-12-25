import { DIETS, FORMS, FORM_IDS, type FormId } from '../data/forms'
import { MUTATION_IDS } from '../data/mutations'
import { learned, maxHealth, newProgress, refreshUnlocks, slots, type Progress } from '../sim/progression'

export const SAVE_VERSION = 5
export const SAVE_KEY = 'evox.save'
export const BACKUP_KEY = 'evox.save.unreadable'

export interface Settings { quality: 'auto' | 'high' | 'medium' | 'low'; shake: boolean; touch: 'auto' | 'on' | 'off' }
export const defaultSettings = (): Settings => ({ quality: 'auto', shake: true, touch: 'auto' })

export interface SaveData { version: number; savedAt: number; progress: Progress; settings: Settings; /** Tutorial steps finished. */ taught: string[]; /** Always the safe hollow. */ resume: 'hollow' }
export interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export type LoadResult =
  | { kind: 'none' } | { kind: 'ok'; data: SaveData; migrated: boolean } | { kind: 'unreadable'; raw: string; reason: string } | { kind: 'blocked' }

type Raw = Record<string, unknown>
/**
 * Version 1 was the milestone 2 layout: progress at the top level, one `forms` list that did not
 * separate unlocked from purchased, and no settings.
 */
const MIGRATIONS: Record<number, (d: Raw) => Raw> = {
  1: d => ({
    version: 2, savedAt: d.savedAt ?? 0, resume: 'hollow', settings: defaultSettings(), taught: [],
    progress: { form: d.form, unlocked: d.forms, purchased: d.forms, diet: d.diet, biomass: d.biomass, health: d.health, victory: d.victory ?? false },
  }),
  // Version 2 predates the elders.
  2: d => ({ ...d, version: 3, progress: { ...(d.progress as Raw), elders: [] } }),
  // Version 3 predates mutations, hybrids and apex forms.
  3: d => ({ ...d, version: 4, progress: { ...(d.progress as Raw), mantis: 0, mutations: [] } }),
  // Version 4 predates Ember Flats and Gale Heights.
  4: d => ({ ...d, version: 5, progress: { ...(d.progress as Raw), diet: { ...((d.progress as Raw).diet as Raw), salamander: 0, moth: 0 } } }),
}

const obj = (v: unknown, what: string): Raw => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${what} is missing`)
  return v as Raw
}
const num = (v: unknown, lo: number, hi: number, what: string) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new Error(`${what} is out of range`)
  return v
}
const int = (v: unknown, hi: number, what: string) => {
  const n = num(v, 0, hi, what)
  if (!Number.isInteger(n)) throw new Error(`${what} is not a whole number`)
  return n
}
const forms = (v: unknown, what: string) => {
  if (!Array.isArray(v) || v.some(f => !FORM_IDS.includes(f as FormId))) throw new Error(`${what} has an unknown form`)
  return [...new Set(['slime', ...v] as FormId[])]
}

export function validate(input: unknown): { data: SaveData; migrated: boolean } {
  let d = obj(input, 'save')
  const first = int(d.version, 1e6, 'version')
  if (first > SAVE_VERSION) throw new Error('save comes from a newer version of the game')
  for (let v = first; v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v]
    if (!m) throw new Error(`no migration from version ${v}`)
    d = m(d)
  }
  const p = obj(d.progress, 'progress'), diet = obj(p.diet, 'diet')
  if (!FORM_IDS.includes(p.form as FormId)) throw new Error('current form is unknown')
  const form = p.form as FormId, purchased = forms(p.purchased, 'purchased forms'), unlocked = forms(p.unlocked, 'unlocked forms')
  if (!purchased.includes(form)) throw new Error('current form was never purchased')
  if (purchased.some(f => !unlocked.includes(f))) throw new Error('a purchased form was never unlocked')
  if (typeof p.victory !== 'boolean') throw new Error('victory flag is invalid')
  if (!Array.isArray(p.elders) || p.elders.some(e => !DIETS.includes(e))) throw new Error('elders list is invalid')
  const progress: Progress = {
    ...newProgress(), form, purchased, unlocked, victory: p.victory, elders: [...new Set(p.elders as Progress['elders'])],
    biomass: int(p.biomass, 1e6, 'biomass'), health: 1, mantis: int(p.mantis, 1e6, 'mantis count'),
    diet: Object.fromEntries(DIETS.map(k => [k, int(diet[k], 1e6, `${k} count`)])) as Progress['diet'],
  }
  // Worn mutations are free to change, so quietly drop any that no longer fit.
  if (!Array.isArray(p.mutations)) throw new Error('mutations list is invalid')
  const known = learned(progress), worn = p.mutations as unknown[]
  progress.mutations = MUTATION_IDS.filter(m => worn.includes(m) && known.includes(m)).slice(0, slots(progress))
  progress.health = Math.min(maxHealth(progress), num(p.health, 0.001, FORMS[form].maxHealth + 25, 'health'))
  // Forms added since this save was written may already be earned.
  refreshUnlocks(progress)
  // Settings are not worth losing a save over: fall back field by field.
  const s = (typeof d.settings === 'object' && d.settings ? d.settings : {}) as Raw, def = defaultSettings()
  const pick = <T,>(v: unknown, ok: T[], fallback: T) => (ok.includes(v as T) ? (v as T) : fallback)
  const settings: Settings = { quality: pick(s.quality, ['auto', 'high', 'medium', 'low'], def.quality), shake: pick(s.shake, [true, false], def.shake), touch: pick(s.touch, ['auto', 'on', 'off'], def.touch) }
  const taught = Array.isArray(d.taught) ? d.taught.filter((t): t is string => typeof t === 'string') : []
  return { data: { version: SAVE_VERSION, savedAt: typeof d.savedAt === 'number' ? d.savedAt : 0, progress, settings, taught, resume: 'hollow' }, migrated: first !== SAVE_VERSION }
}

export class SaveStore {
  /** False after a failed write, until one succeeds. */
  ok = true
  /** Set while an unreadable save awaits the player's choice, so autosave cannot overwrite it. */
  locked = false
  constructor(private store: () => Store) {}

  load(): LoadResult {
    let raw: string | null
    try { raw = this.store().getItem(SAVE_KEY) } catch { this.ok = false; return { kind: 'blocked' } }
    if (raw === null) return { kind: 'none' }
    try { return { kind: 'ok', ...validate(JSON.parse(raw)) } } catch (e) {
      this.locked = true
      return { kind: 'unreadable', raw, reason: e instanceof SyntaxError ? 'the save data is damaged' : (e as Error).message }
    }
  }

  save(progress: Progress, settings: Settings, taught: string[]) {
    if (this.locked) return false
    const data: SaveData = { version: SAVE_VERSION, savedAt: Date.now(), progress, settings, taught, resume: 'hollow' }
    try { this.store().setItem(SAVE_KEY, JSON.stringify(data)); this.ok = true } catch { this.ok = false }
    return this.ok
  }

  /** Move an unreadable save aside, then allow new saves. The copy is kept. */
  setAside(raw: string) {
    try { this.store().setItem(BACKUP_KEY, raw) } catch { this.ok = false; return false }
    this.locked = false
    return true
  }

  clear() { try { this.store().removeItem(SAVE_KEY) } catch { this.ok = false } }
}
