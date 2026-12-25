import type { Diet } from './forms'
import MAP from './map.json'

export type ElderId = 'cinderback' | 'croaker' | 'broodmother' | 'magmaw' | 'stormwing'
export type SpeciesId = Diet | 'mantis' | 'scorpion' | 'hornet' | 'boar' | ElderId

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
  attack: { damage: number; range: number; windup: number; recover: number; halfArc: number; /** Dashes this far as it strikes. */ lunge?: number } | null
  swims: boolean
  /** Hover height; also means it can cross water. */
  flies?: number
  /** Grazers run in bursts, then catch their breath. */
  bolt?: { run: number; rest: number }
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

const { grove: g, thicket: t, pond: p, rocks: k, arena: a, ember: e, gale: w, meadow: m, dens } = MAP

export const SPECIES: Record<SpeciesId, SpeciesDef> = {
  beetle: {
    id: 'beetle', name: 'Copper beetle', diet: 'beetle', biomass: 3, heal: 10, health: 36, radius: 0.45, speed: 1.2, fleeSpeed: 2.8, sense: 4, leash: 12, attack: null, swims: false, gulpAt: 1, hostile: false,
    homes: [{ x: 9, z: 24, r: 3 }, { x: -9, z: 21, r: 3 }, { x: g.x, z: g.z, r: 4 }, { x: g.x - 5, z: g.z + 4, r: 4 }, { x: g.x + 4, z: g.z - 5, r: 4 }, { x: g.x - 4, z: g.z - 5, r: 4 }, { x: g.x + 4, z: g.z + 5, r: 4 }, { x: m.x - 5, z: m.z - 2, r: 4 }, { x: m.x + 5, z: m.z + 3, r: 4 }],
  },
  frog: {
    id: 'frog', name: 'Reed frog', diet: 'frog', biomass: 3, heal: 10, health: 36, radius: 0.45, speed: 5.6, fleeSpeed: 6, sense: 3.6, leash: 12, attack: null, swims: true, gulpAt: 1, hostile: false,
    homes: [{ x: p.x - 19, z: p.z + 3, r: 2 }, { x: p.x - 18, z: p.z - 5, r: 2 }, { x: p.x - 11, z: p.z + 13, r: 2 }, { x: p.x + 3, z: p.z + 15, r: 2 }, { x: p.x - 9, z: p.z - 13, r: 2 }, { x: p.x + 7, z: p.z - 15, r: 2 }, { x: p.x + 17, z: p.z + 9, r: 2 }, { x: p.x, z: p.z, r: 1.5 }],
  },
  spider: {
    id: 'spider', name: 'Thicket spider', diet: 'spider', biomass: 3, heal: 10, health: 48, radius: 0.55, speed: 1.4, fleeSpeed: 3.3, sense: 5.5, leash: 9,
    attack: { damage: 8, range: 0.9, windup: 0.4, recover: 0.9, halfArc: 1 }, swims: false, gulpAt: 0.5, hostile: true,
    homes: [{ x: -16, z: 1, r: 2 }, { x: t.x, z: t.z, r: 3 }, { x: t.x + 9, z: t.z + 1, r: 3 }, { x: t.x - 9, z: t.z - 3, r: 3 }, { x: t.x - 2, z: t.z - 9, r: 3 }, { x: t.x + 6, z: t.z - 5, r: 3 }, { x: t.x - 4, z: t.z + 6, r: 3 }, { x: t.x + 5, z: t.z + 5, r: 3 }],
  },
  mantis: {
    id: 'mantis', name: 'Hunting mantis', diet: null, biomass: 8, heal: 20, health: 96, radius: 0.7, speed: 1.6, fleeSpeed: 3.55, sense: 8.5, leash: 17,
    attack: { damage: 18, range: 1.5, windup: 0.55, recover: 1, halfArc: 0.95 }, swims: false, gulpAt: 0.25, hostile: true,
    homes: [{ x: 10, z: -4, r: 6 }, { x: k.x - 1, z: k.z + 6, r: 2.5 }, { x: 24, z: 58, r: 5 }, { x: -24, z: -20, r: 5 }],
  },
  salamander: {
    id: 'salamander', name: 'Cinder salamander', diet: 'salamander', biomass: 3, heal: 10, health: 40, radius: 0.42, speed: 1.3, fleeSpeed: 4.4, sense: 4.4, leash: 12, attack: null, swims: false, bolt: { run: 1.1, rest: 1.3 }, gulpAt: 1, hostile: false,
    homes: [{ x: e.x, z: e.z, r: 4 }, { x: e.x - 9, z: e.z + 5, r: 4 }, { x: e.x + 9, z: e.z + 4, r: 4 }, { x: e.x + 6, z: e.z - 9, r: 4 }, { x: e.x - 8, z: e.z - 7, r: 4 }, { x: e.x - 2, z: e.z + 11, r: 3 }, { x: 24, z: -37, r: 3 }],
  },
  moth: {
    id: 'moth', name: 'Gale moth', diet: 'moth', biomass: 3, heal: 10, health: 34, radius: 0.42, speed: 1.7, fleeSpeed: 3.9, sense: 4.4, leash: 12, attack: null, swims: true, flies: 0.75, bolt: { run: 1.7, rest: 1.2 }, gulpAt: 1, hostile: false,
    homes: [{ x: w.x, z: w.z, r: 4 }, { x: w.x + 9, z: w.z + 5, r: 4 }, { x: w.x - 9, z: w.z + 4, r: 4 }, { x: w.x - 6, z: w.z - 9, r: 4 }, { x: w.x + 8, z: w.z - 7, r: 4 }, { x: w.x + 2, z: w.z + 11, r: 3 }, { x: -20, z: -35, r: 3 }],
  },
  scorpion: {
    id: 'scorpion', name: 'Basalt scorpion', diet: null, biomass: 10, heal: 24, health: 130, radius: 0.75, speed: 1.5, fleeSpeed: 3.2, sense: 6.5, leash: 12,
    attack: { damage: 22, range: 1.9, windup: 0.65, recover: 1.3, halfArc: 0.7 }, swims: false, gulpAt: 0.25, hostile: true,
    homes: [{ x: e.x + 1, z: e.z - 14, r: 4 }, { x: e.x + 15, z: e.z - 2, r: 4 }, { x: e.x - 14, z: e.z - 8, r: 3 }],
  },
  hornet: {
    id: 'hornet', name: 'Gale hornet', diet: null, biomass: 8, heal: 20, health: 72, radius: 0.6, speed: 2.4, fleeSpeed: 3.7, sense: 7, leash: 13,
    attack: { damage: 14, range: 2.8, windup: 0.6, recover: 1.5, halfArc: 0.6, lunge: 3.2 }, swims: true, flies: 0.55, gulpAt: 0.3, hostile: true,
    homes: [{ x: w.x + 1, z: w.z - 14, r: 4 }, { x: w.x + 15, z: w.z - 3, r: 3 }, { x: w.x - 14, z: w.z - 2, r: 4 }],
  },
  boar: {
    id: 'boar', name: 'Bramble Boar', diet: null, biomass: 0, heal: 0, health: 900, radius: 1.3, speed: 2.4, fleeSpeed: 2.4, sense: 12.5, leash: 15, attack: null, swims: false, gulpAt: 0, hostile: true,
    homes: [{ x: a.x, z: a.z - 2, r: 0 }],
  },
  cinderback: {
    id: 'cinderback', name: 'Old Ironback', diet: 'beetle', biomass: 20, heal: 60, health: 950, radius: 1.05, speed: 2, fleeSpeed: 2, sense: 6.5, leash: 13, attack: null, swims: false, gulpAt: 0.15, hostile: true,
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
  magmaw: {
    id: 'magmaw', name: 'Magmaw', diet: 'salamander', biomass: 20, heal: 60, health: 950, radius: 1.1, speed: 1.7, fleeSpeed: 1.7, sense: 7, leash: 14, attack: null, swims: false, gulpAt: 0.15, hostile: true,
    homes: [{ ...dens.salamander, r: 0 }], elder: 'salamander', model: 'salamander', scale: 2.7, tint: '#ffb08a',
  },
  stormwing: {
    id: 'stormwing', name: 'Stormwing', diet: 'moth', biomass: 20, heal: 60, health: 880, radius: 1.05, speed: 2.6, fleeSpeed: 2.6, sense: 7, leash: 14, attack: null, swims: true, flies: 1.1, gulpAt: 0.15, hostile: true,
    homes: [{ ...dens.moth, r: 0 }], elder: 'moth', model: 'moth', scale: 2.7, tint: '#b8c4ff',
  },
}
export const ELDERS: ElderId[] = ['cinderback', 'croaker', 'broodmother', 'magmaw', 'stormwing']
export const ORDINARY: SpeciesId[] = ['beetle', 'frog', 'spider', 'salamander', 'moth', 'mantis', 'scorpion', 'hornet']
/** Predators worth learning from. */
export const HUNTERS: SpeciesId[] = ['mantis', 'scorpion', 'hornet']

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
  brambles: [1, 0.8, 0.65, 0.52, 0.42, 0.34],
} as const

