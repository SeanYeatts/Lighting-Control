import { el } from "../dom.js";
import { deviceIcon } from "../icons.js";
import { LEVEL_STEP, LEVEL_FINE_STEP, TILE_EXPAND_HOLD_MS, TILE_EXPANDED_IDLE_MS, TILE_MOMENTUM_DECAY_MS, TILE_MOMENTUM_MIN_SPEED } from "../config.js";
import { inkOver } from "../ink.js";
import { LevelBar } from "./LevelBar.js";
import { MaskedLabel } from "./MaskedLabel.js";

const DRAG_SLOP = 8; // px a finger may move before it is no longer a tap or a hold
const CLICK_GRACE_MS = 200; // a click this soon after a touch that was already used (see touchUsedAt) is not a tap to select
const VELOCITY_WINDOW_MS = 100; // only the last this-much of a swipe counts towards its speed
const STALE_MS = 60; // a finger that has been still this long before lifting is not flicking
const EXPAND_MS = 250; // how long the tile takes to grow to full screen and shrink back (keep in step with device-tile.css)

/**
 * One lighting device, shown as a tile: a level bar filling the tile in the light's colour, with
 * the icon and name centred on top. Every touch goes through one set of listeners on the tile
 * (see #pointerDown and #click), anywhere on it, and means one of four things:
 *
 *  - Tap: toggles the device's selection (the owner decides what that means, see onSelect and
 *    setSelected). It also works from the keyboard, on the button. A tap never sets the level.
 *  - Vertical swipe, on a selected tile: adjusts the level live, to the height of the finger
 *    (bottom edge 0%, top edge 100%). A horizontal swipe is left to the browser and changes nothing.
 *  - Press and hold (TILE_EXPAND_HOLD_MS), on a selected tile: expands it for fine control, below.
 *  - Arrow keys, on the focused slider: step the level.
 *
 * The level can only be changed on a selected tile, so with a tile that isn't selected the only
 * thing a touch can do is select it. An unreachable tile does nothing.
 *
 * Expanded: the tile grows to fill the screen down to the nav bar, the icon and name give way to
 * the level as a big number (no percent sign), and the level moves in steps of LEVEL_FINE_STEP
 * instead of LEVEL_STEP. Drag up or down to adjust, relative to where the finger was when the
 * touch began (the whole height of the area is 100 levels), so the level doesn't jump. A swipe
 * released while still moving carries on with momentum, further the faster it was (see
 * TILE_MOMENTUM_DECAY_MS). The tile stays expanded after the finger lifts and shrinks back once
 * nothing has touched it for TILE_EXPANDED_IDLE_MS (counted from when the level stops moving).
 * Touching it again carries on adjusting (and stops any momentum); a tap that changes nothing
 * shrinks it back at once.
 *
 * With `adjustable: false` the level cannot be changed at all: the bar still shows the level and
 * colour, but it is purely decorative, and touching the tile only selects or deselects it.
 *
 * The icon and name are drawn by MaskedLabel, which can put a mask behind them to keep the bar from
 * running right up to the label (switched off for now: see masked-label.css; this tile sets its colours
 * and size in device-tile.css). The icon, name and the big number shown when the tile is expanded share
 * one ink, white or the palette's dark (--screen), whichever contrasts better with the light's colour.
 * Only the colour matters, not how far up the tile the fill reaches.
 */
