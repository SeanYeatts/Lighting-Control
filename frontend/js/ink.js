// Icon and label colour for text drawn over a coloured background (used by the device tiles).
import { INK_LIGHT, INK_LIGHT_BIAS } from "./config.js";
import { readableInk } from "./color.js";

/** A palette colour ("--grey-dark", "--screen"...) as seen from `element`, which must be in the page. */
function paletteColor(element, name) {
  return getComputedStyle(element).getPropertyValue(name).trim();
}

/** White or the palette's dark (--screen), whichever reads better over `background` ("#rrggbb"). */
export function inkOver(background, element) {
  return readableInk([background], INK_LIGHT, paletteColor(element, "--screen"), INK_LIGHT_BIAS);
}
