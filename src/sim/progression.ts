import { BALANCE } from '../data/balance'
import { FORMS, FORM_IDS, type Diet, type FormId } from '../data/forms'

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
}

export const newProgress = (): Progress => ({
  form: 'slime', unlocked: ['slime'], purchased: ['slime'], diet: { beetle: 0, frog: 0, spider: 0 }, biomass: 0, health: BALANCE.player.maxHealth, victory: false, elders: [],
})

/** Adds every form whose requirements are now met and returns the new ones. */
export function refreshUnlocks(p: Progress): FormId[] {
  const added: FormId[] = []
  for (const id of FORM_IDS) {
    const f = FORMS[id]
    if (p.unlocked.includes(id) || !f.diet || p.diet[f.diet] < f.threshold || (f.requires && !p.unlocked.includes(f.requires))) continue
    p.unlocked.push(id)
    added.push(id)
  }
  return added
}

export function price(p: Progress, id: FormId) {
  if (id === 'slime') return 0
  return p.purchased.includes(id) ? BALANCE.switchCost : FORMS[id].cost
}

export type EvolveBlock = 'current' | 'locked' | 'needs-stage-1' | 'biomass' | 'not-safe' | 'dead' | 'combat'
export interface EvolveContext { inHollow: boolean; alive: boolean; inCombat: boolean }

export function evolveBlock(p: Progress, id: FormId, ctx: EvolveContext): EvolveBlock | null {
  if (!ctx.alive) return 'dead'
  if (!ctx.inHollow) return 'not-safe'
  if (ctx.inCombat) return 'combat'
  if (p.form === id) return 'current'
  if (!p.unlocked.includes(id)) return 'locked'
  const req = FORMS[id].requires
  if (req && !p.purchased.includes(req)) return 'needs-stage-1'
  if (p.biomass < price(p, id)) return 'biomass'
  return null
}

/** Validate, charge once, switch form, keep the health percentage. Leaves state untouched when blocked. */
export function evolve(p: Progress, id: FormId, ctx: EvolveContext): EvolveBlock | null {
  const block = evolveBlock(p, id, ctx)
  if (block) return block
  const share = p.health / FORMS[p.form].maxHealth
  p.biomass -= price(p, id)
  if (!p.purchased.includes(id)) p.purchased.push(id)
  p.form = id
  p.health = share * FORMS[id].maxHealth
  return null
}

export function applyDeath(p: Progress) {
  const lost = Math.floor(p.biomass * BALANCE.death.biomassLoss)
  p.biomass -= lost
  p.health = FORMS[p.form].maxHealth
  return lost
}
