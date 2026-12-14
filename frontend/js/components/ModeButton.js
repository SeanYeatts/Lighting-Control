import { el } from "../dom.js";

/**
 * A small circular latching button, one of a group where exactly one is active (a radio).
 * Its face is drawn by CSS from `data-mode`, so it previews what it switches to.
 */
export class ModeButton {
  /**
   * @param {object} mode
   * @param {string} mode.id     also picks the face in mode-button.css
   * @param {string} mode.label  accessible name
   * @param {() => void} onSelect  called when pressed
   */
  constructor({ id, label }, onSelect) {
    this.id = id;
    this.element = el("button", {
      type: "button",
      class: "mode-button",
      role: "radio",
      "aria-checked": "false",
      "aria-label": label,
      "data-mode": id,
      on: { click: onSelect },
    });
  }

  setActive(active) {
    this.element.setAttribute("aria-checked", String(active));
  }
}