export class DeviceTile {
  /**
   * @param {{ id: string, name: string, level: number, color: string, icon?: string, reachable?: boolean }} device  level is 0-100; icon names an entry in icons.js (none: the null icon)
   * @param {object} [handlers]
   * @param {(deviceId: string, level: number) => void} [handlers.onLevelChange]  the user changed the level
   * @param {(deviceId: string) => void} [handlers.onSelect]  the user asked to select or deselect the device
   * @param {boolean} [handlers.adjustable]  false: the level can't be changed by the user, only shown (default true)
   */
  constructor(device, { onLevelChange = () => {}, onSelect = () => {}, adjustable = true } = {}) {
    this.deviceId = device.id;
    this.name = device.name;
    this.adjustable = adjustable;
    this.onLevelChange = onLevelChange;
    this.onSelect = onSelect;
    this.level = device.level;
    this.color = device.color;
    // A tile can look or act inactive for two separate reasons; #applyState() combines them.
    this.reachable = device.reachable !== false; // can the device be communicated with?
    this.selecting = false; // selection mode (setSelecting): off, every tile works on its own
    this.selected = false; // set by the owner (setSelected); only matters in selection mode
    this.levelEnabled = false; // the result: whether the level can actually be changed (see #applyState)

    this.pointer = null; // the touch in progress, if one is being tracked (see #pointerDown)
    this.expanded = false;
    this.momentum = null;
    this.touchUsedAt = -Infinity; // when the last touch that was already used (a drag or a hold) ended

    // Start the bar at the level it will actually show (empty for an unreachable device), so a tile
    // never glides from its stored level to what it shows when it first appears.
    this.levelBar = new LevelBar(this.#shownLevel(), device.color);

    // The level surface: covers the whole tile, under the button.
    this.slider = el("div", { class: "device-tile-level" }, this.levelBar.element);
    if (adjustable) {
      for (const [name, value] of Object.entries({ role: "slider", "aria-orientation": "vertical", "aria-valuemin": "0", "aria-valuemax": "100" })) {
        this.slider.setAttribute(name, value);
      }
      this.slider.addEventListener("keydown", (e) => this.#keyDown(e));
    } else {
      this.slider.setAttribute("aria-hidden", "true"); // purely decorative
    }

    // The icon and name. A button for keyboard and assistive tech; for touch it is just part of the
    // tile, which handles every touch (see #click).
    this.label = new MaskedLabel({ icon: deviceIcon(device.icon, this.reachable), text: device.name }).element;
    this.label.classList.add("device-tile-label");
    this.button = el(
      "button",
      { type: "button", class: "device-tile-button", "aria-pressed": "false" },
      // The icon and name, together, so they fade together (see .device-tile-label in device-tile.css).
      this.label,
    );

    // The level as a big number (no percent sign). A separate element from the button, so the two
    // labels can be styled and faded independently; it only shows while the tile is expanded (see
    // .is-value in device-tile.css). Not for assistive tech: the slider announces the level.
    this.valueLabel = el("span", { class: "device-tile-value", "aria-hidden": "true" });

    // The circular checkbox in the top-left corner, drawn like the Devices list's (see device-item.css): checked
    // when the tile is selected. Only a picture: the button says "pressed" to assistive tech.
    this.check = el("span", { class: "device-tile-check", "aria-hidden": "true" });

    this.element = el(
      "div",
      {
        class: "device-tile",
        on: {
          pointerdown: (e) => this.#pointerDown(e),
          pointermove: (e) => this.#pointerMove(e),
          pointerup: (e) => this.#pointerUp(e),
          pointercancel: (e) => this.#release(e),
          touchmove: (e) => this.#touchMove(e),
          contextmenu: (e) => e.preventDefault(), // a long press must not open the browser's menu
          click: (e) => this.#click(e),
        },
      },
      this.slider,
      this.button,
      this.check,
      this.valueLabel,
    );

    // The palette colours can only be read once the tile is in the page, so pick the ink
    // when it first gets laid out (and on each colour change, see setColor). Then stop watching: the ink
    // doesn't depend on size, and while the tile expands or shrinks the observer would otherwise fire on every
    // frame of the animation, reading computed styles each time.
    const inkObserver = new ResizeObserver(() => {
      if (this.#updateInk()) inkObserver.disconnect();
    });
    inkObserver.observe(this.element);
    this.#render();
    this.#applyState();
  }

  // --- State, set by the owner ---

  /**
   * Set the level (0-100, snapped to the nearest `step`) and tell the owner. No-op if it did not change.
   * The step is LEVEL_STEP, or LEVEL_FINE_STEP while the tile is expanded; pass 1 to take a level as it is.
   */
  setLevel(level, step = this.expanded ? LEVEL_FINE_STEP : LEVEL_STEP) {
    const next = Math.round(Math.min(100, Math.max(0, level)) / step) * step;
    if (next === this.level) return;
    this.level = next;
    this.#render();
    this.onLevelChange(this.deviceId, next);
  }

  /** Change the light's colour ("#rrggbb"); the level bar redraws in it. */
  setColor(color) {
    this.color = color;
    this.levelBar.set(this.#shownLevel(), color);
    this.#updateInk();
  }

  /**
   * Show whether communication with the device can be established. When it can't, the tile is faded
   * and shrunken, with an empty bar (the device's level is kept, just not shown), and it ignores touch.
   */
  setReachable(reachable) {
    this.reachable = reachable;
    this.#applyState();
  }

  /**
   * Turn selection mode on or off. Off (the default), the tile is active on its own if the device can be reached: its
   * level can be changed, independently of the others, and there is no checkbox. On, the tile has a checkbox, a tap
   * selects or deselects it, and only a selected tile's level can be changed (see setSelected).
   */
  setSelecting(selecting) {
    this.selecting = selecting;
    this.#applyState();
  }

  /**
   * In selection mode, mark the device as selected or not. A selected tile has a checked checkbox and its level
   * can be changed; an unselected one has an empty checkbox and a touch on it only selects it.
   */
  setSelected(selected) {
    this.selected = selected;
    this.#applyState();
  }

  /** Bring the tile in line with its selection and reachability. */
  #applyState() {
    this.element.classList.toggle("is-dimmed", !this.reachable);
    this.element.classList.toggle("is-selecting", this.selecting);
    this.element.classList.toggle("is-selected", this.selected);
    if (this.selecting) this.button.setAttribute("aria-pressed", String(this.selected));
    else this.button.removeAttribute("aria-pressed");
    this.button.disabled = !this.reachable;
    this.levelBar.set(this.#shownLevel(), this.color);

    this.levelEnabled = this.adjustable && this.reachable && (!this.selecting || this.selected);
    this.slider.classList.toggle("is-disabled", !this.levelEnabled);
    if (this.adjustable) {
      this.slider.setAttribute("aria-disabled", String(!this.levelEnabled));
      this.slider.tabIndex = this.levelEnabled ? 0 : -1;
      this.slider.setAttribute("aria-label", this.reachable ? this.name : `${this.name} (not reachable)`);
    }
    if (!this.levelEnabled) this.#endPress(); // drop any touch that was in progress
  }

  /** The fill to draw: the level, or nothing when the device can't be reached. */
  #shownLevel() {
    return this.reachable ? this.level : 0;
  }

  #render() {
    this.levelBar.set(this.#shownLevel(), this.levelBar.color);
    this.valueLabel.textContent = this.level;
    if (!this.adjustable) return;
    this.slider.setAttribute("aria-valuenow", this.level);
    this.slider.setAttribute("aria-valuetext", `${this.level}%`);
  }

  /**
   * Pick white or the palette's dark for the icon, name and number, whichever reads better over the light's colour.
   * Returns false if the tile isn't in the page yet (the palette can't be read), true once the ink is set.
   */
  #updateInk() {
    if (!this.element.isConnected) return false;
    const ink = inkOver(this.color, this.element);
    this.button.style.color = ink; // the icon and name follow it
    this.valueLabel.style.color = ink;
    this.element.style.setProperty("--tile-ink", ink); // and the 50% ticks (see device-tile.css)
    return true;
  }

  // --- Input ---

  // A touch is a tap, a vertical drag or a hold, and is only known to be one once it is clear it is
  // not the start of a horizontal scroll. Nothing is applied on touch-down: a drag starts after
  // DRAG_SLOP px of mostly vertical movement, a hold expands the tile, and anything else is a tap,
  // which ends as a click (see #click). If the browser takes the gesture over for scrolling it sends
  // pointercancel and the level is left alone. A touch that can't change the level (selection mode, and the tile
  // is unselected) is not tracked at all: it can only be a tap.
  #pointerDown(e) {
    if (e.button > 0 || !this.levelEnabled) return; // primary button / touch / pen only
    this.#releasePress();
    if (this.expanded) {
      // Already expanded: any touch adjusts finely from here (there is no tap-to-jump), and the
      // tile stays up for as long as the finger is down.
      clearTimeout(this.idleTimer);
      const wasCoasting = this.#stopMomentum(); // a touch that catches the level in flight just stops it; it is not a tap to dismiss
      this.pointer = this.#newPointer(e, { held: true, tap: !wasCoasting });
      this.slider.setPointerCapture(e.pointerId);
      return;
    }
    this.pointer = this.#newPointer(e, { held: false });
    this.holdTimer = setTimeout(() => this.#expand(), TILE_EXPAND_HOLD_MS);
  }

  /**
   * The record of the touch being tracked. `held`: the tile is expanded and this touch adjusts it
   * finely (also set when a hold expands the tile). `dragging`: a drag of the small tile has begun.
   * `tap`/`moved`: an expanded tile is dismissed by a touch
   * that begins as a tap and changes nothing. `samples`: recent levels, for the swipe's speed.
   */
  #newPointer(e, extra) {
    return {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      dragging: false, tap: false, moved: false, samples: [], startLevel: this.level,
      ...extra,
    };
  }

  #pointerMove(e) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    if (p.held) {
      this.#expandedMove(p, e);
      return;
    }
    if (!p.dragging) {
      const dx = Math.abs(e.clientX - p.x);
      const dy = Math.abs(e.clientY - p.y);
      if (Math.hypot(dx, dy) > DRAG_SLOP) clearTimeout(this.holdTimer); // moved: not a hold
      if (dy < DRAG_SLOP || dy < dx) return;
      p.dragging = true;
      p.rect = this.slider.getBoundingClientRect(); // measured once: reading it on every move, after the level's changes to the page, would force a layout each time
      this.slider.setPointerCapture(e.pointerId); // keep receiving moves if the finger leaves the tile
    }
    this.setLevel(this.#levelAt(e, p.rect));
  }

