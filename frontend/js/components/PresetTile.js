import { el, svg } from "../dom.js";
import { ICONS } from "../icons.js";
import { PRESET_HOLD_MS } from "../config.js";

/**
 * One slot in the preset row. Three kinds:
 *   "empty"  an unused slot (dark grey); not interactive
 *   "add"    the next slot to fill (grey with a "+", full size); press it to save a colour
 *   "color"  a saved colour; press it to apply it, hold it down to erase it
 */
export class PresetTile {
  /**
   * @param {object} options
   * @param {"empty" | "add" | "color"} options.kind
   * @param {string} [options.color]        "#rrggbb", for kind "color"
   * @param {() => void} [options.onPress]  "add": save a colour. "color": apply it.
   * @param {() => void} [options.onErase]  "color": the tile was held down (or Delete was pressed)
   */
  constructor({ kind, color, onPress = () => {}, onErase = () => {} }) {
    if (kind === "empty") {
      this.element = el("div", { class: "preset-tile is-empty", "aria-hidden": "true" });
    } else if (kind === "add") {
      this.element = el(
        "button",
        {
          type: "button",
          class: "preset-tile is-add",
          "aria-label": "Save the wheel's colour as a preset",
          on: { click: onPress },
        },
        svg(ICONS.plus),
      );
    } else {
      this.element = el("button", {
        type: "button",
        class: "preset-tile is-color",
        style: `--color: ${color}; --hold: ${PRESET_HOLD_MS}ms`,
        "aria-label": `Apply preset colour ${color}. Hold to erase.`,
        on: {
          pointerdown: (e) => this.#holdStart(e, onErase),
          pointerup: () => this.#holdCancel(),
          pointerleave: () => this.#holdCancel(),
          pointercancel: () => this.#holdCancel(), // e.g. the finger started scrolling the page
          contextmenu: (e) => e.preventDefault(), // no long-press menu on Android/desktop
          click: () => { if (!this.erased) onPress(); }, // not after a hold
          keydown: (e) => { if (e.key === "Delete" || e.key === "Backspace") onErase(); },
        },
      });
    }
  }

  #holdStart(e, onErase) {
    if (e.button > 0) return;
    this.erased = false;
    this.element.classList.add("is-pressing"); // the tile shrinks over the hold time as a cue
    this.timer = setTimeout(() => {
      this.erased = true;
      this.#holdCancel(); // a dialog is about to cover the tile, which then never sees the finger lift
      onErase();
    }, PRESET_HOLD_MS);
  }

  #holdCancel() {
    clearTimeout(this.timer);
    this.element.classList.remove("is-pressing");
  }
}
