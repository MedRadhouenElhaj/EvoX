/** Every tunable number that is not specific to one form or species. Units: metres, seconds. */
export const BALANCE = {
  step: 1 / 60,
  maxCatchUpSteps: 5,
  player: { radius: 0.5, speed: 4, shallowFactor: 0.8, maxHealth: 100 },
  attack: { damage: 12, cooldown: 0.55, reach: 1.5, halfArc: 1.1, windup: 0.12 },
  /** Tapping bites: a short lunge and a shove. Holding inhales, unless something too big to swallow is in biting reach. */
  chomp: { lunge: 4.5, shove: 0.55 },
  inhale: { delay: 0.2, range: 5.5, halfArc: 0.62, pull: 7.5, tug: 1.6, moveFactor: 0.55, mouth: 0.75, swallow: 0.35 },
  consume: { time: 0.6, range: 1.5, remainsLife: 45 },
  death: { biomassLoss: 0.2, transition: 2.2 },
  outOfCombatDelay: 3,
  switchCost: 10,
  respawn: { delay: 20, minPlayerDistance: 15 },
} as const

/** What sets apex and hybrid forms apart from bigger numbers. */
export const SIGNATURE = { shockwave: { radius: 2.6, damage: 16 }, secondLeap: 0.3, fan: 0.26, quake: 1.6, /** Cursed fire burns this much harder. */ hex: 1.3 } as const

export type AbilityId = 'charge' | 'leap' | 'venom' | 'flame' | 'gust'

export const ABILITIES = {
  charge: [
    { cooldown: 4, distance: 5, speed: 16, damage: 22, width: 0.9 },
    { cooldown: 3.4, distance: 7, speed: 18, damage: 40, width: 1.1 },
    { cooldown: 3, distance: 8, speed: 20, damage: 46, width: 1.25 },
  ],
  leap: [
    { cooldown: 3, distance: 5, duration: 0.55, height: 1.7, damage: 16, splash: 1.5 },
    { cooldown: 2.4, distance: 8, duration: 0.65, height: 2.4, damage: 34, splash: 1.9 },
    { cooldown: 2.4, distance: 9, duration: 0.65, height: 2.6, damage: 32, splash: 2.3 },
  ],
  venom: [
    { cooldown: 2.5, range: 10, speed: 14, hit: 4, dps: 5, duration: 4, slow: 0.3, halfCone: 0.8 },
    { cooldown: 2, range: 12, speed: 16, hit: 6, dps: 6, duration: 5, slow: 0.45, halfCone: 0.9 },
    { cooldown: 1.9, range: 13, speed: 17, hit: 7, dps: 8, duration: 5, slow: 0.5, halfCone: 0.9 },
  ],
  /** A cone of fire. Each creature is hit once per breath, then burns. */
  flame: [
    { cooldown: 3, range: 4.2, halfCone: 0.6, time: 0.45, damage: 14, dps: 5, duration: 3 },
    { cooldown: 2.6, range: 5.4, halfCone: 0.7, time: 0.5, damage: 26, dps: 8, duration: 3.5 },
    { cooldown: 2.8, range: 5, halfCone: Math.PI, time: 0.6, damage: 30, dps: 10, duration: 4 },
  ],
  /** A travelling tornado; at the top tier, two that orbit the player. */
  gust: [
    { cooldown: 3.2, speed: 7, distance: 9, radius: 1, tick: 0.35, damage: 7, drag: 3 },
    { cooldown: 2.8, speed: 7.5, distance: 11, radius: 1.3, tick: 0.3, damage: 13, drag: 4.5 },
    { cooldown: 4.6, speed: 3.6, distance: 3.6, radius: 1.45, tick: 0.3, damage: 11, drag: 3 },
  ],
} as const
