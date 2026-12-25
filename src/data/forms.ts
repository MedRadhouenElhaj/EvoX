import type { AbilityId } from './balance'

export type Diet = 'beetle' | 'frog' | 'spider'
export type Branch = 'armored' | 'amphibious' | 'venomous'
export type FormId = 'slime' | 'armored1' | 'armored2' | 'amphibious1' | 'amphibious2' | 'venomous1' | 'venomous2'
  | 'armored3' | 'amphibious3' | 'venomous3' | 'tideshell' | 'mirefang' | 'thornshell'

export interface FormDef {
  id: FormId
  name: string
  branch: Branch | null
  stage: 0 | 1 | 2 | 3
  /** Pure branches climb one diet; hybrids fuse two and carry both abilities. */
  hybrid: [Branch, Branch] | null
  /** The main diet, and how much of it is needed. */
  diet: Diet | null
  threshold: number
  /** Everything that must have been eaten. */
  needs: Partial<Record<Diet, number>>
  /** The elder that must have been swallowed. */
  elder: Diet | null
  cost: number
  requires: FormId[]
  maxHealth: number
  damageTaken: number
  canSwim: boolean
  swimSpeed: number
  ability: AbilityId | null
  ability2: AbilityId | null
  /** Row of the ability tables. */
  tier: 0 | 1 | 2
  /** Charge and leap hits also poison. */
  infused: boolean
  scale: number
  blurb: string
}

const base = { maxHealth: 100, damageTaken: 1, canSwim: false, swimSpeed: 0, hybrid: null, needs: {}, elder: null, requires: [] as FormId[], ability2: null, tier: 0 as const, infused: false, scale: 1 }

export const FORMS: Record<FormId, FormDef> = {
  slime: { ...base, id: 'slime', name: 'Slime', branch: null, stage: 0, diet: null, threshold: 0, cost: 0, ability: null, blurb: 'Your starting shape. Free to return to.' },
  armored1: { ...base, id: 'armored1', name: 'Shellback', branch: 'armored', stage: 1, diet: 'beetle', threshold: 8, needs: { beetle: 8 }, cost: 20, damageTaken: 0.75, ability: 'charge', blurb: 'Takes 25% less damage. Charge forward and hit what you ram.' },
  armored2: { ...base, id: 'armored2', name: 'Ironshell', branch: 'armored', stage: 2, diet: 'beetle', threshold: 25, needs: { beetle: 25 }, cost: 60, requires: ['armored1'], tier: 1, damageTaken: 0.6, ability: 'charge', blurb: 'Takes 40% less damage. Longer, harder charge.' },
  amphibious1: { ...base, id: 'amphibious1', name: 'Finling', branch: 'amphibious', stage: 1, diet: 'frog', threshold: 8, needs: { frog: 8 }, cost: 20, canSwim: true, swimSpeed: 4.6, ability: 'leap', blurb: 'Swims in deep water. Leap to the marker.' },
  amphibious2: { ...base, id: 'amphibious2', name: 'Tidecrest', branch: 'amphibious', stage: 2, diet: 'frog', threshold: 25, needs: { frog: 25 }, cost: 60, requires: ['amphibious1'], tier: 1, canSwim: true, swimSpeed: 6.2, ability: 'leap', blurb: 'Swims faster. Longer leap with a heavier landing.' },
  venomous1: { ...base, id: 'venomous1', name: 'Fangling', branch: 'venomous', stage: 1, diet: 'spider', threshold: 8, needs: { spider: 8 }, cost: 20, ability: 'venom', blurb: 'Spits venom that wounds over time and slows.' },
  venomous2: { ...base, id: 'venomous2', name: 'Blightmaw', branch: 'venomous', stage: 2, diet: 'spider', threshold: 25, needs: { spider: 25 }, cost: 60, requires: ['venomous1'], tier: 1, ability: 'venom', blurb: 'Stronger venom with longer reach and slow.' },
  armored3: { ...base, id: 'armored3', name: 'Juggernaut', branch: 'armored', stage: 3, diet: 'beetle', threshold: 25, needs: { beetle: 25 }, elder: 'beetle', cost: 80, requires: ['armored2'], tier: 2, scale: 1.16, damageTaken: 0.5, ability: 'charge', blurb: 'Takes half damage. Charges end in a shockwave.' },
  amphibious3: { ...base, id: 'amphibious3', name: 'Leviathan', branch: 'amphibious', stage: 3, diet: 'frog', threshold: 25, needs: { frog: 25 }, elder: 'frog', cost: 80, requires: ['amphibious2'], tier: 2, scale: 1.16, canSwim: true, swimSpeed: 6.8, ability: 'leap', blurb: 'Leaps twice in a row with a crushing landing.' },
  venomous3: { ...base, id: 'venomous3', name: 'Widowmaker', branch: 'venomous', stage: 3, diet: 'spider', threshold: 25, needs: { spider: 25 }, elder: 'spider', cost: 80, requires: ['venomous2'], tier: 2, scale: 1.16, ability: 'venom', blurb: 'Spits a fan of three venom globs.' },
  tideshell: { ...base, id: 'tideshell', name: 'Tideshell', branch: 'amphibious', hybrid: ['armored', 'amphibious'], stage: 2, diet: null, threshold: 0, needs: { beetle: 12, frog: 12 }, cost: 50, requires: ['armored1', 'amphibious1'], damageTaken: 0.75, canSwim: true, swimSpeed: 5, ability: 'charge', ability2: 'leap', blurb: 'Charge and leap. Armored, swims, and lands with a wide quake.' },
  mirefang: { ...base, id: 'mirefang', name: 'Mirefang', branch: 'venomous', hybrid: ['amphibious', 'venomous'], stage: 2, diet: null, threshold: 0, needs: { frog: 12, spider: 12 }, cost: 50, requires: ['amphibious1', 'venomous1'], canSwim: true, swimSpeed: 5.4, ability: 'leap', ability2: 'venom', infused: true, blurb: 'Leap and venom. Swims, and its landings poison.' },
  thornshell: { ...base, id: 'thornshell', name: 'Thornshell', branch: 'armored', hybrid: ['armored', 'venomous'], stage: 2, diet: null, threshold: 0, needs: { beetle: 12, spider: 12 }, cost: 50, requires: ['armored1', 'venomous1'], damageTaken: 0.7, ability: 'charge', ability2: 'venom', infused: true, blurb: 'Charge and venom. Armored, and its charge poisons.' },
}
export const FORM_IDS = Object.keys(FORMS) as FormId[]
export const DIETS: Diet[] = ['beetle', 'frog', 'spider']
export const HYBRIDS = FORM_IDS.filter(id => FORMS[id].hybrid)
