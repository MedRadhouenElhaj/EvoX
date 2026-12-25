import type { AbilityId } from './balance'

export type Diet = 'beetle' | 'frog' | 'spider' | 'salamander' | 'moth'
export type Branch = 'armored' | 'amphibious' | 'venomous' | 'ember' | 'winged'
export type HybridId = 'tideshell' | 'mirefang' | 'thornshell' | 'magmashell' | 'galehorn' | 'steamfin' | 'skyfin' | 'hexflame' | 'duskwing' | 'cinderwing'
export type FormId = 'slime' | `${Branch}${1 | 2 | 3}` | HybridId | `${HybridId}3`

export interface FormDef {
  id: FormId
  name: string
  branch: Branch | null
  /** 1, 2, then 3 for an apex form. Hybrids start at 2 and also reach 3. */
  stage: 0 | 1 | 2 | 3
  /** Pure branches climb one diet; hybrids fuse two and carry both abilities. */
  hybrid: [Branch, Branch] | null
  /** The main diet of a pure branch, and how much of it is needed. */
  diet: Diet | null
  threshold: number
  /** Everything that must have been eaten. */
  needs: Partial<Record<Diet, number>>
  /** Elders that must have been swallowed. */
  elders: Diet[]
  cost: number
  requires: FormId[]
  maxHealth: number
  damageTaken: number
  canSwim: boolean
  swimSpeed: number
  /** Glides over water at full speed. */
  flies: boolean
  /** Land speed multiplier. */
  pace: number
  ability: AbilityId | null
  ability2: AbilityId | null
  /** Row of the ability tables. */
  tier: 0 | 1 | 2
  /** What this form's charge, leap, flame and tornado hits leave behind. */
  infuse: 'venom' | 'burn' | null
  scale: number
  /** Ability damage multiplier. Two apex abilities at full strength would end every fight at once. */
  power: number
  blurb: string
}

export const BRANCH_DIET: Record<Branch, Diet> = { armored: 'beetle', amphibious: 'frog', venomous: 'spider', ember: 'salamander', winged: 'moth' }
export const BRANCH_ABILITY: Record<Branch, AbilityId> = { armored: 'charge', amphibious: 'leap', venomous: 'venom', ember: 'flame', winged: 'gust' }
export const BRANCHES = Object.keys(BRANCH_DIET) as Branch[]
export const DIETS = Object.values(BRANCH_DIET)

const base = { maxHealth: 100, damageTaken: 1, canSwim: false, swimSpeed: 0, flies: false, pace: 1, hybrid: null, needs: {}, elders: [] as Diet[], requires: [] as FormId[], ability2: null, tier: 0 as 0 | 1 | 2, infuse: null, scale: 1, power: 1 }

