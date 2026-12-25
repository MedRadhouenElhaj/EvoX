import { AnimationAction, AnimationMixer, LoopOnce, LoopRepeat, type Object3D } from 'three'
import type { Model } from './assets'

/** Crossfading clip player: one looping base clip plus one-shots that return to it. */
export class Anim {
  mixer: AnimationMixer
  private actions = new Map<string, AnimationAction>()
  private current: AnimationAction | null = null
  private base = ''
  private shot = ''
  constructor(root: Object3D, model: Model) {
    this.mixer = new AnimationMixer(root)
    for (const [n, c] of model.clips) this.actions.set(n, this.mixer.clipAction(c))
    this.mixer.addEventListener('finished', () => { if (this.shot && this.shot !== 'death') { this.shot = ''; const b = this.base; this.base = ''; this.loop(b) } })
  }
  private go(a: AnimationAction, fade: number) {
    if (this.current === a) { a.reset().play(); return }
    a.reset().setEffectiveWeight(1)
    if (this.current) a.crossFadeFrom(this.current, fade, false)
    a.play()
    this.current = a
  }
  loop(name: string, speed = 1, fade = 0.15) {
    const a = this.actions.get(name)
    if (!a) return
    if (!this.shot) a.timeScale = speed
    if (this.base === name) return
    this.base = name
    if (this.shot) return
    a.setLoop(LoopRepeat, Infinity)
    this.go(a, fade)
  }
  /** seconds stretches the clip so it lands with the rule that drives it. */
  once(name: string, seconds?: number, fade = 0.06) {
    const a = this.actions.get(name)
    if (!a || this.shot === 'death') return
    a.setLoop(LoopOnce, 1)
    a.clampWhenFinished = true
    a.timeScale = seconds ? a.getClip().duration / seconds : 1
    this.shot = name
    this.go(a, fade)
  }
  stopShot() { if (this.shot) { this.shot = ''; const b = this.base; this.base = ''; this.loop(b || 'idle') } }
  /** Drops one particular one-shot early, e.g. a bite that turns into an inhale. */
  cut(name: string) { if (this.shot === name) this.shot = this.base = '' }
  get playing() { return this.shot || this.base }
  update(dt: number) { this.mixer.update(dt) }
}
