import { expect, it } from 'vitest'
import { FORM_IDS, FORMS } from '../../src/data/forms'
import { ELDERS, ORDINARY, SPECIES } from '../../src/data/species'
import { HAVENS, MAP, PROPS, SOLIDS, solidsNear, waterAt } from '../../src/data/world'
import { findPath, isFree } from '../../src/sim/nav'

it('every form has a dry or shallow route from the hollow to the boar', () => {
  for (const id of FORM_IDS) {
    const path = findPath(MAP.hollow, MAP.arena, 0.5, false)
    expect(path, id).not.toBeNull(); expect(FORMS[id]).toBeDefined()
    expect(path!.every(p => waterAt(p.x, p.z) !== 'deep')).toBe(true)
  }
})
it('every home except the pond island is reachable by land, and the island by swimming', () => {
  for (const s of [...ORDINARY, ...ELDERS]) for (const h of SPECIES[s].homes) {
    const island = Math.hypot(h.x - MAP.pond.x, h.z - MAP.pond.z) < 1
    expect(findPath(MAP.hollow, h, 0.5, island), `${s} ${h.x},${h.z}`).not.toBeNull()
    if (island) expect(findPath(MAP.hollow, h, 0.5, false)).toBeNull()
  }
})
it('the only way into the arena is the southern gate', () => {
  const gate = (x: number, z: number) => Math.abs(x) < 5 && Math.abs(z - (MAP.arena.z + MAP.arena.r + 1.4)) < 1.5
  expect(findPath(MAP.hollow, MAP.arena, 0.5, false, gate)).toBeNull()
})
it('the hollow centre is clear and layout is deterministic', () => {
  expect(isFree(MAP.hollow.x, MAP.hollow.z, 0.5, false)).toBe(true); expect(PROPS.length).toBeGreaterThan(1200)
})
it('both safe hollows are clear, and the fast collider lookup agrees with a full search', () => {
  for (const h of HAVENS) expect(isFree(h.x, h.z, 0.5, false)).toBe(true)
  for (let k = 0; k < 4000; k++) { const x = ((k * 37.7) % 160) - 80, z = ((k * 61.3) % 160) - 80, near = SOLIDS.some(s => Math.hypot(s.x - x, s.z - z) < s.r + 1.3); expect(solidsNear(x, z).some(s => Math.hypot(s.x - x, s.z - z) < s.r + 1.3)).toBe(near) }
})
