import type { Diet } from './forms'

export type MutationId = 'thick' | 'spring' | 'breath' | 'razor' | 'quicken' | 'gullet'
/** Learned permanently by eating; worn a few at a time. */
export interface MutationDef { id: MutationId; name: string; blurb: string; icon: 'heart' | 'leap' | 'inhale' | 'bite' | 'charge' | 'slime'; learn: { diet?: Diet; hunters?: true; elders?: true; n: number } }

export const MUTATIONS: Record<MutationId, MutationDef> = {
  thick: { id: 'thick', name: 'Thick jelly', blurb: '+25 maximum health.', icon: 'heart', learn: { diet: 'beetle', n: 10 } },
  spring: { id: 'spring', name: 'Springy base', blurb: 'Move 12% faster on land.', icon: 'leap', learn: { diet: 'frog', n: 10 } },
  breath: { id: 'breath', name: 'Deep breath', blurb: 'Inhale reaches 35% further and pulls harder.', icon: 'inhale', learn: { diet: 'spider', n: 10 } },
  razor: { id: 'razor', name: 'Razor maw', blurb: 'Chomps hit 40% harder.', icon: 'bite', learn: { hunters: true, n: 3 } },
  gullet: { id: 'gullet', name: 'Huge gullet', blurb: 'Swallow bigger prey sooner: spiders, hunters and even Elders.', icon: 'slime', learn: { elders: true, n: 1 } },
  quicken: { id: 'quicken', name: 'Quick blood', blurb: 'Abilities recharge 25% faster.', icon: 'charge', learn: { elders: true, n: 2 } },
}
export const MUTATION_IDS = Object.keys(MUTATIONS) as MutationId[]
export const MUTATION = { thickHealth: 25, speed: 1.12, breathRange: 1.35, breathPull: 1.3, bite: 1.4, gullet: 0.2, cooldown: 0.75 } as const
