import { el, svg } from "../dom.js";
import { ICONS } from "../icons.js";
import { temperatureWheelGradient } from "../temperature.js";
import { rgbWheelGradient, rgbWheelHues } from "../color.js";
import { ColorWheel } from "./ColorWheel.js";
import { ModeButton } from "./ModeButton.js";
import { BrightnessSlider } from "./BrightnessSlider.js";
import { getViewState, setViewState } from "../viewState.js";

const NO_COLOR = "#ffffff"; // pip at the exact centre of the wheel

// The wheels' gradients are the same every time, and building them means hundreds of colour calculations, so
// they are built once, the first time a card is made, and shared by every card after that.
let wheelStyle = null;
const wheelStyles = () =>
  (wheelStyle ??= `--rgb-wheel: ${rgbWheelGradient()}; --rgb-hues: ${rgbWheelHues()}; --temperature-wheel: ${temperatureWheelGradient()}`);
const MODES = [
  { id: "rgb", label: "RGB" },
  { id: "temperature", label: "Temperature" },
];

/**
 * A transparent card holding a ColorWheel, below it a row of pips: a pair of buttons that switch the wheel between RGB
 * and Temperature, a thin separator, and a button with a reverse clock for the recent colours. Pressing that turns it
 * into a back arrow and opens two pips beside it, sliding out to the right: the last colour picked in RGB mode and the
 * last picked in Temperature mode (an empty ring until there is one). Pressing a pip goes to that mode and puts the
 * colour back (reporting it as a pick); pressing the back arrow folds them away again. The whole row stays centred in
 * the card as it opens and closes. Below the row is a BrightnessSlider. The two are separate: the wheel chooses the
 * colour (hue and saturation, or temperature: the "#rrggbb" it reports, which is what a preset saves), and the slider
 * the brightness, which is a device's level and never changes the colour. The card does not know what it controls:
 * whoever uses it shows a colour with setTarget() and a level with setLevel(), and hears the user's with onChange and
 * onLevelChange. Anything given to append() (the presets) goes below those, in the same card. The parts are spread
 * evenly down the room the card is given, with equal space above, between and below them.
 */
export class ColorCard {
  /**
   * @param {(color: string) => void} [onChange]  called with "#rrggbb" as the user picks a colour
   * @param {(level: number) => void} [onLevelChange]  called with the level, 0-100, as the user moves the brightness slider
   * @param {object} [options]
   * @param {string} [options.stateKey]  a name for this card (unique in the app): its mode, its recent colours and whether they are
   *   open are then kept for the session, so the card comes back as it was left (see viewState.js). Default: not kept.
   */
  constructor(onChange, onLevelChange = () => {}, { stateKey = null } = {}) {
    this.onChange = onChange;
    this.stateKey = stateKey;
    this.last = { rgb: null, temperature: null }; // the last colour picked in each mode ("#rrggbb")
    this.wheel = new ColorWheel((color) => {
      this.#remember(color);
      this.brightness.setColor(color);
      onChange(color);
    });
    this.brightness = new BrightnessSlider({ onInput: onLevelChange });
    this.buttons = MODES.map((mode) => new ModeButton(mode, () => this.#setMode(mode.id)));
    this.element = el(
      "div",
      {
        class: "color-card",
        // Colours for the two wheels and their buttons; each pair reads its variable.
        style: wheelStyles(),
      },
      this.wheel.element,
      el(
        "div",
        { class: "color-modes" },
        el("div", { class: "color-mode-buttons", role: "radiogroup", "aria-label": "Colour mode" }, this.buttons.map((b) => b.element)),
        el("span", { class: "color-modes-separator", role: "separator", "aria-orientation": "vertical" }),
        this.#recentRow(),
      ),
      this.brightness.element,
    );
    this.#restore();
    this.setTarget(null);
  }

  /** Put the card back as it was left earlier in the session (before the colour of the device it controls is shown). */
  #restore() {
    const saved = (this.stateKey && getViewState(this.stateKey)) || {};
    for (const { id } of MODES) if (typeof saved.last?.[id] === "string") this.#showLast(id, saved.last[id]);
    this.#setMode(MODES.some((m) => m.id === saved.mode) ? saved.mode : "rgb");
    if (saved.recentOpen) this.#setRecentOpen(true);
    this.#save(); // (the steps above saved it part way, before the recent colours were opened)
  }

  /** Keep how the card looks, for #restore. */
  #save() {
    if (this.stateKey) setViewState(this.stateKey, { mode: this.wheel.mode, last: this.last, recentOpen: this.recent.getAttribute("data-open") === "true" });
  }

