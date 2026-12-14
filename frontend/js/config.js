// App-wide settings that are meant to be tweaked in one place.

/** Light levels are multiples of this many percent (touch snaps to it; arrow keys step by it). */
export const LEVEL_STEP = 10;

/** The step (percent) the level moves in while a tile is expanded for fine control. */
export const LEVEL_FINE_STEP = 1;

/** The longest a scene's name can be (the server allows the same). */
export const MAX_SCENE_NAME = 40;

/** The most scenes the Home page offers; the "+" tile goes away once there are this many. */
export const SCENE_LIMIT = 4;

/** How long (ms) a device in the Devices list must be held down before it is picked up, to be moved. */
export const DEVICE_GRAB_HOLD_MS = 400;

/** How long (ms) a device tile must be held down before it expands to full screen. */
export const TILE_EXPAND_HOLD_MS = 500;

/**
 * How long (ms) an expanded tile stays up after the last touch before it shrinks back. Touching it
 * again restarts the wait.
 */
export const TILE_EXPANDED_IDLE_MS = 2000;

/**
 * Momentum on an expanded tile: when a swipe is released while still moving, the level keeps going
 * and slows to a stop, travelling further the faster the swipe. The speed decays exponentially
 * with this time constant (ms); the level coasts about (speed x this) further in total, so a
 * swipe of 100 levels/second coasts about 15 levels at 150. 0 turns momentum off.
 */
export const TILE_MOMENTUM_DECAY_MS = 150;

/** Momentum ends once it has slowed below this many levels per second. */
export const TILE_MOMENTUM_MIN_SPEED = 4;

/** Icon and label colour on a dark background. (On a light one they use the palette's --screen.) */
export const INK_LIGHT = "#ffffff";

/**
 * Tilts the white-vs-dark switch toward white. 1 switches exactly where the two contrast
 * ratios are equal; 5 means dark ink must contrast 5x better than white to be chosen. That keeps
 * white on the amber presets (dark beats white there by about 4.5x) and on reds, oranges, blues and
 * violets, leaving dark ink for yellows, golds, greens and cyans. White's contrast can then be as
 * low as about 2:1; lower this if that is too low.
 */
export const INK_LIGHT_BIAS = 5;

/** The periods (minutes) an automation can be set to repeat at, in the order they are offered. */
export const AUTOMATION_PERIODS = [5, 10, 15, 30, 45, 60];

/** The preset colours are laid out in rows of this many tiles... */
export const PRESET_COLUMNS = 6;

/** ...in this many rows. (Keep in step with the room the colour card leaves for them: see color-card.css.) */
export const PRESET_ROWS = 2;

/** How many preset-colour tiles there are room for. */
export const PRESET_SLOTS = PRESET_COLUMNS * PRESET_ROWS;

/** How long (ms) a preset tile must be held down before it is erased. */
export const PRESET_HOLD_MS = 600;

/** The colour-temperature range (Kelvin) the wheel's Temperature mode covers: warm to cool. */
export const KELVIN_MIN = 2000;
export const KELVIN_MAX = 10000;

/**
 * How the scale is spread over the wheel's height. 1 is even (each 1000K gets the same room);
 * higher values give the warm end more room and squeeze the mid and cool ranges. At 2 the
 * warm 2000-3000K takes about a third of the height instead of an eighth.
 */
export const KELVIN_CURVE = 2;

/**
 * The coldest end of the scale is tinted toward this icy blue, so it reads as ice rather than the
 * pale lavender a true 10000K black-body gives. The tint starts at ICE_START and grows smoothly
 * (quadratically) to full strength at KELVIN_MAX; everything colder than that is untouched.
 */
export const ICE_COLOR = "#9bd3ff";
export const ICE_START = 6000;
