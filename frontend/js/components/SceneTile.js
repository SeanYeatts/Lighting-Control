import { el } from "../dom.js";
import { PRESET_HOLD_MS } from "../config.js";

/**
 * One tile in the scenes grid, a wide, short rectangle: a saved scene, shown as its name. Press it to apply the scene
 * (see SceneCard); it has no state of its own, so it can be pressed again to apply it again. Hold it down for its
 * menu (edit or remove: see SceneCard).
 */
export class SceneTile {
  /**
   * @param {object} options
   * @param {string} options.name  the scene's name
   * @param {() => void} [options.onPress]  it was pressed (apply it)
   * @param {() => void} [options.onMenu]  the tile was held down (or the context-menu key was pressed): show its menu
   */
  constructor({ name, onPress = () => {}, onMenu = () => {} }) {
    this.element = el(
      "button",
      {
        type: "button",
        class: "scene-tile is-scene",
        style: `--hold: ${PRESET_HOLD_MS}ms`,
        "aria-label": `${name}. Hold for options.`,
        on: {
          pointerdown: (e) => this.#holdStart(e, onMenu),
          pointerup: () => this.#holdCancel(),
          pointerleave: () => this.#holdCancel(),
          pointercancel: () => this.#holdCancel(), // e.g. the finger started scrolling the page
          contextmenu: (e) => e.preventDefault(), // no long-press menu on Android/desktop
          click: () => {
            if (this.held) return; // not after a hold
            this.#ripple();
            onPress();
          },
          keydown: (e) => {
            if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
              e.preventDefault();
              onMenu();
            }
          },
        },
      },
      el("span", { class: "scene-tile-label" }, name),
    );
  }

  /**
   * Show the scene being applied: a blue fill that spreads outward from the middle of the tile until it has covered
   * it, and fades back to the tile's own colour. It is a circle big enough to reach the corners, and removes itself
   * when its animation ends (see scene-tile.css).
   */
  #ripple() {
    const tile = this.element;
    const rect = tile.getBoundingClientRect();
    const x = rect.width / 2;
    const y = rect.height / 2;
    const reach = Math.hypot(x, y); // from the middle to a corner
    const ripple = el("span", { class: "scene-tile-ripple", "aria-hidden": "true", style: `left: ${x}px; top: ${y}px; --size: ${2 * reach}px` });
    ripple.addEventListener("animationend", () => ripple.remove());
    tile.prepend(ripple);
  }

  #holdStart(e, onMenu) {
    if (e.button > 0) return;
    this.held = false;
    this.element.classList.add("is-pressing"); // the tile shrinks over the hold time as a cue
    this.timer = setTimeout(() => {
      this.held = true;
      this.#holdCancel(); // the menu is about to cover the tile, which then never sees the finger lift
      onMenu();
    }, PRESET_HOLD_MS);
  }

  #holdCancel() {
    clearTimeout(this.timer);
    this.element.classList.remove("is-pressing");
  }
}