  /** Put more in the card, below the buttons: the row of presets. */
  append(...nodes) {
    this.element.append(...nodes);
  }

  /** The colour the wheel currently shows ("#rrggbb"). */
  get color() {
    return this.wheel.color;
  }

  /**
   * Show the colour of the device the wheel controls ("#rrggbb"). With null (no device
   * selected) the pip returns to the centre, white.
   */
  setTarget(color) {
    this.wheel.setColor(color ?? NO_COLOR);
    this.brightness.setColor(this.wheel.color);
  }

  /** The level the slider shows, 0-100. */
  get level() {
    return this.brightness.level;
  }

  /** Show the level of the device the card controls, 0-100, on the slider (it does not call onLevelChange). */
  setLevel(level) {
    this.brightness.setLevel(level);
  }

  /** Take `color` as a pick made some way other than on the wheel (a preset): show it, and count it as the last of its mode. */
  choose(color) {
    this.setTarget(color);
    this.#remember(color);
  }

  /** The recent-colours control: the reverse clock button and, folded away beside it, the two pips. */
  #recentRow() {
    this.toggle = el(
      "button",
      {
        type: "button",
        class: "color-recent-toggle",
        "aria-label": "Recent colours",
        "aria-expanded": "false",
        on: { click: () => { this.#setRecentOpen(this.recent.getAttribute("data-open") !== "true"); this.#save(); } },
      },
      // Two icons on top of each other, one faded out: the clock turns into the arrow (see color-card.css).
      el("span", { class: "color-recent-icon is-history" }, svg(ICONS.history)),
      el("span", { class: "color-recent-icon is-back" }, svg(ICONS.back)),
    );
    this.pips = {};
    const pipButtons = MODES.map(({ id, label }) => {
      const pip = el("button", {
        type: "button",
        class: "color-recent-pip",
        "aria-label": `Last ${label} colour: none yet`,
        disabled: true,
        on: { click: () => this.#useLast(id) },
      });
      this.pips[id] = pip;
      return pip;
    });
    // The pips take no room (see color-card.css), so opening them is only a fade and a slide; the row slides to stay centred.
    this.pipsBox = el("div", { class: "color-recent-pips", inert: true }, pipButtons);
    this.recent = el("div", { class: "color-recent", "data-open": "false" }, this.toggle, this.pipsBox);
    return this.recent;
  }

  #setRecentOpen(open) {
    this.recent.setAttribute("data-open", String(open));
    this.recent.closest(".color-modes")?.setAttribute("data-recent-open", String(open)); // the row, which slides to stay centred
    this.toggle.setAttribute("aria-expanded", String(open));
    this.toggle.setAttribute("aria-label", open ? "Hide recent colours" : "Recent colours");
    this.pipsBox.inert = !open; // folded away: out of the tab order and hidden from assistive tech
  }

  /** Note `color` as the last one picked in the wheel's current mode, and show it on that mode's pip. */
  #remember(color) {
    this.#showLast(this.wheel.mode, color);
    this.#save();
  }

  /** Make `color` the last one picked in `mode`, shown on that mode's pip. */
  #showLast(mode, color) {
    this.last[mode] = color;
    const pip = this.pips[mode];
    pip.style.setProperty("--color", color);
    pip.disabled = false;
    pip.setAttribute("aria-label", `Last ${MODES.find((m) => m.id === mode).label} colour ${color.toUpperCase()}`);
  }

  /** A pip was pressed: go to its mode and put its colour back, reporting it as a pick. */
  #useLast(mode) {
    const color = this.last[mode];
    if (!color) return;
    this.#setMode(mode);
    this.wheel.setColor(color);
    this.brightness.setColor(color);
    this.onChange(color);
  }

  #setMode(id) {
    this.wheel.setMode(id);
    for (const button of this.buttons) button.setActive(button.id === id);
    this.#save();
  }
}