/** Body traits by branch, at stages I, II and apex. */
const TRAITS: Record<Branch, Partial<FormDef>[]> = {
  armored: [{ damageTaken: 0.75 }, { damageTaken: 0.6 }, { damageTaken: 0.5 }],
  amphibious: [{ canSwim: true, swimSpeed: 4.6 }, { canSwim: true, swimSpeed: 6.2 }, { canSwim: true, swimSpeed: 6.8 }],
  venomous: [{}, {}, {}],
  ember: [{}, {}, {}],
  winged: [{ canSwim: true, flies: true, pace: 1.06 }, { canSwim: true, flies: true, pace: 1.12 }, { canSwim: true, flies: true, pace: 1.2 }],
}
const COST = [20, 60, 80], NEED = [8, 25, 25]
const PURE: Record<Branch, [string, string][]> = {
  armored: [['Shellback', 'Takes 25% less damage. Charge forward and hit what you ram.'], ['Ironshell', 'Takes 40% less damage. Longer, harder charge.'], ['Juggernaut', 'Takes half damage. Charges end in a shockwave.']],
  amphibious: [['Finling', 'Swims in deep water. Leap to the marker.'], ['Tidecrest', 'Swims faster. Longer leap with a heavier landing.'], ['Leviathan', 'Leaps twice in a row with a crushing landing.']],
  venomous: [['Fangling', 'Spits venom that wounds over time and slows.'], ['Blightmaw', 'Stronger venom with longer reach and slow.'], ['Widowmaker', 'Spits a fan of three venom globs.']],
  ember: [['Cinderling', 'Breathes a cone of fire that keeps burning.'], ['Blazehorn', 'Longer, hotter breath.'], ['Infernal', 'Breath becomes a firestorm on every side.']],
  winged: [['Flitwing', 'Glides over water. Sends out a tornado.'], ['Galewing', 'Faster, with a wider tornado that drags prey along.'], ['Tempest', 'Two cyclones circle you and shred what comes near.']],
}
/** Every pair of branches fuses. First stage, then apex. */
const FUSE: Record<HybridId, { of: [Branch, Branch]; names: [string, string]; blurb: string; apex: string; more?: Partial<FormDef> }> = {
  tideshell: { of: ['armored', 'amphibious'], names: ['Tideshell', 'Abyssal Bulwark'], blurb: 'Armored swimmer. Lands with a wide quake.', apex: 'A fortress from the deep: shockwave charges and twin quakes.' },
  mirefang: { of: ['amphibious', 'venomous'], names: ['Mirefang', 'Plague Hydra'], blurb: 'Swims, and its landings poison.', apex: 'Twin poison landings, then three globs of venom.' },
  thornshell: { of: ['armored', 'venomous'], names: ['Thornshell', 'Dread Carapace'], blurb: 'Armored, and its charge poisons.', apex: 'Spiked, legged and toxic. Every ram leaves venom.' },
  magmashell: { of: ['armored', 'ember'], names: ['Magmashell', 'Volcanox'], blurb: 'Armored, and its charge sets prey alight.', apex: 'A walking volcano: burning rams and a firestorm.' },
  galehorn: { of: ['armored', 'winged'], names: ['Galehorn', 'Thunderhorn'], blurb: 'Armored and airborne. Rams over water too.', apex: 'Charges across the sky with cyclones in tow.' },
  steamfin: { of: ['amphibious', 'ember'], names: ['Steamfin', 'Boilwyrm'], blurb: 'Swims, and its landings scald.', apex: 'Twin scalding leaps into a ring of fire.' },
  skyfin: { of: ['amphibious', 'winged'], names: ['Skyfin', 'Stormray'], blurb: 'Glides anywhere. Leaps and tornadoes.', apex: 'Owns sea and sky: twin leaps inside a cyclone.' },
  hexflame: { of: ['venomous', 'ember'], names: ['Hexflame', 'Hellwidow'], blurb: 'Its cursed fire poisons and burns.', apex: 'Cursed firestorm and a fan of venom.' },
  duskwing: { of: ['venomous', 'winged'], names: ['Duskwing', 'Nightplague'], blurb: 'Glides, and its tornado carries venom.', apex: 'Toxic cyclones and a fan of venom.' },
  cinderwing: { of: ['ember', 'winged'], names: ['Cinderwing', 'Phoenix'], blurb: 'Glides, and its tornado is made of fire.', apex: 'Reborn in flame: firestorm and burning cyclones.' },
}
const HYBRID_NEED = 12, HYBRID_APEX_NEED = 20, HYBRID_COST = 50, HYBRID_APEX_COST = 100

function build() {
  const out: Record<string, FormDef> = { slime: { ...base, id: 'slime', name: 'Slime', branch: null, stage: 0, diet: null, threshold: 0, cost: 0, ability: null, blurb: 'Your starting shape. Free to return to.' } }
  for (const b of BRANCHES) PURE[b].forEach(([name, blurb], i) => {
    const diet = BRANCH_DIET[b], id = `${b}${i + 1}` as FormId
    out[id] = { ...base, ...TRAITS[b][i], id, name, blurb, branch: b, stage: (i + 1) as 1 | 2 | 3, diet, threshold: NEED[i], needs: { [diet]: NEED[i] }, elders: i === 2 ? [diet] : [], cost: COST[i], requires: i ? [`${b}${i}` as FormId] : [], ability: BRANCH_ABILITY[b], tier: i as 0 | 1 | 2, scale: i === 2 ? 1.16 : 1 }
  })
  for (const [id, h] of Object.entries(FUSE) as [HybridId, (typeof FUSE)[HybridId]][]) {
    const [a, b] = h.of, da = BRANCH_DIET[a], db = BRANCH_DIET[b], infuse = h.of.includes('venomous') ? 'venom' : h.of.includes('ember') ? 'burn' : null
    // Bodies inherit both parents, a little behind the pure form at each step.
    const body = (i: 0 | 1) => ({ ...base, ...TRAITS[a][i], ...TRAITS[b][i], branch: a, hybrid: h.of, diet: null, threshold: 0, ability: BRANCH_ABILITY[a], ability2: BRANCH_ABILITY[b], infuse } as const)
    out[id] = { ...body(0), id, name: h.names[0], blurb: h.blurb, stage: 2, needs: { [da]: HYBRID_NEED, [db]: HYBRID_NEED }, cost: HYBRID_COST, requires: [`${a}1`, `${b}1`] }
    out[`${id}3`] = { ...body(1), id: `${id}3`, name: h.names[1], blurb: h.apex, stage: 3, needs: { [da]: HYBRID_APEX_NEED, [db]: HYBRID_APEX_NEED }, elders: [da, db], cost: HYBRID_APEX_COST, requires: [id], tier: 2, power: 0.7, scale: 1.16 }
  }
  return out as Record<FormId, FormDef>
}
export const FORMS = build()
export const FORM_IDS = Object.keys(FORMS) as FormId[]
export const HYBRIDS = Object.keys(FUSE) as HybridId[]
