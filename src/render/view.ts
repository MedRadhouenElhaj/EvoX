import {
  NeutralToneMapping, AdditiveBlending, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide, DynamicDrawUsage, Fog, Group, HemisphereLight, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RingGeometry, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer, type Material,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { ABILITIES, BALANCE } from '../data/balance'
import { FORMS, type FormId } from '../data/forms'
import { BOAR, ELDER, SPECIES, type SpeciesId } from '../data/species'
import { HAVENS, MAP, PROPS, dist, waterAt, type Prop } from '../data/world'
import type { Creature, Sim, SimEvent } from '../sim/sim'
import { Anim } from './anim'
import { meshes, type Assets, type ModelId } from './assets'
import * as M from './materials'

export type Quality = 'high' | 'medium' | 'low'
const SKY = new Color('#a9dcd6'), DAY = SKY.clone(), ASH = new Color('#e2a184'), HIGH = new Color('#d5daf6')
const FIRE = ['#ffe66a', '#ff8a1f', '#ff4a14', '#ffc23a'], HEX = ['#ff8af0', '#c02ae0', '#ff4ab0', '#ffd0f0']
/** Light that hangs in the air of each region. */
const GLOW = new Set(['charred', 'vent', 'crystal', 'crack'])
/** Ground dressing: only drawn close by. */
const TINY = new Set(['grass', 'flowers', 'plume'])
const LANDMARKS = new Set(['arena_spire', 'arena_arch'])
const CASTS = new Set(['tree_a', 'tree_b', 'tree_c', 'rock_a', 'rock_b', 'boundary', 'root_hollow', 'arena_thorn', 'arena_arch', 'arena_spire', 'web_post', 'shrub_a', 'shrub_b', 'mushroom', 'charred', 'vent', 'crystal', 'pillar'])
const VIEW_RADIUS = 36
const MAX_PARTICLES = 260

interface Kind { props: Prop[]; mats: Matrix4[]; inst: InstancedMesh[] }
interface Actor { id: number; species: SpeciesId; group: Group; anim: Anim; px: number; pz: number; pf: number; f: number; mood: string; dead: boolean; fade: number; air: number }
interface Particle { p: Vector3; v: Vector3; life: number; max: number; size: number; color: Color; gravity: number; /** Drawn into the slime's mouth. */ sucked?: boolean }

const mixAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
const Y = new Vector3(0, 1, 0)
const modelOf = (s: SpeciesId) => (SPECIES[s].model ?? s) as ModelId

export class View {
  renderer: WebGLRenderer
  scene = new Scene()
  camera = new PerspectiveCamera(42, 1, 0.5, 170)
  quality: Quality = 'high'
  shakeOn = true
  focus = new Vector3(MAP.hollow.x, 0, MAP.hollow.z)
  /** Overrides the follow target during the opening shot. */
  lookAt: { x: number; z: number } | null = null
  private sun = new DirectionalLight('#fff1d2', 2.7)
  private kinds: Kind[] = []
  private kindAt = new Vector3(999, 0, 0)
  private forms = new Map<FormId, { group: Group; anim: Anim; jelly: Mesh[] }>()
  private playerRoot = new Group()
  private actors = new Map<number, Actor>()
  private pool = new Map<SpeciesId, Actor[]>()
  private prev = { x: 0, z: 0, y: 0, f: 0 }
  private shownFacing = 0
  private yOff = 0
  private particles: Particle[] = []
  private partMesh: InstancedMesh
  private water: ShaderMaterial
  private leap: Mesh; private lane: Mesh; private stomp: Mesh; private eat: Mesh; private eatFill: ShaderMaterial
  private safeRings: Mesh[] = []
  private quakes: Mesh[] = []
  private blades: Mesh[] = []
  private winds: Mesh[] = []
  private mote = 0
  private lift = 0
  private vortex: Mesh
  private suck = 0
  private streak = 0
  private shots: Mesh[] = []
  private shakeAmt = 0
  private hitFlash = 0
  private pixelScale = 1

  constructor(canvas: HTMLCanvasElement, private assets: Assets) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.toneMappingExposure = 0.82
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.scene.background = SKY
    this.scene.fog = new Fog(SKY, 34, 78)
    const pm = new PMREMGenerator(this.renderer)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.45
    this.scene.add(new HemisphereLight('#dff6ff', '#5f8a4a', 0.95), this.sun, this.sun.target)
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 })
    this.sun.shadow.bias = -0.0012
    this.sun.shadow.normalBias = 0.09
    this.water = M.waterMaterial()
    this.water.uniforms.uFog.value = SKY
    const pond = new Mesh(new PlaneGeometry(MAP.pond.rx * 2, MAP.pond.rz * 2), this.water)
    pond.rotation.x = -Math.PI / 2
    pond.position.set(MAP.pond.x, -0.1, MAP.pond.z)
    pond.renderOrder = 1
    this.scene.add(pond, this.playerRoot)

    const decal = (g: RingGeometry | CircleGeometry | PlaneGeometry, color: string, opacity: number) => {
      g.rotateX(-Math.PI / 2)
      const m = new Mesh(g, new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }))
      m.visible = false
      m.position.y = 0.06
      m.renderOrder = 2
      this.scene.add(m)
      return m
    }
    this.leap = decal(new RingGeometry(0.42, 0.62, 28), '#bff3ff', 0.85)
    const cross = decal(new PlaneGeometry(0.16, 0.16), '#ffffff', 0.9)
    cross.visible = true; cross.position.y = 0; this.leap.add(cross)
    this.lane = decal(new PlaneGeometry(1, 1), '#ff4a3a', 0.35)
    this.lane.geometry.translate(0, 0, 0.5)
    this.stomp = decal(new CircleGeometry(1, 40), '#ff4a3a', 0.5)
    const edge = decal(new RingGeometry(0.95, 1, 48), '#fff1d0', 0.95)
    edge.visible = true; edge.position.y = 0.01; this.stomp.add(edge)
    for (const h of HAVENS) {
      const g = decal(new RingGeometry(h.r - 0.12, h.r + 0.05, 72), '#8fffd0', 0.5)
      g.visible = true
      g.position.set(h.x, 0.05, h.z)
      this.safeRings.push(g)
    }
    for (let i = 0; i < 6; i++) {
      const g = decal(new CircleGeometry(ELDER.erupt.radius, 32), '#ff4a14', 0.5), e = decal(new RingGeometry(ELDER.erupt.radius * 0.94, ELDER.erupt.radius, 40), '#fff1d0', 0.95), core = decal(new CircleGeometry(ELDER.erupt.radius, 32), '#ffe66a', 0.6)
      e.visible = core.visible = true; e.position.y = 0.01; core.position.y = 0.005; g.add(e, core)
      this.quakes.push(g)
    }
    this.eatFill = new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: 'uniform float t; varying vec2 v; void main(){ float a = atan(v.x, -v.y) / 6.28318 + .5; gl_FragColor = a < t ? vec4(1.,.95,.6,.95) : vec4(.05,.12,.12,.45); }' })
    const eg = new RingGeometry(0.78, 0.98, 48); eg.rotateX(-Math.PI / 2)
    this.eat = new Mesh(eg, this.eatFill)
    this.eat.visible = false; this.eat.position.y = 0.1; this.eat.renderOrder = 5
    this.scene.add(this.eat)

    this.vortex = new Mesh(new CylinderGeometry(0.2, 2.5, 4.6, 30, 10, true).translate(0, -2.3, 0).rotateX(-Math.PI / 2), M.vortexMaterial())
    this.vortex.position.set(0, 0.42, 0.62)
    this.vortex.renderOrder = 4
    this.playerRoot.add(this.vortex)

    this.partMesh = new InstancedMesh(new SphereGeometry(1, 7, 5), new MeshBasicMaterial({ toneMapped: false }), MAX_PARTICLES)
    this.partMesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.partMesh.frustumCulled = false
    this.partMesh.count = 0
    this.partMesh.setColorAt(0, SKY)
    this.scene.add(this.partMesh)
    const wind = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), shade = new MeshBasicMaterial({ color: '#4a3fb0', transparent: true, opacity: 0.45, depthWrite: false }), arc = new RingGeometry(0.2, 0.42, 14, 1, 0.35, Math.PI - 0.7).rotateX(-Math.PI / 2), ring = new RingGeometry(0.12, 0.54, 16, 1, 0.25, Math.PI - 0.5).rotateX(-Math.PI / 2)
    wind.side = shade.side = DoubleSide
    for (let i = 0; i < 20; i++) {
      const m = new Mesh(arc, wind), o = new Mesh(ring, shade)
      o.position.y = -0.02; m.add(o); m.visible = false; m.renderOrder = 4
      this.blades.push(m); this.scene.add(m)
    }
    const cone = new CylinderGeometry(1.05, 0.28, 2.7, 26, 8, true).translate(0, 1.35, 0)
    for (let i = 0; i < 4; i++) { const m = new Mesh(cone, M.tornadoMaterial()); m.visible = false; m.renderOrder = 4; this.winds.push(m); this.scene.add(m) }
    const glob = new MeshBasicMaterial({ color: '#c46bff', toneMapped: false }), halo = new MeshBasicMaterial({ color: '#d9ff4a', transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false })
    for (let i = 0; i < 9; i++) {
      const b = new Mesh(new SphereGeometry(0.2, 12, 8), glob), h = new Mesh(new SphereGeometry(0.36, 12, 8), halo)
      b.add(h); b.visible = false
      this.shots.push(b); this.scene.add(b)
    }
  }

  /** Call once, after assets are loaded. */
  build() {
    const env = this.assets.get('environment').scene
    const ground = meshes(env.getObjectByName('ground')!)
    for (const g of ground) { const m = new Mesh(g.geometry, M.palette); m.receiveShadow = true; this.scene.add(m) }
    const by = new Map<string, Prop[]>()
    for (const p of PROPS) if (p.kind !== 'collider') by.set(p.kind, [...(by.get(p.kind) ?? []), p])
    const q = new Quaternion()
    for (const [kind, props] of by) {
      const mats = props.map(p => new Matrix4().compose(new Vector3(p.x, kind === 'lily' ? -0.1 : 0, p.z), q.setFromAxisAngle(Y, p.rot).clone(), new Vector3(p.scale, p.scale, p.scale)))
      const inst = meshes(env.getObjectByName(kind)!).map(src => {
        const name = (src.material as Material).name
        const mat = name === 'gloss' ? (GLOW.has(kind) ? M.emberGloss : M.sceneryGloss) : ['grass', 'flowers', 'reeds', 'windflower', 'plume'].includes(kind) ? M.grass : kind.startsWith('tree') || kind.startsWith('shrub') ? M.foliage : M.scenery
        const im = new InstancedMesh(src.geometry, mat, props.length)
        im.frustumCulled = false
        im.castShadow = CASTS.has(kind)
        im.receiveShadow = !TINY.has(kind)
        this.scene.add(im)
        return im
      })
      this.kinds.push({ props, mats, inst })
    }
    this.formFor('slime')
    this.setQuality(this.quality)
  }

  /** The model for a form. Until it has loaded, the last shape stays on screen. */
  private shown: FormId = 'slime'
  private formFor(id: FormId) {
    let f = this.forms.get(id)
    if (f) { this.shown = id; return f }
    if (!this.assets.models.has(id)) { void this.assets.fetch(id); return this.forms.get(this.shown)! }
    const model = this.assets.get(id), group = model.scene, jelly: Mesh[] = []
    for (const m of meshes(group)) {
      const name = (m.material as Material).name
      m.castShadow = true
      m.frustumCulled = false
      if (name === 'jelly') { jelly.push(m); m.material = this.quality === 'low' ? M.jellyLow : M.jellyHigh }
      else m.material = M.creatureMaterial(name)
    }
    group.scale.setScalar(FORMS[id].scale)
    group.visible = false
    this.playerRoot.add(group)
    f = { group, anim: new Anim(group, model), jelly }
    this.forms.set(id, f)
    this.shown = id
    return f
  }

  setQuality(q: Quality) {
    this.quality = q
    const shadow = { high: 2048, medium: 1024, low: 0 }[q]
    this.sun.castShadow = shadow > 0
    if (shadow && this.sun.shadow.mapSize.x !== shadow) { this.sun.shadow.mapSize.set(shadow, shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null }
    for (const f of this.forms.values()) for (const m of f.jelly) m.material = q === 'low' ? M.jellyLow : M.jellyHigh
    this.kindAt.x = 999
    this.resize()
  }
  /** Extra render-scale factor used by the automatic mode. */
  setPixelScale(s: number) { this.pixelScale = s; this.resize() }

  resize() {
    const w = innerWidth, h = innerHeight
    const cap = { high: 2, medium: 1.5, low: 1 }[this.quality]
    this.renderer.setPixelRatio(Math.max(0.6, Math.min(devicePixelRatio, cap) * this.pixelScale))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.fov = w < h ? 50 : 42
    this.camera.updateProjectionMatrix()
  }

  /** Remember positions before a simulation step so frames can be interpolated. */
  snapshot(sim: Sim) {
    const p = sim.player
    this.prev = { x: p.x, z: p.z, y: p.y, f: p.facing }
    for (const c of sim.creatures) { const a = this.actors.get(c.id); if (a) { a.px = c.x; a.pz = c.z; a.pf = c.facing } }
  }

  burst(x: number, y: number, z: number, n: number, colors: string[], speed = 3, size = 0.09, life = 0.6, gravity = 7) {
    for (let i = 0; i < n && this.particles.length < MAX_PARTICLES; i++) {
      const a = Math.random() * 6.283, e = Math.random()
      this.particles.push({ p: new Vector3(x, y, z), v: new Vector3(Math.cos(a) * speed * (0.4 + e * 0.6), speed * (0.4 + Math.random() * 0.8), Math.sin(a) * speed * (0.4 + e * 0.6)), life, max: life, size: size * (0.6 + Math.random() * 0.8), color: new Color(colors[i % colors.length]), gravity })
    }
  }
  shake(n: number) { if (this.shakeOn) this.shakeAmt = Math.min(0.35, this.shakeAmt + n) }

  handle(e: SimEvent, sim: Sim) {
    const p = sim.player, me = this.formFor(sim.progress.form)
    switch (e.type) {
      case 'swing': me.anim.once('attack', 0.42); break
      case 'gulp': this.shake(0.07); break
      case 'hit': {
        const c = sim.creatures.find(q => q.id === e.id), a = this.actors.get(e.id), h = c ? SPECIES[c.species].radius : 0.5
        this.burst(e.x, 0.3 + h * 0.6, e.z, e.poison ? 3 : 12, e.burn ? FIRE : e.poison ? ['#c46bff', '#d9ff4a'] : ['#ffffff', '#fff0a8', '#ffb35c'], e.poison ? 1.2 : 4.4, e.poison ? 0.07 : 0.1, 0.45, e.poison ? -1 : 8)
        if (!e.poison) this.shake(0.05)
        if (!e.poison && a && c && c.life === 'alive' && (c.mood === 'idle' || c.mood === 'wander' || c.mood === 'flee' || c.mood === 'pursue' || c.mood === 'recover') && c.species !== 'boar') a.anim.once('hurt')
        break
      }
      case 'hurt': this.hitFlash = 1; this.shake(e.amount / 90); if (!p.action) me.anim.once('hurt'); this.burst(p.x, 0.5, p.z, 6, ['#ff6a5a', '#7dffc4'], 2.6); break
      case 'consume': me.anim.once('consume'); this.burst(e.x, 0.4, e.z, 14, ['#7dffc4', '#ffe27a', '#ffffff'], 2.6, 0.1, 0.7, 2); break
      case 'evolve': for (const f of this.forms.values()) f.anim.stopShot(); me.anim.once('evolve'); this.burst(p.x, 0.6, p.z, 36, ['#7dffc4', '#ffe27a', '#8fd0ff', '#d59bff'], 4.4, 0.12, 1.1, 3); break
      case 'death': me.anim.once('death'); this.burst(p.x, 0.4, p.z, 18, ['#7dffc4', '#2fae88'], 3); break
      case 'respawn': for (const f of this.forms.values()) f.anim = new Anim(f.group, this.assets.get([...this.forms].find(([, v]) => v === f)![0])); this.prev = { x: p.x, z: p.z, y: 0, f: p.facing }; this.focus.set(p.x, 0, p.z); break
      case 'ability': { const s = ABILITIES[e.id][sim.form.tier] as any; me.anim.once(e.id, e.id === 'charge' ? s.distance / s.speed + 0.18 : e.id === 'leap' ? s.duration + 0.15 : e.id === 'flame' ? s.time + 0.2 : 0.5); break }
      case 'land': this.burst(e.x, 0.15, e.z, 16, waterAt(e.x, e.z) === 'land' ? ['#d9c79a', '#a8d86a'] : ['#c8f6ff', '#6fd0ff'], 3.4, 0.11); this.shake(0.06); break
      case 'venom-hit': this.burst(e.x, 0.5, e.z, 10, ['#c46bff', '#d9ff4a'], 2.4); break
      case 'stomp': this.burst(e.x, 0.1, e.z, 30, ['#c9a08a', '#8a5a5a', '#ffd0a0'], 6, 0.14, 0.7, 9); this.shake(0.2); break
      case 'boar-crash': { const b = sim.boar; if (b) this.burst(b.x, 0.8, b.z, 22, ['#ff5a6e', '#6a3a4a', '#ffffff'], 5, 0.13); this.shake(0.22); break }
      case 'elder-crash': this.burst(e.x, 0.8, e.z, 18, ['#c9b79a', '#ffffff', '#ffe27a'], 4.5, 0.12); this.shake(0.16); break
      case 'erupt': this.burst(e.x, 0.2, e.z, 26, FIRE, 6.5, 0.17, 0.7, 9); this.shake(0.12); break
      case 'volley': this.burst(e.x, 1, e.z, 8, ['#ffffff', '#b8c4ff'], 3, 0.08, 0.4, 1); break
      case 'brood': this.burst(e.x, 0.3, e.z, 24, ['#c46bff', '#ffffff'], 4.5, 0.11); this.shake(0.08); break
      case 'elder-eaten': this.burst(p.x, 0.8, p.z, 40, ['#ffe27a', '#ff8fc8', '#7dffc4'], 5.5, 0.13, 1.2, 4); this.shake(0.15); break
      case 'victory': this.burst(0, 1.5, MAP.arena.z, 40, ['#ffe27a', '#ff8fc8', '#7dffc4', '#8fd0ff'], 6, 0.13, 1.6, 4); break
    }
  }

  private actorFor(c: Creature) {
    let a = this.actors.get(c.id)
    if (a) return a
    a = this.pool.get(c.species)?.pop()
    const tint = SPECIES[c.species].tint
    if (a) { a.group.visible = true; a.anim = new Anim(a.group.children[0], this.assets.get(modelOf(c.species))) }
    else {
      const model = this.assets.get(modelOf(c.species)), root = clone(model.scene) as Group, group = new Group()
      for (const m of meshes(root)) { const n = (m.material as Material).name; m.material = tint ? M.tintedMaterial(n, tint) : M.creatureMaterial(n); m.castShadow = true }
      group.add(root)
      if (c.species === 'boar') this.addBrambles(group)
      this.scene.add(group)
      a = { id: 0, species: c.species, group, anim: new Anim(root, model), px: 0, pz: 0, pf: 0, f: 0, mood: '', dead: false, fade: 1, air: 0 }
    }
    Object.assign(a, { id: c.id, px: c.x, pz: c.z, pf: c.facing, f: c.facing, mood: '', dead: false, air: SPECIES[c.species].flies ?? 0 })
    a.group.scale.setScalar(1)
    a.anim.loop('idle')
    this.actors.set(c.id, a)
    return a
  }

  /** Thorn clusters round the boar, one pair per layer. */
  private addBrambles(group: Group) {
    const src = meshes(this.assets.get('environment').scene.getObjectByName('arena_thorn')!)
    for (let layer = 0; layer < 5; layer++) {
      const g = new Group()
      for (let i = 0; i < 2; i++) for (const s of src) {
        const an = ((layer + i * 5 + 0.5) / 10) * Math.PI * 2, m = new Mesh(s.geometry, M.palette)
        m.position.set(Math.sin(an) * 1.35, 0, Math.cos(an) * 1.35); m.rotation.y = an * 2.3; m.scale.setScalar(0.5); m.castShadow = true
        g.add(m)
      }
      group.add(g)
    }
  }

  private animate(a: Actor, c: Creature) {
    if (c.life === 'remains') { if (!a.dead) { a.dead = true; a.anim.once('death') } return }
    const slow = c.venom ? 1 - c.venom.slow : 1
    if (a.mood !== c.mood) {
      a.mood = c.mood
      if (c.species === 'boar') {
        if (c.mood === 'charge-windup') a.anim.once('windup', c.t)
        else if (c.mood === 'stomp-windup') a.anim.once('stomp', BOAR.stomp.windup / 0.69)
        else if (a.anim.playing === 'windup') a.anim.stopShot()
      } else if (SPECIES[c.species].elder) {
        if (c.species === 'broodmother' && (c.mood === 'windup' || c.mood === 'charge-windup')) a.anim.once('attack', c.t / 0.58)
      } else if (c.mood === 'windup') a.anim.once('attack', SPECIES[c.species].attack!.windup / (c.species === 'mantis' ? 0.6 : c.species === 'hornet' ? 0.54 : 0.58))
    }
    if (c.species === 'boar') {
      if (c.mood === 'charge') a.anim.loop('charge', 1.3)
      else if (c.mood === 'recover') a.anim.loop('recover')
      else a.anim.loop(c.moving ? 'move' : 'idle', 1.1)
    } else if (c.species === 'croaker') a.anim.loop(c.mood === 'leap' ? 'hop' : c.moving ? 'move' : 'idle', c.mood === 'leap' ? 0.7 : 1, 0.06)
    else if (SPECIES[c.species].elder) a.anim.loop(c.moving ? 'move' : 'idle', c.mood === 'charge' ? 2.6 : c.moving ? 1.1 : 0.8)
    else if (c.species === 'frog') a.anim.loop(c.hop ? 'hop' : 'idle', c.hop ? 1.1 : 1, 0.06)
    else a.anim.loop(c.moving ? 'move' : 'idle', c.moving ? (c.mood === 'wander' ? 1 : 1.9) * slow : 1)
  }

  update(sim: Sim, alpha: number, dt: number, frozen: boolean) {
    const p = sim.player, live = frozen ? 0 : dt
    M.U.time.value += dt
    // Player
    const jump = Math.hypot(p.x - this.prev.x, p.z - this.prev.z) > 3
    const x = jump ? p.x : this.prev.x + (p.x - this.prev.x) * alpha, z = jump ? p.z : this.prev.z + (p.z - this.prev.z) * alpha
    const flies = sim.form.flies, w = p.action?.kind === 'leap' || flies ? 'land' : p.water
    const sink = w === 'deep' ? -0.52 : w === 'shallow' ? -0.26 : 0
    this.yOff += (sink - this.yOff) * Math.min(1, dt * 8)
    const y = this.prev.y + (p.y - this.prev.y) * alpha + this.yOff + (w === 'deep' ? Math.sin(M.U.time.value * 2.6) * 0.05 : 0) + (this.lift += ((flies ? 0.42 + Math.sin(M.U.time.value * 3.4) * 0.08 : 0) - this.lift) * Math.min(1, dt * 6))
    this.shownFacing = mixAngle(this.shownFacing, mixAngle(this.prev.f, p.facing, alpha), Math.min(1, dt * 18))
    this.playerRoot.position.set(x, y, z)
    this.playerRoot.rotation.y = this.shownFacing
    const mine = this.formFor(sim.progress.form)
    for (const f of this.forms.values()) {
      const on = f === mine
      f.group.visible = on
      if (!on) continue
      if (p.inhaling) f.anim.cut('attack')
      f.anim.loop(p.inhaling ? 'inhale' : p.moving ? 'move' : 'idle', p.inhaling ? 1.2 : p.moving ? (w === 'land' ? 1.25 : 0.9) : 1, p.inhaling ? 0.07 : 0.15)
      f.anim.update(frozen && f.anim.playing !== 'evolve' ? 0 : dt)
    }
    this.inhaleFx(p.inhaling && !frozen, x, z, dt)
    // Creatures
    const seen = new Set<number>()
    for (const c of sim.creatures) {
      seen.add(c.id)
      // Models for distant wildlife are only made once they come into view.
      if (!this.actors.has(c.id) && Math.hypot(c.x - this.focus.x, c.z - this.focus.z) > VIEW_RADIUS) continue
      const a = this.actorFor(c)
      const cx = a.px + (c.x - a.px) * alpha, cz = a.pz + (c.z - a.pz) * alpha
      const near = Math.hypot(cx - this.focus.x, cz - this.focus.z) < VIEW_RADIUS
      a.group.visible = near
      if (!near) continue
      const water = waterAt(cx, cz), hopY = c.hop && c.species === 'frog' ? Math.sin((1 - c.hop / 0.45) * Math.PI) * 0.55 : c.leap && c.mood === 'leap' ? Math.sin(c.leap.t * Math.PI) * ELDER.leap.height : 0
      a.f = mixAngle(a.f, mixAngle(a.pf, c.facing, alpha), Math.min(1, dt * 16))
      const big = SPECIES[c.species].scale ?? 1, high = SPECIES[c.species].flies ?? 0
      // Fliers hover, sink when winded, and drop when caught or beaten.
      const goal = c.life !== 'alive' || sim.pulled(c) ? 0 : c.mood === 'recover' ? high * 0.25 : c.mood === 'lunge' ? 0.1 : high + Math.sin(M.U.time.value * 3 + c.id) * 0.12 * Math.min(1, high)
      if (high) a.air += (goal - a.air) * Math.min(1, dt * 9)
      a.group.position.set(cx, hopY + (high ? a.air : water === 'deep' ? -0.32 : water === 'shallow' ? -0.2 : 0), cz)
      a.group.rotation.y = a.f
      // Sucked prey stretches towards the mouth, spins and shrinks to fit.
      const pull = sim.pulled(c) ? Math.max(0, 1 - Math.max(0, Math.hypot(cx - x, cz - z) - 0.8) / 2.4) : 0
      const eaten = p.consuming?.id === c.id ? 1 - 0.55 * (p.consuming.t / BALANCE.consume.time) : 1
      const late = c.life === 'remains' && c.species !== 'boar' && !SPECIES[c.species].elder ? Math.min(1, (BALANCE.consume.remainsLife - c.deadFor) / 2) : 1
      const k = Math.max(0.01, eaten * late) * (1 - (big > 1 ? 0.85 : 0.68) * pull) * big
      a.group.scale.set(k, k, k * (1 + (sim.pulled(c) ? 0.35 : 0)))
      a.group.position.y += pull * 0.4
      a.group.rotation.set(0, sim.pulled(c) ? Math.atan2(cx - x, cz - z) + Math.sin(M.U.time.value * 22 + c.id) * 0.35 : a.f, sim.pulled(c) ? Math.sin(M.U.time.value * 17 + c.id) * 0.5 : 0)
      if (big > 1 && c.life === 'alive' && !sim.pulled(c)) {
        // Crouch and tremble before striking; sway and see stars while winded.
        const T = M.U.time.value
        if (c.mood === 'charge-windup' || c.mood === 'leap-windup' || c.mood === 'cast-windup') { a.group.scale.set(k * 1.12, k * 0.84, k * 0.92); a.group.position.x += Math.sin(T * 60) * 0.05 }
        if (c.mood === 'recover') { a.group.rotation.z = Math.sin(T * 5) * 0.12; if (live && Math.random() < 0.12) this.burst(cx, 1.7, cz, 1, ['#ffe27a'], 1.2, 0.11, 0.6, 1) }
      }
      if (c.species === 'boar') a.group.children.slice(1).forEach((g, i) => (g.visible = c.life === 'alive' && i < sim.brambles))
      this.animate(a, c)
      a.anim.update(live)
    }
    for (const [id, a] of this.actors) if (!seen.has(id)) {
      this.actors.delete(id)
      a.group.visible = false
      this.pool.set(a.species, [...(this.pool.get(a.species) ?? []), a])
    }
    this.decals(sim)
    this.powers(sim, x, z, live)
    this.air(live)
    this.drawParticles(live)
    this.moveCamera(x, z, dt)
    this.cullProps()
    this.renderer.render(this.scene, this.camera)
  }

  private decals(sim: Sim) {
    const p = sim.player, t = p.alive && !p.action ? sim.leapTarget() : null
    this.leap.visible = !!t && (sim.form.ability === 'leap' ? p.abilityCd : p.ability2Cd) < 0.31
    if (t) {
      this.leap.position.set(t.x, waterAt(t.x, t.z) === 'land' ? 0.07 : -0.05, t.z)
      const m = this.leap.material as MeshBasicMaterial
      m.color.set(t.ok ? '#c8f6ff' : '#ff5a4a')
      // Blocked spots shrink as well as redden.
      this.leap.scale.setScalar(t.ok ? 1 + Math.sin(M.U.time.value * 5) * 0.06 : 0.55)
      this.leap.children[0].visible = t.ok
    }
    const b = sim.fight, el = b && b.species !== 'boar' ? b : null, C = el && (el.species === 'cinderback' || el.species === 'broodmother') ? ELDER.charge[el.species] : null
    this.lane.visible = !!b && b.mood === 'charge-windup'
    this.stomp.visible = !!b && (b.mood === 'stomp-windup' || b.mood === 'leap-windup' || b.mood === 'leap')
    if (b && this.lane.visible) {
      const len = C ? C.distance : Math.min(BOAR.charge.maxDistance, Math.hypot(b.x - p.x, b.z - p.z) + BOAR.charge.overshoot)
      this.lane.position.set(b.x, 0.06, b.z)
      this.lane.rotation.y = b.facing
      this.lane.scale.set(SPECIES[b.species].radius * 2, 1, len)
      ;(this.lane.material as MeshBasicMaterial).opacity = b.t < (C ?? BOAR.charge).lock ? 0.78 : 0.5
    }
    if (b && b.leap && this.stomp.visible) { this.stomp.position.set(b.leap.to.x, 0.07, b.leap.to.z); this.stomp.scale.setScalar(ELDER.leap.radius * (b.mood === 'leap' ? 1 : 0.75)) }
    else if (b && this.stomp.visible) { this.stomp.position.set(b.x, 0.07, b.z); this.stomp.scale.setScalar(BOAR.stomp.radius * (1 - 0.25 * Math.max(0, b.t / BOAR.stomp.windup))) }
    const eat = p.consuming && sim.creatures.find(c => c.id === p.consuming!.id)
    this.eat.visible = !!eat
    if (eat) { this.eat.position.set(eat.x, 0.12, eat.z); this.eatFill.uniforms.t.value = p.consuming!.t / BALANCE.consume.time }
    for (const r of this.safeRings) (r.material as MeshBasicMaterial).opacity = 0.35 + 0.15 * Math.sin(M.U.time.value * 2)
    this.quakes.forEach((m, i) => {
      const e = sim.eruptions[i]
      m.visible = !!e
      if (e) { m.position.set(e.x, 0.07, e.z); m.children[1].scale.setScalar(Math.max(0.02, 1 - e.t / ELDER.erupt.fuse)) }
    })
    this.blades.forEach((m, i) => {
      const b = sim.blades[i]
      m.visible = !!b
      if (b) { m.position.set(b.x, 0.5, b.z); m.rotation.y = Math.atan2(b.dx, b.dz) + Math.PI; m.scale.setScalar(1.25) }
    })
    this.shots.forEach((m, i) => {
      const s = sim.projectiles[i]
      m.visible = !!s
      if (s) { m.position.set(s.x, 0.55, s.z); m.scale.setScalar((s.stage ? 1.45 : 1) * (1 + 0.12 * Math.sin(M.U.time.value * 30))); if (Math.random() < 0.4) this.burst(s.x, 0.5, s.z, 1, ['#c46bff', '#d9ff4a'], 0.6, 0.07, 0.4, 1) }
    })
  }

  /** Fire breath and tornadoes. */
  private powers(sim: Sim, x: number, z: number, dt: number) {
    const p = sim.player, f = sim.form, hex = f.infuse === 'venom'
    if (p.flame && dt) {
      const a = ABILITIES.flame[f.tier], round = a.halfCone > 3, y = 0.45 + this.lift
      for (let i = 0; i < (round ? 9 : 6) && this.particles.length < MAX_PARTICLES; i++) {
        const an = this.shownFacing + (Math.random() * 2 - 1) * a.halfCone * 0.9, life = 0.34 + Math.random() * 0.16, v = (a.range / life) * (0.65 + Math.random() * 0.4), c = hex ? HEX : FIRE
        this.particles.push({ p: new Vector3(x + Math.sin(an) * 0.6, y, z + Math.cos(an) * 0.6), v: new Vector3(Math.sin(an) * v, 0.5 + Math.random() * 1.2, Math.cos(an) * v), life, max: life, size: 0.16 + Math.random() * 0.2, color: new Color(c[Math.floor(Math.random() * 4)]), gravity: -1 })
      }
    }
    const tint = hex ? '#a85cff' : f.infuse === 'burn' ? '#ff7a1f' : '#cfe9ff'
    this.winds.forEach((m, i) => {
      const w = sim.tornados[i]
      m.visible = !!w
      if (!w) return
      const r = ABILITIES.gust[w.stage].radius
      m.position.set(w.x, 0, w.z)
      m.scale.set(r, 0.7 + 0.35 * r, r)
      ;((m.material as ShaderMaterial).uniforms.uColor.value as Color).set(tint)
      if (dt && Math.random() < 0.5) this.burst(w.x, 0.15, w.z, 1, f.infuse === 'burn' ? FIRE : hex ? ['#c46bff', '#d9ff4a'] : ['#ffffff', '#d8f08a'], 2.4, 0.08, 0.5, -3)
    })
  }

  /** Haze and drifting motes that give each region its own air. */
  private air(dt: number) {
    const near = (k: { x: number; z: number; r: number }) => Math.max(0, Math.min(1, (k.r + 9 - dist(this.focus, k)) / 12)), hot = Math.max(near(MAP.ember), near(MAP.dens.salamander)), high = Math.max(near(MAP.gale), near(MAP.dens.moth))
    SKY.copy(DAY).lerp(ASH, hot * 0.7).lerp(HIGH, high * 0.8)
    const k = Math.max(hot, high)
    for (this.mote += dt * 16 * k; this.mote > 1; this.mote--) {
      if (this.particles.length > MAX_PARTICLES * 0.6) { this.mote = 0; break }
      const at = new Vector3(this.focus.x + (Math.random() - 0.5) * 22, hot > high ? 0.1 : 0.6 + Math.random() * 3, this.focus.z + (Math.random() - 0.6) * 18)
      this.particles.push(hot > high ? { p: at, v: new Vector3((Math.random() - 0.5) * 0.8, 1 + Math.random(), (Math.random() - 0.5) * 0.8), life: 2.4, max: 2.4, size: 0.045, color: new Color(FIRE[Math.floor(Math.random() * 4)]), gravity: 0 }
        : { p: at, v: new Vector3(3.5 + Math.random() * 2, -0.2, 0.8), life: 2.2, max: 2.2, size: 0.05, color: new Color(Math.random() < 0.6 ? '#ffffff' : '#ffc84a'), gravity: 0 })
    }
  }

  private inhaleFx(on: boolean, x: number, z: number, dt: number) {
    this.suck += ((on ? 1 : 0) - this.suck) * Math.min(1, dt * (on ? 9 : 16))
    this.vortex.visible = this.suck > 0.03
    ;(this.vortex.material as ShaderMaterial).uniforms.uOn.value = this.suck
    this.vortex.scale.set(0.6 + 0.4 * this.suck, 0.5 + 0.3 * this.suck, 0.55 + 0.45 * this.suck)
    if (!on) return
    // Loose grass and dust rushing in.
    for (this.streak += dt * 34; this.streak > 1 && this.particles.length < MAX_PARTICLES - 10; this.streak--) {
      const a = this.shownFacing + (Math.random() - 0.5) * 1.15, d = 2 + Math.random() * 3.4
      this.particles.push({ p: new Vector3(x + Math.sin(a) * d, 0.1 + Math.random() * 0.9, z + Math.cos(a) * d), v: new Vector3(), life: 0.7, max: 0.7, size: 0.045 + Math.random() * 0.05, color: new Color(['#ffffff', '#c9f27a', '#8fe05a', '#e8fff6'][Math.floor(Math.random() * 4)]), gravity: 0, sucked: true })
    }
  }

  private drawParticles(dt: number) {
    const m = new Matrix4(), f = this.shownFacing, mouth = new Vector3(this.playerRoot.position.x + Math.sin(f) * 0.6, 0.42, this.playerRoot.position.z + Math.cos(f) * 0.6), to = new Vector3()
    this.particles = this.particles.filter(q => (q.life -= dt) > 0)
    this.particles.forEach((q, i) => {
      if (q.sucked) {
        to.copy(mouth).sub(q.p)
        const d = to.length()
        if (d < 0.25) q.life = 0
        // Swirl on the way in, faster as it nears the mouth.
        to.normalize().multiplyScalar(5 + 9 / (0.6 + d))
        q.v.set(to.x + to.z * 0.35, to.y, to.z - to.x * 0.35)
      }
      q.v.y -= q.gravity * dt
      q.p.addScaledVector(q.v, dt)
      if (q.p.y < 0.05) { q.p.y = 0.05; q.v.set(q.v.x * 0.6, 0, q.v.z * 0.6) }
      const s = q.size * Math.max(0, Math.min(1, (q.life / q.max) * 1.6))
      this.partMesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(q.p))
      this.partMesh.setColorAt(i, q.color)
    })
    this.partMesh.count = this.particles.length
    this.partMesh.instanceMatrix.needsUpdate = true
    if (this.partMesh.instanceColor) this.partMesh.instanceColor.needsUpdate = true
  }

  private moveCamera(x: number, z: number, dt: number) {
    const portrait = innerHeight > innerWidth, tx = this.lookAt?.x ?? x, tz = this.lookAt?.z ?? z
    const k = 1 - Math.exp(-dt * (this.lookAt ? 1.6 : 7))
    this.focus.x += (tx - this.focus.x) * k
    this.focus.z += (tz - this.focus.z) * k
    const d = portrait ? 16.5 : 15.5, pitch = 0.9
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 0.8)
    const sx = Math.sin(M.U.time.value * 61) * this.shakeAmt, sy = Math.sin(M.U.time.value * 47) * this.shakeAmt
    this.camera.position.set(this.focus.x + sx, Math.sin(pitch) * d + sy, this.focus.z + Math.cos(pitch) * d)
    this.camera.lookAt(this.focus.x + sx, 0.4 + sy, this.focus.z - 0.8)
    M.U.eye.value.copy(this.camera.position)
    M.U.focus.value.set(x, 0.5, z)
    // Snap the shadow frustum to texels so edges do not crawl.
    const g = 44 / 2048 * 8, lx = Math.round(this.focus.x / g) * g, lz = Math.round((this.focus.z - 3) / g) * g
    this.sun.target.position.set(lx, 0, lz)
    this.sun.position.set(lx + 14, 30, lz + 10)
    this.hitFlash = Math.max(0, this.hitFlash - dt * 3)
  }

  /** One draw per scenery piece: only instances near the camera are uploaded. */
  private cullProps() {
    if (this.kindAt.distanceToSquared(this.focus) < 4) return
    this.kindAt.copy(this.focus)
    const small = { high: 27, medium: 22, low: 16 }[this.quality]
    for (const k of this.kinds) {
      const kind = k.props[0].kind, r = LANDMARKS.has(kind) ? 1e3 : TINY.has(kind) ? small : VIEW_RADIUS
      const skip = this.quality === 'low' && (kind === 'grass' || kind === 'plume') ? 2 : 1
      let n = 0
      k.props.forEach((p, i) => {
        if (i % skip || Math.abs(p.x - this.focus.x) > r || Math.abs(p.z - (this.focus.z - 4)) > r) return
        for (const im of k.inst) im.setMatrixAt(n, k.mats[i])
        n++
      })
      for (const im of k.inst) { im.count = n; im.visible = n > 0; im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = n > 0 }
    }
  }

  /** World point to CSS pixels. */
  project(x: number, y: number, z: number) {
    const v = new Vector3(x, y, z).project(this.camera)
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, on: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 }
  }
}
