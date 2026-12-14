import { el } from "../dom.js";

const SMOOTHING = 0.08; // seconds for the fill to close ~63% of the gap; smaller = snappier, larger = lazier
const SNAP_WITHIN = 0.05; // percent; stop animating once this close to the target
const MIN_VISIBLE = 0.5; // percent; a fill thinner than this (about a pixel on a phone tile) is not drawn at all

/**
 * A vertical level bar with no background of its own: only the fill is drawn,
 * rising from the bottom of whatever positioned element it is placed in.
 * Decorative; the level is announced by the owner (see DeviceTile).
 *
 * An empty bar draws nothing. (A zero-height or sub-pixel fill can still show up as a hairline
 * once the browser snaps it to whole pixels, so below MIN_VISIBLE the fill is hidden outright.)
 *
 * set() changes the target level at once; the drawn fill then lerps toward it
 * every animation frame, so the bar glides after the user's finger: each frame it covers a fixed fraction of
 * what is left, so it is quick when the gap is big and eases out as it closes, however often the target moves.
 * The fill is as tall as the bar and is scaled from its bottom edge (a transform), not resized, so a frame costs
 * no layout or repaint: it is only composited, which keeps a large jump smooth.
 */
export class LevelBar {
  /**
   * @param {number} level   0-100, percent of the height to fill
   * @param {string} color   any CSS colour for the fill
   */
  constructor(level, color) {
    this.color = color;
    this.target = clamp(level);
    this.shown = this.target; // what is currently drawn; starts in place, no animation
    this.lastFrame = 0;
    this.frame = null;

    this.fill = el("div", { class: "level-bar-fill" });
    this.element = el("div", { class: "level-bar", "aria-hidden": "true" }, this.fill);
    this.fill.style.setProperty("--color", color);
    this.#draw();
  }

  set(level, color = this.color) {
    if (color !== this.color) {
      this.color = color;
      this.fill.style.setProperty("--color", color);
    }
    this.target = clamp(level);
    if (reducedMotion.matches) {
      this.shown = this.target;
      this.#draw();
    } else if (this.shown === this.target) {
      return; // already drawn at this level: nothing to animate (a frame would only redraw the same thing)
    } else if (this.frame === null) {
      this.lastFrame = performance.now();
      this.frame = requestAnimationFrame((t) => this.#step(t));
    }
  }

  #step(now) {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.1); // cap so a stalled tab doesn't jump
    this.lastFrame = now;

    // Lerp: move a fraction of the remaining distance. The fraction is derived from
    // the elapsed time so the feel is the same at 60Hz and 120Hz.
    const t = 1 - Math.exp(-dt / SMOOTHING);
    this.shown += (this.target - this.shown) * t;
    if (Math.abs(this.target - this.shown) < SNAP_WITHIN) this.shown = this.target;
    this.#draw();

    this.frame = this.shown === this.target ? null : requestAnimationFrame((n) => this.#step(n));
  }

  #draw() {
    this.fill.hidden = this.shown < MIN_VISIBLE;
    this.fill.style.transform = `scaleY(${this.shown / 100})`;
  }
}

const clamp = (level) => Math.min(100, Math.max(0, level));
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)"); // one live query, not a new one on every change of level
