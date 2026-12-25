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

  async load(progress: (share: number) => void) {
    const failed: string[] = []
    await Promise.all(MODEL_IDS.filter(id => !this.models.has(id)).map(async id => {
      const def = manifest.models[id]
      try {
        const g = await this.loader.loadAsync(import.meta.env.BASE_URL + def.file)
        const clips = new Map(g.animations.map(a => [a.name, a]))
        const need = [...(def.kind === 'player' ? manifest.playerClips : []), ...def.clips]
        const missing = need.filter(c => !clips.has(c))
        if (missing.length) throw new Error(`${id} lacks ${missing.join(', ')}`)
        this.models.set(id, { scene: g.scene, clips })
      } catch (e) {
        console.warn('Asset failed', id, e)
        failed.push(id)
      }
      progress(this.models.size / MODEL_IDS.length)
    }))
    return failed
  }
  get(id: ModelId) { return this.models.get(id)! }
}
export const meshes = (o: Object3D) => { const out: Mesh[] = []; o.traverse(c => { if ((c as Mesh).isMesh) out.push(c as Mesh) }); return out }
