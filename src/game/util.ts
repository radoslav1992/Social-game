export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** The shorter way round from one heading to another. */
export const angleGap = (from: number, to: number): number => ((((to - from) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
export const turn = (from: number, to: number, t: number): number => from + angleGap(from, to) * t;
/** Overshooting 0 to 1 ease for bouncy pop-ins. */
export function backOut(t: number): number {
  if (t >= 1) return 1;
  const c = 2.2;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}
export const ease = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export interface XZ { x: number; z: number }
export const dist2 = (a: XZ, b: XZ): number => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

export class Emitter<Events extends Record<string, unknown[]>> {
  private map: { [K in keyof Events]?: ((...args: Events[K]) => void)[] } = {};
  on<K extends keyof Events>(name: K, fn: (...args: Events[K]) => void): void {
    (this.map[name] ??= []).push(fn);
  }
  emit<K extends keyof Events>(name: K, ...args: Events[K]): void {
    this.map[name]?.forEach((fn) => fn(...args));
  }
}
