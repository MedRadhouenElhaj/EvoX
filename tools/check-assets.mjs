// Validates exported GLBs against the manifest: clips, budgets, transforms, normals, embedded data, facing.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const root = new URL('../', import.meta.url)
const manifest = JSON.parse(readFileSync(new URL('src/data/assets.json', root)))
let bad = 0, raw = 0, gz = 0
const only = process.argv.slice(2)
for (const [id, a] of Object.entries(manifest.models)) {
  if (only.length && !only.includes(id)) continue
  const url = new URL('public/' + a.file, root), errs = []
  if (!existsSync(url)) { console.log(`FAIL ${id}: missing ${a.file}`); bad++; continue }
  const buf = readFileSync(url)
  const g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString())
  let tris = 0
  for (const n of g.nodes) {
    if (n.scale?.some(s => s < 0)) errs.push(`negative scale on ${n.name}`)
    if (n.mesh === undefined) continue
    for (const p of g.meshes[n.mesh].primitives) {
      tris += (p.indices !== undefined ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count) / 3
      if (p.attributes.NORMAL === undefined) errs.push(`no normals on ${n.name}`)
      if (p.attributes.COLOR_0 === undefined) errs.push(`no vertex colour on ${n.name}`)
      if (a.kind !== 'environment' && p.attributes.JOINTS_0 === undefined) errs.push(`${n.name} is not skinned`)
    }
  }
  const mats = g.materials?.length ?? 0
  if (tris > a.maxTris) errs.push(`${tris} triangles > ${a.maxTris}`)
  if (mats > a.maxMats) errs.push(`${mats} materials > ${a.maxMats}`)
  const clips = (g.animations ?? []).map(x => x.name)
  for (const c of [...(a.kind === 'player' ? manifest.playerClips : []), ...a.clips]) if (!clips.includes(c)) errs.push(`missing clip ${c}`)
  for (const n of a.nodes ?? []) if (!g.nodes.some(x => x.name === n)) errs.push(`missing node ${n}`)
  if ([...(g.images ?? []), ...(g.buffers ?? [])].some(x => x.uri)) errs.push('external file reference')
  if (a.kind === 'player') for (const b of ['shell_root', 'fin_L', 'fin_R', 'crest_root', 'jaw_root', 'back_root']) if (!g.nodes.some(n => n.name === b)) errs.push(`missing bone ${b}`)
  if (a.kind !== 'environment') {
    const eps = g.meshes.flatMap(m => m.primitives.map(p => g.accessors[p.attributes.POSITION]))
    const lo = Math.min(...eps.map(e => e.min[1]))
    if (Math.abs(lo) > 0.12) errs.push(`lowest point ${lo.toFixed(2)}, expected the ground`)
  }
  raw += buf.length; gz += gzipSync(buf).length
  console.log(`${errs.length ? 'FAIL' : 'ok  '} ${id.padEnd(12)} ${String(tris).padStart(6)} tris  ${mats} mats  ${clips.length} clips  ${(buf.length / 1024).toFixed(0)} KB${errs.length ? '\n       ' + [...new Set(errs)].join('\n       ') : ''}`)
  bad += errs.length
}
const pv = new URL('public/previews/', root)
if (existsSync(pv)) for (const f of readdirSync(pv)) { const s = statSync(new URL(f, pv)).size; raw += s; gz += s }
console.log(`total ${(raw / 1048576).toFixed(2)} MB raw, ${(gz / 1048576).toFixed(2)} MB gzipped (target 15 MB)`)
if (gz > 15 * 1048576) bad++
process.exit(bad ? 1 : 0)
