import type { Diet } from './forms'
import MAP from './map.json'

export type ElderId = 'cinderback' | 'croaker' | 'broodmother'
export type SpeciesId = Diet | 'mantis' | 'boar' | ElderId

export interface SpeciesDef {
  id: SpeciesId
  name: string
  diet: Diet | null
  biomass: number
  heal: number
  health: number
  radius: number
  speed: number
  fleeSpeed: number
  sense: number
  /** How far from home the player can be before pursuit ends. */
  leash: number
  attack: { damage: number; range: number; windup: number; recover: number; halfArc: number } | null
  swims: boolean
  /** Share of health at or below which an inhale swallows it whole. 0 = never. */
  gulpAt: number
  hostile: boolean
  /** Elders are giant one-off versions of a prey species: which diet they rule, and how their model is drawn. */
  elder?: Diet
  model?: Diet
  scale?: number
  tint?: string
  homes: { x: number; z: number; r: number }[]
}

const { grove: g, thicket: t, pond: p, rocks: k, arena: a, dens } = MAP

export const SPECIES: Record<SpeciesId, SpeciesDef> = {
  beetle: {
    id: 'beetle', name: 'Ember beetle', diet: 'beetle', biomass: 3, heal: 10, health: 36, radius: 0.45, speed: 1.2, fleeSpeed: 2.8, sense: 4, leash: 12, attack: null, swims: false, gulpAt: 1, hostile: false,
    homes: [{ x: 9, z: 24, r: 3 }, { x: -9, z: 21, r: 3 }, { x: g.x, z: g.z, r: 4 }, { x: g.x - 5, z: g.z + 4, r: 4 }, { x: g.x + 4, z: g.z - 5, r: 4 }, { x: g.x - 4, z: g.z - 5, r: 4 }, { x: g.x + 4, z: g.z + 5, r: 4 }],
  },
  frog: {
    id: 'frog', name: 'Reed frog', diet: 'frog', biomass: 3, heal: 10, health: 36, radius: 0.45, speed: 5.6, fleeSpeed: 6, sense: 3.6, leash: 12, attack: null, swims: true, gulpAt: 1, hostile: false,
    homes: [{ x: p.x - 16, z: p.z + 3, r: 2 }, { x: p.x - 15, z: p.z - 5, r: 2 }, { x: p.x - 9, z: p.z + 11, r: 2 }, { x: p.x + 1, z: p.z + 13, r: 2 }, { x: p.x - 8, z: p.z - 11, r: 2 }, { x: p.x, z: p.z, r: 1.5 }],
  },
  spider: {
    id: 'spider', name: 'Thicket spider', diet: 'spider', biomass: 3, heal: 10, health: 48, radius: 0.55, speed: 1.4, fleeSpeed: 3.3, sense: 5.5, leash: 9,
    attack: { damage: 8, range: 0.9, windup: 0.4, recover: 0.9, halfArc: 1 }, swims: false, gulpAt: 0.5, hostile: true,
    homes: [{ x: -13, z: 3, r: 2 }, { x: t.x, z: t.z, r: 3 }, { x: t.x + 6, z: t.z - 5, r: 3 }, { x: t.x - 4, z: t.z + 6, r: 3 }, { x: t.x + 5, z: t.z + 5, r: 3 }],
  },
  mantis: {
    id: 'mantis', name: 'Hunting mantis', diet: null, biomass: 8, heal: 20, health: 96, radius: 0.7, speed: 1.6, fleeSpeed: 3.55, sense: 8.5, leash: 17,
    attack: { damage: 18, range: 1.5, windup: 0.55, recover: 1, halfArc: 0.95 }, swims: false, gulpAt: 0.25, hostile: true,
    homes: [{ x: 10, z: -4, r: 6 }, { x: k.x - 1, z: k.z + 6, r: 2.5 }],
  },
  boar: {
    id: 'boar', name: 'Bramble Boar', diet: null, biomass: 0, heal: 0, health: 900, radius: 1.3, speed: 2.4, fleeSpeed: 2.4, sense: 12.5, leash: 15, attack: null, swims: false, gulpAt: 0, hostile: true,
    homes: [{ x: a.x, z: a.z - 2, r: 0 }],
  },
  cinderback: {
    id: 'cinderback', name: 'Cinderback', diet: 'beetle', biomass: 20, heal: 60, health: 950, radius: 1.05, speed: 2, fleeSpeed: 2, sense: 6.5, leash: 13, attack: null, swims: false, gulpAt: 0.15, hostile: true,
    homes: [{ ...dens.beetle, r: 0 }], elder: 'beetle', model: 'beetle', scale: 2.5, tint: '#ff9a7a',
  },
  croaker: {
    id: 'croaker', name: 'Old Croaker', diet: 'frog', biomass: 20, heal: 60, health: 900, radius: 1.05, speed: 1.2, fleeSpeed: 1.2, sense: 6.5, leash: 13, attack: null, swims: false, gulpAt: 0.15, hostile: true,
    homes: [{ ...dens.frog, r: 0 }], elder: 'frog', model: 'frog', scale: 2.5, tint: '#8fc4ff',
  },
  broodmother: {
    id: 'broodmother', name: 'Broodmother', diet: 'spider', biomass: 20, heal: 60, health: 900, radius: 1.1, speed: 2.4, fleeSpeed: 2.4, sense: 6.5, leash: 13,
    attack: { damage: 14, range: 1.5, windup: 0.6, recover: 1.5, halfArc: 1 }, swims: false, gulpAt: 0.15, hostile: true,
    homes: [{ ...dens.spider, r: 0 }], elder: 'spider', model: 'spider', scale: 2.2, tint: '#ffa0d8',
  },
}
export const ELDERS: ElderId[] = ['cinderback', 'croaker', 'broodmother']
export const ORDINARY: SpeciesId[] = ['beetle', 'frog', 'spider', 'mantis']

export const BOAR = {
  charge: { damage: 32, windup: 1.05, lock: 0.6, speed: 14, overshoot: 4, maxDistance: 18, recover: 2.4, wallRecover: 3.2 },
  stomp: { damage: 24, windup: 0.9, radius: 3.5, recover: 1.9, trigger: 3 },
  /** Direct hits count for more while it is winded. Venom ticks do not. */
  exposedDamage: 2,
  approach: { min: 0.8, max: 1.7 },
  /** Below this share of health the boar chains a second charge with a shorter windup. */
  enrageAt: 0.5,
  enragedWindup: 0.8,
  resetMargin: 3.2,
  /** Share of damage that gets through, by bramble layers left. Each elder swallowed strips one. */
  brambles: [1, 0.7, 0.5, 0.35],
} as const

/** Elder fights. Every attack is signalled and can be walked out of at base speed. */
export const ELDER = {
  approach: { min: 0.5, max: 1.2 },
  /** Below this share of health the pattern grows by one step. */
  angryAt: 0.5,
  charge: { cinderback: { damage: 24, windup: 0.95, lock: 0.5, speed: 12, distance: 11, recover: 1.5, crashRecover: 3 }, broodmother: { damage: 14, windup: 0.8, lock: 0.45, speed: 11, distance: 7, recover: 1.6, crashRecover: 2.4 } },
  leap: { damage: 22, windup: 0.75, again: 0.4, time: 0.85, height: 3.2, radius: 2.2, reach: 9, recover: 2.5 },
  brood: { at: [0.7, 0.35], count: 2, cap: 3, recover: 1.8 },
} as const
