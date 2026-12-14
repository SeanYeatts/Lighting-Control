import { el } from "../dom.js";
import { hexToHsv, hsvToHex, saturationAtRadius, radiusForSaturation } from "../color.js";
import { temperatureColor, hexToKelvin, fractionForKelvin, kelvinForFraction } from "../temperature.js";

const MAX_MATCH_DISTANCE = 50; // a colour further than this (RGB distance) from any temperature has no pip

/**
 * A circular colour picker with two modes (see setMode):
 *
 *  "rgb"          hue runs around the wheel (red at the top, clockwise), saturation grows from
 *                 white in the centre to full colour at the rim. Brightness is not part of the
 *                 wheel (the device tile's level bar handles that), so colours are full value.
 *  "temperature"  a vertical scale, warm at the top to cool at the bottom (see temperature.js),
 *                 clipped to the circle. Only height decides the colour, but the pip follows the
 *                 finger anywhere inside the circle, as it does in RGB mode.
 *
 * Touch or drag anywhere on the wheel to pick. Pointer-only for now. Either way it reports
 * "#rrggbb", so the mode only changes how a colour is chosen, never what a device stores.
 */
export class ColorWheel {
  /** @param {(color: string) => void} [onChange]  called with "#rrggbb" as the user picks */
  constructor(onChange = () => {}) {
    this.onChange = onChange;
    this.mode = "rgb";
    this.marker = el("div", { class: "color-wheel-marker" });
    this.marker.hidden = true; // until there is a colour to show
    this.element = el(
      "div",
      {
        class: "color-wheel",
        on: {
          pointerdown: (e) => this.#dragStart(e),
          pointermove: (e) => this.#dragMove(e),
          pointerup: (e) => this.#dragEnd(e),
          pointercancel: (e) => this.#dragEnd(e),
        },
      },
      this.marker,
    );
  }

  /** Switch between "rgb" and "temperature". The colour is unchanged; only the wheel and pip are redrawn. */
  setMode(mode) {
    this.mode = mode;
    this.element.classList.toggle("is-temperature", mode === "temperature");
    if (this.color) this.setColor(this.color);
  }

  /** Show `color` ("#rrggbb") on the wheel without notifying onChange. */
  setColor(color) {
    if (this.mode === "temperature") {
      const { kelvin, distance } = hexToKelvin(color);
      if (distance > MAX_MATCH_DISTANCE) {
        // Not a white-light temperature (a saturated colour, say), so there is nowhere honest to put the pip.
        this.color = color;
        this.marker.hidden = true;
      } else {
        this.#placeTemperature(this.temperatureX ?? 50, fractionForKelvin(kelvin) * 100, color);
      }
    } else {
      const { h, s } = hexToHsv(color);
      this.#place(h, radiusForSaturation(s), color);
    }
  }

  /** RGB mode: put the pip at angle `h` (degrees clockwise from the top), `r` of the way from the centre to the rim. */
  #place(h, r, color) {
    const a = (h * Math.PI) / 180;
    this.#placeAt(50 + 50 * r * Math.sin(a), 50 - 50 * r * Math.cos(a), color);
  }

  /**
   * Temperature mode: put the pip at `x`, `y` (percent of the wheel's width and height). Height alone
   * sets the colour, so `x` is only kept inside the circle at that height, and remembered for next time.
   */
  #placeTemperature(x, y, color) {
    const half = Math.sqrt(Math.max(0, 1 - ((y - 50) / 50) ** 2)) * 50; // half the circle's width at this height
    this.temperatureX = Math.min(50 + half, Math.max(50 - half, x));
    this.#placeAt(this.temperatureX, y, color);
  }

  /** Put the pip at `x`, `y` (percent of the wheel's width and height from its top-left). */
  #placeAt(x, y, color) {
    this.color = color; // the colour the wheel currently shows
    this.marker.style.left = `${x}%`;
    this.marker.style.top = `${y}%`;
    this.marker.style.setProperty("--color", color);
    this.marker.hidden = false;
  }

  #pick(e) {
    const rect = this.rect ?? this.element.getBoundingClientRect(); // measured once per drag (see #dragStart), not on every move
    let color;
    if (this.mode === "temperature") {
      const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)); // 0 at the top
      color = temperatureColor(kelvinForFraction(y)); // warm at the top, cool at the bottom
      this.#placeTemperature(((e.clientX - rect.left) / rect.width) * 100, y * 100, color);
    } else {
      const dx = e.clientX - (rect.left + rect.width / 2);
      const dy = e.clientY - (rect.top + rect.height / 2);
      const angle = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
      const r = Math.min(1, Math.hypot(dx, dy) / (rect.width / 2)); // how far out, 0 at the centre to 1 at the rim
      color = hsvToHex(angle, saturationAtRadius(r), 1);
      this.#place(angle, r, color);
    }
    this.onChange(color);
  }

  #dragStart(e) {
    if (e.button > 0) return;
    this.element.setPointerCapture(e.pointerId); // keep tracking if the finger leaves the wheel
    this.rect = this.element.getBoundingClientRect(); // the wheel doesn't move during a drag; reading it after each pip move would force a layout
    this.#pick(e);
  }

  #dragMove(e) {
    if (this.element.hasPointerCapture(e.pointerId)) this.#pick(e);
  }

  #dragEnd(e) {
    if (this.element.hasPointerCapture(e.pointerId)) this.element.releasePointerCapture(e.pointerId);
    this.rect = null;
  }
}
