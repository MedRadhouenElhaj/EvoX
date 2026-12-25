import { MAP, nearestHaven, pondE, solidsNear, waterAt, inHollow, type Vec } from '../data/world'

/** Slide a circle through the world. Mutates and returns the body; reports whether something solid was hit. */
export function moveBody(b: Vec & { hitWall?: boolean }, dx: number, dz: number, r: number, swims: boolean, keepOutOfHollow = false) {
  b.x += dx
  b.z += dz
  let hit = false
  for (let pass = 0; pass < 2; pass++)
    for (const s of solidsNear(b.x, b.z)) {
      const ox = b.x - s.x, oz = b.z - s.z, m = s.r + r, d2 = ox * ox + oz * oz
      if (d2 >= m * m) continue
      const d = Math.sqrt(d2) || 1e-6
      b.x = s.x + (ox / d) * m
      b.z = s.z + (oz / d) * m
      hit = true
    }
  if (!swims && waterAt(b.x, b.z) === 'deep') {
    // Project back out to the shallow edge; repeated steps slide along the shore.
    const k = (MAP.pond.deep + 0.002) / Math.max(pondE(b.x, b.z), 1e-6)
    b.x = MAP.pond.x + (b.x - MAP.pond.x) * k
    b.z = MAP.pond.z + (b.z - MAP.pond.z) * k
    b.hitWall = true
    return 'deep' as const
  }
  if (keepOutOfHollow && inHollow(b, r)) {
    const h = nearestHaven(b), d = Math.hypot(b.x - h.x, b.z - h.z) || 1e-6, m = h.r + r
    b.x = h.x + ((b.x - h.x) / d) * m
    b.z = h.z + ((b.z - h.z) / d) * m
    hit = true
  }
  const B = MAP.bound - r
  if (Math.abs(b.x) > B || Math.abs(b.z) > B) {
    b.x = Math.max(-B, Math.min(B, b.x))
    b.z = Math.max(-B, Math.min(B, b.z))
    hit = true
  }
  return hit ? ('solid' as const) : null
}

export function isFree(x: number, z: number, r: number, swims: boolean) {
  const B = MAP.bound - r
  if (Math.abs(x) > B || Math.abs(z) > B) return false
  if (!swims && waterAt(x, z) === 'deep') return false
  return solidsNear(x, z).every(s => (s.x - x) ** 2 + (s.z - z) ** 2 >= (s.r + r) ** 2)
}

const H = MAP.half, N = H * 2
const cell = (v: number) => Math.max(0, Math.min(N - 1, Math.floor(v + H)))
const centre = (i: number) => i - H + 0.5
const grids = new Map<string, Uint8Array>()
function grid(r: number, swims: boolean) {
  const key = `${r}|${swims}`
  let g = grids.get(key)
  if (!g) {
    g = new Uint8Array(N * N)
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) g[j * N + i] = isFree(centre(i), centre(j), r, swims) ? 0 : 1
    grids.set(key, g)
  }
  return g
}

export function lineClear(a: Vec, b: Vec, r: number, swims: boolean) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.4)
  for (let i = 1; i < n; i++) if (!isFree(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r * 0.9, swims)) return false
  return true
}

/** A* on a one-metre grid. Returns waypoints, or null when no route exists. */
export function findPath(a: Vec, b: Vec, r = 0.6, swims = false, blocked?: (x: number, z: number) => boolean): Vec[] | null {
  const g = grid(r, swims)
  const start = cell(a.z) * N + cell(a.x), goal = cell(b.z) * N + cell(b.x)
  const cost = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1)
  const heap: [number, number][] = [[0, start]]
  const h = (i: number) => Math.hypot((i % N) - (goal % N), Math.floor(i / N) - Math.floor(goal / N))
  cost[start] = 0
  while (heap.length) {
    const [f, cur] = heap[0], last = heap.pop()!
    if (heap.length) {
      let i = 0
      for (;;) {
        let c = i * 2 + 1
        if (c >= heap.length) break
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++
        if (heap[c][0] >= last[0]) break
        heap[i] = heap[c]; i = c
      }
      heap[i] = last
    }
    if (cur === goal) {
      const path: Vec[] = []
      for (let i = cur; i !== start && i >= 0; i = from[i]) path.push({ x: centre(i % N), z: centre(Math.floor(i / N)) })
      return path.reverse()
    }
    if (f > cost[cur] + h(cur) + 1e-3) continue
    const cx = cur % N, cz = Math.floor(cur / N)
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, z = cz + dz
        if ((!dx && !dz) || x < 0 || z < 0 || x >= N || z >= N) continue
        const n = z * N + x
        if (n !== goal && (g[n] || blocked?.(centre(x), centre(z)))) continue
        if (dx && dz && (g[cz * N + x] || g[z * N + cx])) continue
        const c = cost[cur] + (dx && dz ? 1.4142 : 1)
        if (c >= cost[n]) continue
        cost[n] = c; from[n] = cur
        let i = heap.length
        const item: [number, number] = [c + h(n), n]
        heap.push(item)
        while (i > 0) {
          const p = (i - 1) >> 1
          if (heap[p][0] <= item[0]) break
          heap[i] = heap[p]; i = p
        }
        heap[i] = item
      }
  }
  return null
}
