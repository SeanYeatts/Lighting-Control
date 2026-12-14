import { el } from "../dom.js";

/**
 * A pill-shaped on/off switch: a round knob in a pill that is green when on. Latching, and it
 * is only changed by pressing it (or by setChecked()).
 */
export class ToggleSwitch {
  /**
   * @param {object} options
   * @param {string} options.label  accessible name
   * @param {boolean} [options.checked]  start on (default off)
   * @param {(checked: boolean) => void} [options.onChange]  the user switched it
   */
  constructor({ label, checked = false, onChange = () => {} }) {
    this.element = el("button", {
      type: "button",
      class: "toggle-switch",
      role: "switch",
      "aria-label": label,
      on: {
        click: () => {
          this.setChecked(!this.checked);
          onChange(this.checked);
        },
      },
    }, el("span", { class: "toggle-switch-knob" }));
    this.setChecked(checked);
  }

  /** Switch it on or off, without calling onChange. */
  setChecked(checked) {
    this.checked = checked;
    this.element.setAttribute("aria-checked", String(checked));
  }
}
