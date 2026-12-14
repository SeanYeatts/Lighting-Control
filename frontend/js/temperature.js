// Colour temperature (Kelvin) <-> colour, and the scale the Temperature wheel shows it on:
// warm (KELVIN_MIN) at the top to cool (KELVIN_MAX) at the bottom.
import { KELVIN_MIN, KELVIN_MAX, KELVIN_CURVE, ICE_COLOR, ICE_START } from "./config.js";
import { hexToRgb } from "./color.js";

const clamp = (v) => Math.min(255, Math.max(0, v));

/** Approximate colour of a black-body light at `kelvin`, as [r, g, b] in 0-255 (Tanner Helland's fit). */
function kelvinToRgb(kelvin) {
  const t = kelvin / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [r, g, b].map(clamp);
}

/** The same colour as "#rrggbb". */
export function kelvinToHex(kelvin) {
  return "#" + kelvinToRgb(kelvin).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/*
 * The fit above switches equations at 6600K, which is where the light passes through white and
 * where the colour turns from "warm, getting bluer" to "cool, getting less red and green". The
 * switch is a sharp corner (and a small jump), which shows up as a hard line in the gradient
 * between the neutral and cold colours. So around that point the colour is averaged over nearby
 * temperatures to round the corner off. The smoothing fades out SMOOTH_WIDTH either side, so the
 * warm end and the cold end are exactly as the fit gives them.
 */
const KINK = 6600; // K: where the fit changes equations
const SMOOTH_WIDTH = 2500; // K: the smoothing fades out this far either side of KINK
const SMOOTH_SIGMA = 600; // K: how far the averaging reaches; bigger is softer
const SMOOTH_TAPS = 30; // samples either side of the centre, spread over three sigma

/** Black-body colour as [r, g, b] (not rounded), with the corner at KINK rounded off. */
function blackbodyRgb(kelvin) {
  const x = Math.min(1, Math.abs(kelvin - KINK) / SMOOTH_WIDTH);
  const mix = (1 - x * x) ** 2; // 1 at KINK, easing to 0 with no corner of its own
  const raw = kelvinToRgb(kelvin);
  if (mix === 0) return raw;

  let total = 0;
  const sum = [0, 0, 0];
  for (let i = -SMOOTH_TAPS; i <= SMOOTH_TAPS; i++) {
    const weight = Math.exp(-0.5 * (i / (SMOOTH_TAPS / 3)) ** 2); // a Gaussian bell
    const c = kelvinToRgb(kelvin + (i / (SMOOTH_TAPS / 3)) * SMOOTH_SIGMA);
    total += weight;
    for (let j = 0; j < 3; j++) sum[j] += weight * c[j];
  }
  return raw.map((v, j) => v * (1 - mix) + (sum[j] / total) * mix);
}

/**
 * The colour the wheel shows for `kelvin`: the black-body colour (see above), easing into
 * ICE_COLOR at the cold end. Everything on the Temperature wheel (its gradient, the colours it
 * picks, where it puts the pip) goes through this one function, so they always agree.
 */
export function temperatureColor(kelvin) {
  const w = Math.min(1, Math.max(0, (kelvin - ICE_START) / (KELVIN_MAX - ICE_START))) ** 2;
  const from = blackbodyRgb(kelvin);
  const to = hexToRgb(ICE_COLOR);
  return "#" + from.map((v, i) => Math.round(v + (to[i] - v) * w).toString(16).padStart(2, "0")).join("");
}

/**
 * The temperature whose colour is closest to `hex`, and how far off that is (RGB distance,
 * 0 for an exact match). A large distance means the colour isn't a white-light temperature.
 */
export function hexToKelvin(hex) {
  const target = hexToRgb(hex);
  let best = { kelvin: KELVIN_MIN, distance: Infinity };
  for (const { kelvin, rgb } of temperatureScale()) {
    const distance = Math.hypot(...rgb.map((v, i) => target[i] - v));
    if (distance < best.distance) best = { kelvin, distance };
  }
  return best;
}

let scale = null;
/** The colour at every 50K of the range, worked out once: each one is an average of dozens of black-body colours, and hexToKelvin needs all of them. */
function temperatureScale() {
  if (!scale) {
    scale = [];
    for (let kelvin = KELVIN_MIN; kelvin <= KELVIN_MAX; kelvin += 50) scale.push({ kelvin, rgb: hexToRgb(temperatureColor(kelvin)) });
  }
  return scale;
}

/**
 * Position of a temperature on the scale, 0 (warmest, KELVIN_MIN) to 1 (coolest, KELVIN_MAX).
 * The scale is not even: KELVIN_CURVE gives the warm end more room (see config.js).
 */
export function fractionForKelvin(kelvin) {
  return ((kelvin - KELVIN_MIN) / (KELVIN_MAX - KELVIN_MIN)) ** (1 / KELVIN_CURVE);
}

/** The temperature at a position on the scale, 0 (warmest) to 1 (coolest). */
export function kelvinForFraction(fraction) {
  return KELVIN_MIN + fraction ** KELVIN_CURVE * (KELVIN_MAX - KELVIN_MIN);
}

/**
 * A CSS linear-gradient of the whole temperature range, warm at the top to cool at the bottom.
 * The Temperature wheel and its button are just this gradient, clipped to a circle.
 *
 * It is deliberately not a straight two-colour ramp: each stop is placed where the biased scale
 * (see KELVIN_CURVE) puts its temperature, and there are many of them so the colour changes
 * smoothly, with the warm end taking the most room.
 */
export function temperatureWheelGradient() {
  const steps = 64;
  const stops = [];
  for (let i = 0; i <= steps; i++) {
    const kelvin = kelvinForFraction(i / steps);
    stops.push(`${temperatureColor(kelvin)} ${((i / steps) * 100).toFixed(2)}%`);
  }
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}
