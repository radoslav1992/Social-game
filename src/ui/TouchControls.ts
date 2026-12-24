import type { Engine } from '../game/Engine';
import { html } from './dom';

const REACH = 46;

/** Floating joystick: it appears under the thumb. Quick taps fall through to the board. */
export class TouchControls {
  readonly el: HTMLElement;
  private engine: Engine;
  private base: HTMLElement;
  private knob: HTMLElement;
  private id = -1;
  private ox = 0;
  private oy = 0;
  private t0 = 0;
  private moved = false;
  active = false;

  constructor(engine: Engine) {
    this.engine = engine;
    this.el = html('<div class="joy-zone absolute bottom-0 left-0 pointer-events-auto" style="touch-action:none" hidden></div>');
    this.base = html('<div class="joy-base absolute size-[116px] pointer-events-none"></div>');
    this.knob = html('<div class="joy-knob absolute size-[52px] pointer-events-none"></div>');
    this.el.append(this.base, this.knob);
    this.el.addEventListener('pointerdown', (e) => this.down(e));
    this.el.addEventListener('pointermove', (e) => this.move(e));
    this.el.addEventListener('pointerup', (e) => this.up(e));
    this.el.addEventListener('pointercancel', () => this.release());
    addEventListener('blur', () => this.release());
    engine.events.on('resize', () => this.layout());
  }
  show(on: boolean): void {
    this.el.hidden = !on;
    this.layout();
    this.release();
  }
  private layout(): void {
    const portrait = innerHeight > innerWidth;
    this.el.style.width = portrait ? '55%' : '34%';
    this.el.style.height = portrait ? '200px' : '72%';
    if (this.id < 0) this.rest();
  }
  private put(bx: number, by: number, kx: number, ky: number): void {
    const h = this.el.clientHeight;
    this.base.style.transform = `translate(${bx - 58}px, ${by - 58}px)`;
    this.knob.style.transform = `translate(${kx - 26}px, ${ky - 26}px)`;
    this.base.style.opacity = this.knob.style.opacity = this.active || h === 0 ? '1' : '0.75';
  }
  private rest(): void {
    const y = this.el.clientHeight - 82;
    this.put(80, y, 80, y);
  }
  private local(e: PointerEvent): [number, number] {
    const r = this.el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  private down(e: PointerEvent): void {
    if (this.id >= 0) return;
    e.preventDefault();
    this.id = e.pointerId;
    this.el.setPointerCapture(e.pointerId);
    [this.ox, this.oy] = this.local(e);
    this.t0 = performance.now();
    this.moved = false;
    this.active = true;
    this.put(this.ox, this.oy, this.ox, this.oy);
  }
  private move(e: PointerEvent): void {
    if (e.pointerId !== this.id) return;
    const [x, y] = this.local(e);
    let [dx, dy] = [x - this.ox, y - this.oy];
    const d = Math.hypot(dx, dy);
    if (d > 9) this.moved = true;
    if (d > REACH) { dx *= REACH / d; dy *= REACH / d; }
    this.put(this.ox, this.oy, this.ox + dx, this.oy + dy);
    const dead = d < 7;
    this.engine.input.x = dead ? 0 : dx / REACH;
    this.engine.input.y = dead ? 0 : -dy / REACH;
  }
  private up(e: PointerEvent): void {
    if (e.pointerId !== this.id) return;
    const tap = !this.moved && performance.now() - this.t0 < 300;
    this.release();
    if (tap) this.engine.tap(e.clientX, e.clientY);
  }
  private release(): void {
    if (this.active) this.engine.input.x = this.engine.input.y = 0;
    this.id = -1;
    this.active = false;
    this.rest();
  }
}