  /** Level for a pointer event: 0% at the tile's bottom edge, 100% at its top edge. */
  #levelAt(e, { top, height }) {
    return ((top + height - e.clientY) / height) * 100;
  }

  #pointerUp(e) {
    const p = this.pointer;
    if (!p || e.pointerId !== p.id) return;
    this.#release(e);
    // A drag or a touch on the expanded tile was used here. Anything else was a tap, left for #click.
    if (!p.held && !p.dragging) return;
    this.touchUsedAt = e.timeStamp;

    if (p.tap && !p.moved) {
      this.#collapse(); // a touch on the expanded tile that changed nothing dismisses it
    } else if (this.expanded) {
      this.#startMomentum(this.#swipeSpeed(p, e.timeStamp));
    }
  }

  /** A click, from any input (a tap, or the keyboard): in selection mode, toggle selection, unless the touch that produced it was already used. */
  #click(e) {
    if (!this.selecting || !this.reachable || e.timeStamp - this.touchUsedAt < CLICK_GRACE_MS) return;
    this.onSelect(this.deviceId);
  }

  /** While the tile is expanded and a finger is down on it, stop the browser scrolling the page under the swipe. */
  #touchMove(e) {
    if (this.expanded && this.pointer?.held) e.preventDefault();
  }

  #keyDown(e) {
    const step = { ArrowUp: LEVEL_STEP, ArrowRight: LEVEL_STEP, ArrowDown: -LEVEL_STEP, ArrowLeft: -LEVEL_STEP }[e.key];
    if (step === undefined || !this.levelEnabled) return;
    e.preventDefault();
    this.setLevel(this.level + step);
  }

  /** Stop tracking the touch that ended (or was taken over by the browser). An expanded tile waits for more touches. */
  #release(e) {
    if (this.pointer?.id === e.pointerId) {
      this.#releasePress();
      if (this.expanded) this.#armIdleTimer();
    }
    if (this.slider.hasPointerCapture(e.pointerId)) this.slider.releasePointerCapture(e.pointerId);
  }

  /** Forget the touch in progress (and stop waiting for it to become a hold). An expanded tile stays expanded. */
  #releasePress() {
    clearTimeout(this.holdTimer);
    this.pointer = null;
  }

  /** Forget the touch in progress and shrink the tile back if it was expanded, at once. */
  #endPress() {
    this.#releasePress();
    this.#collapse();
  }

  // --- Expanded: fine control ---

  /**
   * Grow the tile to fill the content area, over everything in it (the nav bar sits outside it,
   * so stays visible and usable). The tile is taken out of the flow with position: fixed, so an
   * empty placeholder keeps its place in the layout. It is set to its current position and size
   * first, then moved to the full area, so the change animates.
   */
  #expand() {
    const p = this.pointer;
    if (!p || this.expanded || !this.element.isConnected) return;
    const from = this.element.getBoundingClientRect();
    if (this.placeholder?.isConnected) {
      clearTimeout(this.collapseTimer); // grabbed again while still shrinking back: keep its place and start from where it is
    } else {
      this.placeholder = el("div", { class: "device-tile-placeholder" });
      this.placeholder.style.width = `${from.width}px`;
      this.placeholder.style.height = `${from.height}px`;
      this.element.before(this.placeholder);
    }

    this.expanded = true;
    Object.assign(p, { held: true, samples: [], startLevel: this.level });
    this.slider.setPointerCapture(p.id); // keep the touch (or mouse) even though the tile moves under it
    this.#place(from);
    this.element.classList.add("is-expanded", "is-value");
    this.#render(); // fill in the number
    this.element.offsetWidth; // let the start position register, so the next change animates
    this.#fit();
    window.addEventListener("resize", this.#fit);
  }

  /** Put the tile back in its place in the layout (animated), and drop the big number. */
  #collapse() {
    clearTimeout(this.idleTimer);
    this.#stopMomentum();
    if (!this.expanded) return;
    this.expanded = false;
    this.element.classList.remove("is-value"); // the percentage fades out and the icon label fades back in while the tile shrinks
    window.removeEventListener("resize", this.#fit);
    this.#place(this.placeholder.getBoundingClientRect());
    this.collapseTimer = setTimeout(() => {
      this.placeholder.remove();
      this.element.classList.remove("is-expanded");
      this.element.removeAttribute("style");
    }, EXPAND_MS + 50);
  }

  /** Cover the tile's expanded bounds: from the very top of the screen (under the status bar or notch) down to the nav bar. */
  #fit = () => {
    if (!this.element.isConnected) return this.#collapse();
    const { left, width, bottom } = (this.element.closest(".view") ?? document.documentElement).getBoundingClientRect();
    this.expandedHeight = bottom;
    this.#place({ top: 0, left, width, height: bottom });
  };

  #place({ top, left, width, height }) {
    Object.assign(this.element.style, { top: `${top}px`, left: `${left}px`, width: `${width}px`, height: `${height}px` });
  }

  /**
   * Move the level by how far the finger has travelled since the touch began, so it doesn't jump
   * to wherever the finger happens to be. The whole height of the area is 100 levels.
   */
  #expandedMove(p, e) {
    const before = this.level;
    const raw = p.startLevel + ((p.y - e.clientY) / this.expandedHeight) * 100;
    this.setLevel(raw);
    p.samples.push({ t: e.timeStamp, level: raw }); // for the speed of the swipe, see #swipeSpeed
    while (e.timeStamp - p.samples[0].t > VELOCITY_WINDOW_MS) p.samples.shift();
    if (this.level !== before || Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_SLOP) p.moved = true;
  }

  /** Start the wait after which an expanded tile that nothing is touching shrinks back. */
  #armIdleTimer() {
    this.idleTimer = setTimeout(() => this.#collapse(), TILE_EXPANDED_IDLE_MS);
  }

  /** How fast the finger was moving the level when it lifted, in levels per second (up is positive). */
  #swipeSpeed(p, now) {
    const recent = p.samples.filter((s) => now - s.t < VELOCITY_WINDOW_MS);
    if (recent.length < 2 || now - recent.at(-1).t > STALE_MS) return 0; // not enough movement, or it had stopped
    const [first, last] = [recent[0], recent.at(-1)];
    return ((last.level - first.level) / (last.t - first.t)) * 1000;
  }

  /** Keep the level moving at `speed` (levels/second), slowing to a stop; running out of range stops it at once. */
  #startMomentum(speed) {
    if (!TILE_MOMENTUM_DECAY_MS || Math.abs(speed) < TILE_MOMENTUM_MIN_SPEED) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    clearTimeout(this.idleTimer); // the wait to shrink back starts once the level has stopped
    const m = { speed, position: this.level, last: performance.now(), frame: null };
    this.momentum = m;
    const step = (now) => {
      const dt = Math.min((now - m.last) / 1000, 0.05);
      m.last = now;
      m.position += m.speed * dt;
      m.speed *= Math.exp((-dt * 1000) / TILE_MOMENTUM_DECAY_MS);
      this.setLevel(m.position);
      if (Math.abs(m.speed) < TILE_MOMENTUM_MIN_SPEED || m.position <= 0 || m.position >= 100) {
        this.momentum = null;
        this.#armIdleTimer();
      } else {
        m.frame = requestAnimationFrame(step);
      }
    };
    m.frame = requestAnimationFrame(step);
  }

  /** Stop any momentum in progress. Returns whether there was some. */
  #stopMomentum() {
    if (!this.momentum) return false;
    cancelAnimationFrame(this.momentum.frame);
    this.momentum = null;
    return true;
  }
}
