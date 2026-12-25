import { BALANCE } from '../data/balance'
import { DIETS, FORMS, FORM_IDS, type Diet, type FormId } from '../data/forms'
import { MUTATION, MUTATIONS, MUTATION_IDS, type MutationId } from '../data/mutations'

export interface Progress {
  form: FormId
  /** Diet requirement met. Permanent. */
  unlocked: FormId[]
  /** Paid for at least once. Permanent. */
  purchased: FormId[]
  diet: Record<Diet, number>
  biomass: number
  health: number
  victory: boolean
  /** Elders swallowed, by the diet they rule. Each one strips a layer of the boar's brambles. */
  elders: Diet[]
  /** Hunters eaten: mantises, scorpions and hornets. */
  mantis: number
  /** Mutations being worn. What has been learned follows from what was eaten. */
  mutations: MutationId[]
}

export const newProgress = (): Progress => ({
  form: 'slime', unlocked: ['slime'], purchased: ['slime'], diet: Object.fromEntries(DIETS.map(d => [d, 0])) as Record<Diet, number>, biomass: 0, health: BALANCE.player.maxHealth, victory: false, elders: [], mantis: 0, mutations: [],
})

export const wears = (p: Progress, m: MutationId) => p.mutations.includes(m)
export const maxHealth = (p: Progress) => FORMS[p.form].maxHealth + (wears(p, 'thick') ? MUTATION.thickHealth : 0)
/** One slot from the first evolution, two from Stage II or a hybrid, three from an apex form. */
export const slots = (p: Progress) => Math.max(...p.purchased.map(id => FORMS[id].stage))
export function mutationCount(p: Progress, id: MutationId) { const l = MUTATIONS[id].learn; return l.diet ? p.diet[l.diet] : l.hunters ? p.mantis : p.elders.length }
export const learned = (p: Progress) => MUTATION_IDS.filter(id => mutationCount(p, id) >= MUTATIONS[id].learn.n)

/** What a form still asks for before it unlocks. */
export function missing(p: Progress, id: FormId) {
  const f = FORMS[id]
  return { diet: DIETS.flatMap(d => { const n = (f.needs[d] ?? 0) - p.diet[d]; return n > 0 ? [[d, n] as [Diet, number]] : [] }), elders: f.elders.filter(e => !p.elders.includes(e)), forms: f.requires.filter(q => !p.unlocked.includes(q)) }
}

/** Adds every form whose requirements are now met and returns the new ones. */
export function refreshUnlocks(p: Progress): FormId[] {
  const added: FormId[] = []
  for (const id of FORM_IDS) {
    if (p.unlocked.includes(id)) continue
    const m = missing(p, id)
    if (m.diet.length || m.elders.length || m.forms.length) continue
    p.unlocked.push(id)
    added.push(id)
  }
  return added
}

export function price(p: Progress, id: FormId) {
  if (id === 'slime') return 0
  return p.purchased.includes(id) ? BALANCE.switchCost : FORMS[id].cost
}

export type EvolveBlock = 'current' | 'locked' | 'needs-form' | 'biomass' | 'not-safe' | 'dead' | 'combat'
export interface EvolveContext { inHollow: boolean; alive: boolean; inCombat: boolean }

export function evolveBlock(p: Progress, id: FormId, ctx: EvolveContext): EvolveBlock | null {
  if (!ctx.alive) return 'dead'
  if (!ctx.inHollow) return 'not-safe'
  if (ctx.inCombat) return 'combat'
  if (p.form === id) return 'current'
  if (!p.unlocked.includes(id)) return 'locked'
  if (FORMS[id].requires.some(q => !p.purchased.includes(q))) return 'needs-form'
  if (p.biomass < price(p, id)) return 'biomass'
  return null
}

/** Validate, charge once, switch form, keep the health percentage. Leaves state untouched when blocked. */
export function evolve(p: Progress, id: FormId, ctx: EvolveContext): EvolveBlock | null {
  const block = evolveBlock(p, id, ctx)
  if (block) return block
  const share = p.health / maxHealth(p)
  p.biomass -= price(p, id)
  if (!p.purchased.includes(id)) p.purchased.push(id)
  p.form = id
  p.health = share * maxHealth(p)
  return null
}

/** Put on or take off a learned mutation. Free, but only at safety, and never a way to heal. */
export function toggleMutation(p: Progress, id: MutationId, ctx: EvolveContext): 'not-safe' | 'locked' | 'full' | null {
  if (!ctx.alive || !ctx.inHollow || ctx.inCombat) return 'not-safe'
  if (!learned(p).includes(id)) return 'locked'
  const share = p.health / maxHealth(p)
  if (wears(p, id)) p.mutations = p.mutations.filter(m => m !== id)
  else if (p.mutations.length >= slots(p)) return 'full'
  else p.mutations.push(id)
  p.health = share * maxHealth(p)
  return null
}

export function applyDeath(p: Progress) {
  const lost = Math.floor(p.biomass * BALANCE.death.biomassLoss)
  p.biomass -= lost
  p.health = maxHealth(p)
  return lost
}
