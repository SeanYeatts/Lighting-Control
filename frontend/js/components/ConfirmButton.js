import { el } from "../dom.js";

const ARMED_MS = 3000; // how long the button waits for the second tap before standing down

/**
 * A button for something hard to undo: the first tap only arms it (its label changes), and a
 * second tap within a few seconds does the action. Disabled while the action runs.
 */
export class ConfirmButton {
  /**
   * @param {object} options
   * @param {string} options.label         shown normally
   * @param {string} options.confirmLabel  shown after the first tap
   * @param {() => Promise<void> | void} options.onConfirm  the action; it should handle its own errors
   */
  constructor({ label, confirmLabel, onConfirm }) {
    this.label = label;
    this.confirmLabel = confirmLabel;
    this.onConfirm = onConfirm;
    this.armed = false;
    this.element = el("button", { type: "button", class: "confirm-button", on: { click: () => this.#press() } }, label);
  }

  async #press() {
    if (!this.armed) {
      this.#setArmed(true);
      this.timer = setTimeout(() => this.#setArmed(false), ARMED_MS);
      return;
    }
    clearTimeout(this.timer);
    this.#setArmed(false);
    this.element.disabled = true;
    try {
      await this.onConfirm();
    } finally {
      this.element.disabled = false;
    }
  }

  #setArmed(armed) {
    this.armed = armed;
    this.element.textContent = armed ? this.confirmLabel : this.label;
    this.element.classList.toggle("is-armed", armed);
  }
}
