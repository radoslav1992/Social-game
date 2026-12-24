import { $ } from './dom';

/** Longest stretch of work before the browser gets a chance to draw. */
const SLICE = 30;

/** Resolves once the browser has drawn. A hidden tab never draws, so it carries on at once. */
const painted = (): Promise<void> => new Promise((done) => {
  if (document.hidden) done();
  else requestAnimationFrame(() => setTimeout(done));
});

/** Drives the loading screen in index.html. One block is laid for each share of the work done. */
export class Loader {
  private el = $(document, '#loader');
  private bar = $(this.el, '[role=progressbar]');
  private blocks = [...this.bar.querySelectorAll('i')];
  private steps: number;
  private at = 0;
  private drawn = performance.now();

  constructor(steps: number) { this.steps = steps; }

  /** Marks one step as finished, and pauses for a redraw if the last one was a while ago. */
  async step(): Promise<void> {
    const share = Math.min(1, ++this.at / this.steps);
    this.blocks.forEach((b, i) => b.classList.toggle('set', i < Math.round(share * this.blocks.length)));
    this.bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    if (performance.now() - this.drawn < SLICE) return;
    await painted();
    this.drawn = performance.now();
  }
  /** Call after the game has started: waits for its first frame, then fades out. */
  async finish(): Promise<void> {
    await painted();
    this.el.classList.add('done');
    setTimeout(() => this.el.remove(), 300);
  }
}
