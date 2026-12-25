import { AnimationClip, Group, Mesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import manifest from '../data/assets.json'

export type ModelId = keyof typeof manifest.models
export interface Model { scene: Group; clips: Map<string, AnimationClip> }
export const MODEL_IDS = Object.keys(manifest.models) as ModelId[]

/** Loads every model in the manifest. Already loaded models are kept, so a retry only fetches what failed. */
export class Assets {
  models = new Map<ModelId, Model>()
  private loader = new GLTFLoader()

  /** Every creature and the scenery, plus the forms asked for. Other forms arrive in the background. */
  async load(progress: (share: number) => void, forms: ModelId[]) {
    const ids = MODEL_IDS.filter(id => manifest.models[id].kind !== 'player' || forms.includes(id)), failed: string[] = []
    let done = 0
    await Promise.all(ids.map(async id => { if (!(await this.fetch(id))) failed.push(id); progress(++done / ids.length) }))
    return failed
  }
  private busy = new Map<ModelId, Promise<boolean>>()
  /** Loads one model once. A failed load can be tried again. */
  fetch(id: ModelId): Promise<boolean> {
    if (this.models.has(id)) return Promise.resolve(true)
    let job = this.busy.get(id)
    if (!job) { job = this.read(id).finally(() => this.busy.delete(id)); this.busy.set(id, job) }
    return job
  }
  /** Quietly collects the remaining forms, one at a time. */
  async rest() { for (const id of MODEL_IDS) await this.fetch(id) }
  private async read(id: ModelId) {
    const def = manifest.models[id]
    try {
      const g = await this.loader.loadAsync(import.meta.env.BASE_URL + def.file)
      const clips = new Map(g.animations.map(a => [a.name, a]))
      const need = [...(def.kind === 'player' ? manifest.playerClips : []), ...def.clips], missing = need.filter(c => !clips.has(c))
      if (missing.length) throw new Error(`${id} lacks ${missing.join(', ')}`)
      this.models.set(id, { scene: g.scene, clips })
      return true
    } catch (e) { console.warn('Asset failed', id, e); return false }
  }
  get(id: ModelId) { return this.models.get(id)! }
}
export const meshes = (o: Object3D) => { const out: Mesh[] = []; o.traverse(c => { if ((c as Mesh).isMesh) out.push(c as Mesh) }); return out }
