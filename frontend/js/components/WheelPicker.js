import { el } from "../dom.js";

const SETTLE_MS = 100; // how long the wheel must be still before the value it stopped on counts
const LOOP_COPIES = 5; // a looping wheel repeats its values this many times (odd), and starts in the middle copy

/**
 * A vertical carousel for picking one of a list of values, like the wheels of the iOS clock app:
 * the values scroll under a highlighted band in the middle, snap into place, and the one in the
 * band is the pick. Flick, drag, tap a value to bring it to the band, or use the arrow keys.
 * With `loop` the values go round and round (hours, minutes); without it the list has two ends.
 *
 * The wheel's size (item height, rows shown) is set in wheel-picker.css.
 */
export class WheelPicker {
  /**
   * @param {object} options
   * @param {string} options.label  accessible name
   * @param {{ value: *, text: string }[]} options.values  in order, top to bottom
   * @param {*} options.selected  the `value` to start on
   * @param {boolean} [options.loop]  go round and round (default false)
   * @param {(value: *) => void} [options.onChange]  the wheel stopped on a different value
   */
  constructor({ label, values, selected, loop = false, onChange = () => {} }) {
    this.values = values;
    this.count = values.length;
    this.copies = loop ? LOOP_COPIES : 1;
    this.onChange = onChange;
    this.index = Math.max(0, values.findIndex((v) => v.value === selected)); // within one copy of the values

    // The scrolling list; one item per value (times the copies, for a looping wheel).
    this.items = Array.from({ length: this.count * this.copies }, (_, k) =>
      el("div", { class: "wheel-item", on: { click: () => this.#scrollTo(k, true) } }, values[k % this.count].text),
    );
    this.scroller = el("div", { class: "wheel-scroll", "aria-hidden": "true", on: { scroll: () => this.#scrolled() } }, this.items);

    // The scroller is a mouse and touch surface only; the wheel itself is the one thing for the
    // keyboard and assistive tech, which see a spin button.
    this.element = el(
      "div",
      { class: "wheel", role: "spinbutton", tabindex: "0", "aria-label": label, on: { keydown: (e) => this.#keyDown(e) } },
      el("div", { class: "wheel-band", "aria-hidden": "true" }),
      this.scroller,
    );

    // Scroll positions can only be set once the wheel has been laid out, which happens when it is
    // first put in the page.
    const observer = new ResizeObserver(() => {
      if (!this.#itemHeight()) return;
      observer.disconnect();
      this.#scrollTo(this.#home(), false);
    });
    observer.observe(this.scroller);
    this.#render();
  }

  /** The value the wheel is on. */
  get value() {
    return this.values[this.index].value;
  }

  /** The item (among all the copies) that shows the selected value, in the middle copy for a looping wheel. */
  #home() {
    return Math.floor(this.copies / 2) * this.count + this.index;
  }

  #itemHeight() {
    return this.items[0].offsetHeight;
  }

  /** Bring item number `k` to the band. */
  #scrollTo(k, smooth) {
    const top = Math.min(Math.max(k, 0), this.items.length - 1) * this.#itemHeight();
    this.scroller.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
  }

  /** The item in the band now. */
  #itemAtBand() {
    return Math.round(this.scroller.scrollTop / this.#itemHeight());
  }

  // The scroll position is the only truth: every scroll event restarts a short wait, and once the
  // wheel has been still the value it stopped on is the pick.
  #scrolled() {
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.#settle(), SETTLE_MS);
  }

  #settle() {
    if (!this.#itemHeight()) return;
    const k = this.#itemAtBand();
    const index = ((k % this.count) + this.count) % this.count;
    // A looping wheel that has strayed out of its middle copies is moved back to the same value there.
    if (this.copies > 1 && (k < this.count || k >= this.count * (this.copies - 1))) {
      this.#scrollTo(Math.floor(this.copies / 2) * this.count + index, false);
    }
    if (index === this.index) return;
    this.index = index;
    this.#render();
    this.onChange(this.value);
  }

  #render() {
    this.items.forEach((item, k) => item.classList.toggle("is-selected", k % this.count === this.index));
    this.element.setAttribute("aria-valuetext", this.values[this.index].text);
  }

  #keyDown(e) {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    this.#scrollTo(this.#itemAtBand() + step, true);
  }
}
