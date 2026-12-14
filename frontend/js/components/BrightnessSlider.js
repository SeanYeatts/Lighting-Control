import { el } from "../dom.js";

const DEFAULT_LEVEL = 100; // what it shows until it is given a level to show

/**
 * A horizontal slider for the brightness of a light, which is its level: 0 at the left to 100 at the right. It has
 * nothing to do with the colour chosen on the wheel; its track is only drawn from black to that colour (set with
 * setColor()), as a preview. It is a native range input, so it works from the keyboard and assistive tech too. To
 * the right of the slider is a readout of the level as a percentage. `element` is the row holding both.
 */
export class BrightnessSlider {
  /**
   * @param {object} callbacks
   * @param {(level: number) => void} callbacks.onInput  the user moved it, to a level from 0 to 100
   */
  constructor({ onInput }) {
    this.level = DEFAULT_LEVEL;
    this.input = el("input", {
      type: "range",
      class: "brightness-slider",
      min: "0",
      max: "100",
      step: "1",
      value: String(DEFAULT_LEVEL),
      "aria-label": "Brightness",
      on: {
        input: () => {
          this.level = Number(this.input.value);
          this.#showReadout();
          onInput(this.level);
        },
      },
    });
    // aria-hidden: the slider already tells assistive tech its value, so the readout would only say it twice
    this.readout = el("span", { class: "brightness-readout", "aria-hidden": "true" });
    this.#showReadout();
    this.element = el("div", { class: "brightness-control" }, this.input, this.readout);
  }

  #showReadout() {
    this.readout.textContent = `${this.level}%`;
  }

  /** Show a level (0-100) without calling onInput. Without a level to show (null, undefined, not a number) it is back at 100. */
  setLevel(level) {
    const known = Number.isFinite(level) ? level : DEFAULT_LEVEL;
    this.level = Math.round(Math.min(100, Math.max(0, known)));
    this.input.value = String(this.level);
    this.#showReadout();
  }

  /** Draw the track from black to `color` ("#rrggbb"). */
  setColor(color) {
    this.input.style.setProperty("--track", `linear-gradient(to right, #000, ${color})`);
  }
}
