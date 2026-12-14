// Colour conversions between "#rrggbb" strings and HSV (h: 0-360 degrees, s and v: 0-1).

// The wheel's hue ramps, eased. In plain HSV each colour channel rises and falls linearly as the hue turns, which
// leaves a visible "spoke" on a colour wheel wherever a ramp starts or stops (at yellow, cyan, magenta and the
// primaries). Easing each ramp with a smoothstep (zero slope at both ends) softens those, while the primaries and
// secondaries stay at the same angles. hsvToHex and hexToHsv both go through these, so they stay each other's inverse.
const ease = (t) => t * t * (3 - 2 * t);
/** The inverse of ease: the t, 0-1, that eases to `c`. */
const unease = (c) => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, c))) / 3);
/** Where in its 60-degree sector a hue is, from a channel difference x (-1 to 1; the sector is where it runs from 0 up to 1, or from -1 up to 0). */
const sectorPosition = (x) => (x >= 0 ? unease(x) : unease(1 + x) - 1);

/** @param {string} hex  "#rrggbb" */
export function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = sectorPosition((g - b) / d) % 6;
    else if (max === g) h = sectorPosition((b - r) / d) + 2;
    else h = sectorPosition((r - g) / d) + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

/** @returns {string} "#rrggbb" */
export function hsvToHex(h, s, v) {
  const channel = (n) => {
    const k = (n + h / 60) % 6;
    return v - v * s * ease(Math.max(0, Math.min(k, 4 - k, 1)));
  };
  const hex = (x) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${hex(channel(5))}${hex(channel(3))}${hex(channel(1))}`;
}

const CENTRE_SMOOTHING = 0.5; // 0: the white fades at a constant rate (a sharp point in the middle); 1: it starts completely flat

/**
 * How saturated the colour is at a point of the RGB wheel, 0 to 1, from how far out it is (r: 0 at the centre, 1 at the
 * rim). Plain linear, the white fades out at a constant rate, which makes the centre a sharp point (a cone of white).
 * This eases the start: it is part way (CENTRE_SMOOTHING) from linear towards 2r^2 - r^3, which starts flat and rejoins
 * the linear rate at the rim, so the middle is a soft patch of white and the rest of the wheel changes little.
 */
export function saturationAtRadius(r) {
  return r + CENTRE_SMOOTHING * (r * r * (2 - r) - r);
}

/** The inverse of saturationAtRadius: how far out, 0 to 1, a saturation is (found by bisection). */
export function radiusForSaturation(s) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (saturationAtRadius(mid) < s) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * A CSS value for the RGB wheel's face: white in the centre fading out to the rim, over the hues turning clockwise
 * from red at the top. The hues are stops every 5 degrees, each from hsvToHex, and the white's fade has a stop every
 * 5% of the radius following saturationAtRadius, so the wheel shows exactly the colours that touching it picks
 * (including the easing above).
 */
export function rgbWheelGradient() {
  const white = Array.from({ length: 21 }, (_, i) => {
    const r = i / 20;
    return `rgba(255, 255, 255, ${(1 - saturationAtRadius(r)).toFixed(4)}) ${(r * 100).toFixed(0)}%`;
  }).join(", ");
  return `radial-gradient(closest-side, ${white}), ${rgbWheelHues()}`;
}

/** Just the hues of the RGB wheel, at full saturation: a CSS conic-gradient from red at the top, clockwise. */
export function rgbWheelHues() {
  const hues = Array.from({ length: 73 }, (_, i) => `${hsvToHex(i * 5, 1, 1)} ${i * 5}deg`).join(", ");
  return `conic-gradient(${hues})`;
}

/** Expand "#rgb" / "#rrggbb" to [r, g, b] in 0-255. */
export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance: 0 (black) to 1 (white). */
export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours: 1 (identical) to 21 (black on white). */
export function contrastRatio(a, b) {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Whichever of `light` or `dark` reads better over ALL of the given background colours
 * (the one whose worst-case contrast is higher). Over a single background this flips
 * from light to dark where the two contrast ratios cross.
 *
 * `lightBias` (1 = none) tilts that boundary toward `light`: `dark` must beat `light`'s
 * contrast by this factor to win, so a little more of the colour range gets light ink.
 */
export function readableInk(backgrounds, light, dark, lightBias = 1) {
  const worst = (ink) => Math.min(...backgrounds.map((bg) => contrastRatio(ink, bg)));
  return worst(dark) > worst(light) * lightBias ? dark : light;
}
