import type { AbilityId } from './balance'

export type Diet = 'beetle' | 'frog' | 'spider'
export type Branch = 'armored' | 'amphibious' | 'venomous'
export type FormId = 'slime' | 'armored1' | 'armored2' | 'amphibious1' | 'amphibious2' | 'venomous1' | 'venomous2'

export interface FormDef {
  id: FormId
  name: string
  branch: Branch | null
  stage: 0 | 1 | 2
  diet: Diet | null
  threshold: number
  cost: number
  requires: FormId | null
  maxHealth: number
  damageTaken: number
  canSwim: boolean
  swimSpeed: number
  ability: AbilityId | null
  blurb: string
}

const base = { maxHealth: 100, damageTaken: 1, canSwim: false, swimSpeed: 0 }

export const FORMS: Record<FormId, FormDef> = {
  slime: { ...base, id: 'slime', name: 'Slime', branch: null, stage: 0, diet: null, threshold: 0, cost: 0, requires: null, ability: null, blurb: 'Your starting shape. Free to return to.' },
  armored1: { ...base, id: 'armored1', name: 'Shellback', branch: 'armored', stage: 1, diet: 'beetle', threshold: 5, cost: 15, requires: null, damageTaken: 0.75, ability: 'charge', blurb: 'Takes 25% less damage. Charge forward and hit what you ram.' },
  armored2: { ...base, id: 'armored2', name: 'Ironshell', branch: 'armored', stage: 2, diet: 'beetle', threshold: 15, cost: 40, requires: 'armored1', damageTaken: 0.6, ability: 'charge', blurb: 'Takes 40% less damage. Longer, harder charge.' },
  amphibious1: { ...base, id: 'amphibious1', name: 'Finling', branch: 'amphibious', stage: 1, diet: 'frog', threshold: 5, cost: 15, requires: null, canSwim: true, swimSpeed: 4.6, ability: 'leap', blurb: 'Swims in deep water. Leap to the marker.' },
  amphibious2: { ...base, id: 'amphibious2', name: 'Tidecrest', branch: 'amphibious', stage: 2, diet: 'frog', threshold: 15, cost: 40, requires: 'amphibious1', canSwim: true, swimSpeed: 6.2, ability: 'leap', blurb: 'Swims faster. Longer leap with a heavier landing.' },
  venomous1: { ...base, id: 'venomous1', name: 'Fangling', branch: 'venomous', stage: 1, diet: 'spider', threshold: 5, cost: 15, requires: null, ability: 'venom', blurb: 'Spits venom that wounds over time and slows.' },
  venomous2: { ...base, id: 'venomous2', name: 'Blightmaw', branch: 'venomous', stage: 2, diet: 'spider', threshold: 15, cost: 40, requires: 'venomous1', ability: 'venom', blurb: 'Stronger venom with longer reach and slow.' },
}
export const FORM_IDS = Object.keys(FORMS) as FormId[]
export const DIETS: Diet[] = ['beetle', 'frog', 'spider']
