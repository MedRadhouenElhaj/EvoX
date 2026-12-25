import type { Input } from '../sim/sim'

type ButtonId = 'attack' | 'ability' | 'ability2'
const KEYS: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }

/** iOS turns a held finger into text selection, a magnifier or a callout unless touchstart is cancelled. Pointer events still fire. */
const noDefaults = (el: HTMLElement) => el.addEventListener('touchstart', e => e.preventDefault(), { passive: false })

/** Collects held controls from keyboard, mouse and any number of touches. */
export class Controls {
  private keys = new Set<string>()
  private mouseAttack = false
  /** pointerId -> held touch button */
  private buttons = new Map<number, { el: HTMLElement; id: ButtonId }>()
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null
  /** Short taps must survive until the next simulation step. */
  private tapped = { attack: false, ability: false, ability2: false }
  enabled = false
  onAny = () => {}
  onKey = (_code: string) => {}
  onTouch = () => {}

  constructor(canvas: HTMLCanvasElement) {
    addEventListener('keydown', e => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      this.onKey(e.code)
      if (!this.enabled) return
      this.onAny()
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      this.keys.add(e.code)
      if (e.code === 'Space') this.tapped.attack = true
      if (e.code === 'KeyE') this.tapped.ability = true
      if (e.code === 'KeyR') this.tapped.ability2 = true
    })
    addEventListener('keyup', e => this.keys.delete(e.code))
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') this.onTouch()
      if (!this.enabled) return
      this.onAny()
      if (e.pointerType === 'mouse' && e.button === 0) { this.mouseAttack = true; this.tapped.attack = true }
    })
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse') this.mouseAttack = false })
    noDefaults(canvas)
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    // Safari can still zoom or scroll on multi-touch without this.
    document.addEventListener('gesturestart', e => e.preventDefault())
    addEventListener('blur', () => this.clear())
    addEventListener('orientationchange', () => this.clear())
    document.addEventListener('visibilitychange', () => this.clear())
  }

  bindStick(zone: HTMLElement, base: HTMLElement, knob: HTMLElement) {
    noDefaults(zone)
    const R = 52
    const draw = () => {
      const s = this.stick
      base.classList.toggle('on', !!s)
      if (s) { const r = zone.getBoundingClientRect(); base.style.left = `${s.x - r.left}px`; base.style.top = `${s.y - r.top}px`; base.style.bottom = 'auto' }
      else base.removeAttribute('style')
      knob.style.transform = s ? `translate(${s.dx * R}px, ${s.dy * R}px)` : ''
    }
    this.drawStick = draw
    zone.addEventListener('pointerdown', e => {
      this.onTouch()
      if (!this.enabled || this.stick) return
      this.onAny()
      zone.setPointerCapture(e.pointerId)
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }
      draw()
    })
    zone.addEventListener('pointermove', e => {
      const s = this.stick
      if (!s || s.id !== e.pointerId) return
      const dx = (e.clientX - s.x) / R, dy = (e.clientY - s.y) / R, d = Math.max(1, Math.hypot(dx, dy))
      s.dx = dx / d; s.dy = dy / d
      draw()
    })
    const end = (e: PointerEvent) => { if (this.stick?.id === e.pointerId) { this.stick = null; draw() } }
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(t, end)
  }
  private drawStick = () => {}

  bindButton(el: HTMLElement, id: ButtonId) {
    noDefaults(el)
    el.addEventListener('pointerdown', e => {
      if (!this.enabled) return
      e.preventDefault()
      this.onAny()
      el.setPointerCapture(e.pointerId)
      this.buttons.set(e.pointerId, { el, id })
      this.tapped[id] = true
      el.classList.add('held')
    })
    const end = (e: PointerEvent) => { this.buttons.delete(e.pointerId); if (![...this.buttons.values()].some(b => b.el === el)) el.classList.remove('held') }
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, end)
  }

  clear() {
    this.keys.clear()
    this.mouseAttack = false
    for (const b of this.buttons.values()) b.el.classList.remove('held')
    this.buttons.clear()
    this.stick = null
    this.tapped = { attack: false, ability: false, ability2: false }
    this.drawStick()
  }

  read(): Input {
    let x = this.stick?.dx ?? 0, z = this.stick?.dy ?? 0
    for (const k of this.keys) { const d = KEYS[k]; if (d) { x += d[0]; z += d[1] } }
    const l = Math.hypot(x, z)
    if (l > 1) { x /= l; z /= l }
    const held = (id: string) => [...this.buttons.values()].some(b => b.id === id)
    return { x, z, attack: this.mouseAttack || this.keys.has('Space') || held('attack') || this.tapped.attack, ability: this.keys.has('KeyE') || held('ability') || this.tapped.ability, ability2: this.keys.has('KeyR') || held('ability2') || this.tapped.ability2 }
  }
  /** Call after a step has seen the input. */
  consumed() { this.tapped.attack = this.tapped.ability = this.tapped.ability2 = false }
  get idle() { const i = this.read(); return !i.x && !i.z && !i.attack && !i.ability && !i.ability2 }
}