/** Elder fights. Every attack is signalled and can be walked out of at base speed. */
export const ELDER = {
  approach: { min: 0.5, max: 1.2 },
  /** Below this share of health the pattern grows by one step. */
  angryAt: 0.5,
  charge: { cinderback: { damage: 24, windup: 0.95, lock: 0.5, speed: 12, distance: 11, recover: 1.5, crashRecover: 3 }, broodmother: { damage: 14, windup: 0.8, lock: 0.45, speed: 11, distance: 7, recover: 1.6, crashRecover: 2.4 } },
  leap: { damage: 22, windup: 0.75, again: 0.4, time: 0.85, height: 3.2, radius: 2.2, reach: 9, recover: 2.5 },
  /** Magmaw: the ground erupts where you stand, several times in a row. */
  erupt: { windup: 0.7, count: 3, angry: 5, gap: 0.5, fuse: 0.95, radius: 1.7, damage: 20, recover: 2.8 },
  /** Stormwing: volleys of wind blades with gaps to slip through. */
  volley: { /** Glides back to here first, so the fan has room to open. */ keep: 5, windup: 0.85, count: 2, angry: 3, gap: 0.8, blades: 5, spread: 0.6, speed: 6.5, range: 13, radius: 0.28, damage: 13, recover: 2.8 },
  brood: { at: [0.7, 0.35], count: 2, cap: 3, recover: 1.8 },
} as const
