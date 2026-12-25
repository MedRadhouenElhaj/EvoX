import MAP from './map.json'

export { MAP }
export type Vec = { x: number; z: number }
export type Water = 'land' | 'shallow' | 'deep'
export interface Prop { kind: string; x: number; z: number; rot: number; scale: number; /** collider radius, 0 = walk through */ r: number }

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z)

const P = MAP.pond
export const pondE = (x: number, z: number) => Math.hypot((x - P.x) / P.rx, (z - P.z) / P.rz)

export function waterAt(x: number, z: number): Water {
  const e = pondE(x, z)
  if (e > 0.96) return 'land'
  const i = Math.hypot(x - P.x, z - P.z)
  if (i < P.islandR + 0.2) return 'land'
  if (i < P.islandR + 1.4 || e > P.deep) return 'shallow'
  return 'deep'
}
export const inHollow = (p: Vec, margin = 0) => dist(p, MAP.hollow) < MAP.hollow.r + margin
export const DENS = Object.values(MAP.dens)
export const inArena = (p: Vec, margin = 0) => dist(p, MAP.arena) < MAP.arena.r + margin

export function pathDistance(x: number, z: number) {
  let best = Infinity
  for (const path of MAP.paths)
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i]
      const dx = bx - ax, dz = bz - az
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
    }
  return best
}

