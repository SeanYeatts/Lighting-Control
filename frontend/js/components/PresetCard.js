import { el } from "../dom.js";
import { PRESET_COLUMNS, PRESET_SLOTS } from "../config.js";
import { confirmDialog } from "./ConfirmDialog.js";
import { PresetTile } from "./PresetTile.js";

const isColor = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/**
 * A transparent card holding PRESET_SLOTS preset-colour tiles, in rows of PRESET_COLUMNS, filled left to right
 * and top to bottom:
 * saved colours first, then one "+" tile to save another, then empty slots. Erasing a
 * colour shifts every colour to its right one place left.
 *
 * The row shows only empty slots until setPresets() supplies the saved colours.
 */
export class PresetCard {
  /**
   * @param {object} handlers
   * @param {() => string} handlers.getColor  the colour to save when "+" is pressed
   * @param {(color: string) => void} [handlers.onApply]  a saved colour was pressed
   * @param {(presets: string[]) => void} [handlers.onChange]  the list of saved colours changed
   */
  constructor({ getColor, onApply = () => {}, onChange = () => {} }) {
    this.presets = null; // not loaded yet
    this.getColor = getColor;
    this.onApply = onApply;
    this.onChange = onChange;

    this.element = el("div", { class: "preset-card", style: `--columns: ${PRESET_COLUMNS}` });
    this.#render();
  }

  /** Show the saved colours ("#rrggbb"), in order; invalid entries are dropped. Does not call onChange. */
  setPresets(presets) {
    this.presets = presets.filter(isColor).slice(0, PRESET_SLOTS);
    this.#render();
  }

  #add() {
    this.presets.push(this.getColor());
    this.#changed();
  }

  /** Ask first: an erased preset can't be got back. */
  async #confirmErase(index) {
    const color = this.presets[index];
    const detail = el("div", { class: "confirm-dialog-swatch" }, el("span", { style: `background: ${color}` }), color.toUpperCase());
    if (!(await confirmDialog({ title: "Erase this preset?", message: "The color will be removed from the presets.", detail }))) return;
    const now = this.presets[index] === color ? index : this.presets.indexOf(color); // the row may have changed meanwhile
    if (now !== -1) this.#erase(now);
  }

  #erase(index) {
    this.presets.splice(index, 1); // everything to the right moves left
    this.#changed();
  }

  #changed() {
    this.onChange([...this.presets]);
    this.#render();
  }

  #render() {
    const tiles = [];
    const saved = this.presets ?? []; // while loading, no "+" tile either: nothing can be saved yet
    for (let i = 0; i < PRESET_SLOTS; i++) {
      if (i < saved.length) {
        const color = this.presets[i];
        tiles.push(
          new PresetTile({ kind: "color", color, onPress: () => this.onApply(color), onErase: () => this.#confirmErase(i) }),
        );
      } else if (this.presets && i === saved.length) {
        tiles.push(new PresetTile({ kind: "add", onPress: () => this.#add() }));
      } else {
        tiles.push(new PresetTile({ kind: "empty" }));
      }
    }
    this.element.replaceChildren(...tiles.map((t) => t.element));
  }
}