function build(): Prop[] {
  const r = rng(20250), out: Prop[] = []
  const rand = (a: number, b: number) => a + (b - a) * r()
  const add = (kind: string, x: number, z: number, scale = 1, col = 0, rot = r() * Math.PI * 2) => out.push({ kind, x, z, rot, scale, r: col * scale })
  const clear = (x: number, z: number, gap: number) => out.every(o => o.r === 0 || Math.hypot(o.x - x, o.z - z) > o.r + gap)
  const { hollow: h, grove: g, thicket: t, rocks: k, arena: a, stump: s, bound: B } = MAP

  add('root_hollow', h.x, h.z, 1, 0, 0)
  out.push({ kind: 'collider', x: s.x, z: s.z, rot: 0, scale: 1, r: s.r })
  // Thorn ring with a wide southern gap under the arch.
  for (let i = 0; i < 48; i++) {
    const ang = (i / 48) * Math.PI * 2
    if (Math.abs(ang - Math.PI / 2) < 0.34) continue
    add('arena_thorn', a.x + Math.cos(ang) * (a.r + 1.6), a.z + Math.sin(ang) * (a.r + 1.6), rand(0.9, 1.2), 1)
  }
  add('arena_arch', a.x, a.z + a.r + 1.4, 1.2, 0, 0)
  for (const sx of [-1, 1]) out.push({ kind: 'collider', x: a.x + sx * 4.3, z: a.z + a.r + 1.4, rot: 0, scale: 1, r: 0.7 })
  add('arena_spire', a.x + 5, a.z - a.r - 3.6, 1, 0)
  add('bones', a.x - 8, a.z + 4, 1, 0); add('bones', a.x + 9, a.z - 3, 0.8, 0)

  // Natural border: overlapping boulders with forest behind.
  for (let d = -52; d <= 52; d += 4.1)
    for (const [x, z] of [[d, -51], [d, 51], [-51, d], [51, d]]) {
      add('boundary', x + rand(-0.4, 0.4), z + rand(-0.4, 0.4), rand(0.85, 1.15))
      const ox = Math.abs(x) >= 51 ? Math.sign(x) * rand(4, 9) : rand(-2, 2), oz = Math.abs(z) >= 51 ? Math.sign(z) * rand(4, 9) : rand(-2, 2)
      add(r() < 0.6 ? 'tree_b' : 'tree_a', x + ox, z + oz, rand(1.2, 1.8))
    }
  const scatter = (n: number, cx: number, cz: number, rad: number, gap: number, path: number, f: (x: number, z: number) => void, ok = (_x: number, _z: number) => true) => {
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const an = r() * Math.PI * 2, d = Math.sqrt(r()) * rad, x = cx + Math.cos(an) * d, z = cz + Math.sin(an) * d
      if (Math.abs(x) > B - 0.5 || Math.abs(z) > B - 0.5 || inHollow({ x, z }, 2) || inArena({ x, z }, 4) || pondE(x, z) < 1.12 || pathDistance(x, z) < path || DENS.some(d => dist({ x, z }, d) < d.r + 0.5) || !clear(x, z, gap) || !ok(x, z)) continue
      f(x, z); i++
    }
  }
  // Elder dens: open floor, bones, and boulders at the rim to bait a charge into.
  for (const d of DENS) {
    for (let i = 0; i < 7; i++) {
      const an = (i / 7) * Math.PI * 2 + rand(-0.15, 0.15), x = d.x + Math.cos(an) * (d.r + 0.6), z = d.z + Math.sin(an) * (d.r + 0.6)
      if (pathDistance(x, z) > 2.4 && Math.abs(x) < B - 1 && Math.abs(z) < B - 1) add('rock_b', x, z, rand(0.9, 1.3), 1.05)
    }
    add('bones', d.x - 3.4, d.z - 2.6, 0.8); add('bones', d.x + 3.2, d.z + 2.9, 0.65)
  }
  // Rocky loop: a ring of tall stones round an inner cluster.
  scatter(5, k.x, k.z, 3.4, 1.6, 1, (x, z) => add('rock_b', x, z, rand(1, 1.5), 1.05), (x, z) => Math.hypot(x - k.x, z - k.z) > 1)
  scatter(16, k.x, k.z, k.r, 2.6, 2.4, (x, z) => add(r() < 0.6 ? 'rock_b' : 'rock_a', x, z, rand(0.9, 1.7), 1.05), (x, z) => Math.hypot(x - k.x, z - k.z) > 7)
  scatter(15, g.x, g.z, g.r + 1, 2.8, 2, (x, z) => add('tree_c', x, z, rand(0.9, 1.25), 0.4))
  scatter(9, t.x, t.z, t.r, 3, 2, (x, z) => add('web_post', x, z, rand(1, 1.4), 0.35))
  scatter(17, t.x, t.z, t.r + 1, 2.6, 2.2, (x, z) => add('tree_b', x, z, rand(0.9, 1.3), 0.45))
  const open = (x: number, z: number) => dist({ x, z }, g) > g.r + 2 && dist({ x, z }, t) > t.r + 2 && dist({ x, z }, k) > k.r + 1
  scatter(80, 0, 0, 66, 3.4, 3, (x, z) => add(r() < 0.65 ? 'tree_a' : 'tree_b', x, z, rand(0.9, 1.35), 0.45), open)
  scatter(16, 0, 0, 62, 2.6, 2.4, (x, z) => add('rock_a', x, z, rand(0.7, 1.3), 1.05), open)
  // Walk-through dressing.
  scatter(70, 0, 0, 66, 1, 1.8, (x, z) => add(r() < 0.55 ? 'shrub_a' : 'shrub_b', x, z, rand(0.7, 1.2)))
  scatter(24, 0, 0, 66, 0.8, 1.8, (x, z) => add('rock_c', x, z, rand(0.4, 0.8)))
  scatter(26, t.x, t.z, t.r + 3, 0.6, 1.4, (x, z) => add('mushroom', x, z, rand(0.7, 1.4)))
  for (let i = 0; i < 22; i++) {
    const an = (i / 22) * Math.PI * 2
    add('mushroom', h.x + Math.cos(an) * h.r, h.z + Math.sin(an) * h.r, rand(0.45, 0.75))
  }
  for (const path of MAP.paths)
    for (let i = 1; i < path.length; i++) {
      const [ax, az] = path[i - 1], [bx, bz] = path[i], len = Math.hypot(bx - ax, bz - az)
      for (let d = 1; d < len; d += rand(1.6, 2.6)) add('path_stone', ax + ((bx - ax) * d) / len + rand(-0.9, 0.9), az + ((bz - az) * d) / len + rand(-0.9, 0.9), rand(0.6, 1.1))
    }
  for (let i = 0; i < 44; i++) {
    const an = r() * Math.PI * 2, e = rand(0.84, 1.0)
    if (Math.abs(Math.atan2(Math.sin(an - Math.PI), Math.cos(an - Math.PI))) < 0.35) continue
    add('reeds', P.x + Math.cos(an) * P.rx * e, P.z + Math.sin(an) * P.rz * e, rand(0.8, 1.2))
  }
  for (let i = 0; i < 16; i++) {
    const an = r() * Math.PI * 2, e = rand(0.5, 0.82)
    add('lily', P.x + Math.cos(an) * P.rx * e, P.z + Math.sin(an) * P.rz * e, rand(0.8, 1.3))
  }
  const tuft = (n: number, kind: string, lo: number, hi: number) => {
    for (let i = 0; i < n; i++) {
      const x = rand(-49, 49), z = rand(-49, 49)
      if (pondE(x, z) < 1.1 || pathDistance(x, z) < 1.3 || inArena({ x, z }, 1)) continue
      add(kind, x, z, rand(lo, hi))
    }
  }
  tuft(1500, 'grass', 0.8, 1.5)
  tuft(260, 'flowers', 0.8, 1.3)
  return out
}

export const PROPS = build()
export const SOLIDS = PROPS.filter(p => p.r > 0)
