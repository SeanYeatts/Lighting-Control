// Inline SVG markup (24x24 viewBox, stroked with currentColor) for each page icon.
// Only the inner markup is stored; svg() in dom.js supplies the <svg> wrapper.
// The half sun with its rays, shared by the sunrise and sunset icons: rays at 30-degree steps, from 7.5 to
// 10.5 units out from the sun's centre (12, 18).
const SUN =
  '<path d="M7 18a5 5 0 0 1 10 0M2 18h20"/>' +
  [30, 60, 90, 120, 150]
    .map((degrees) => {
      const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      const [x1, y1, x2, y2] = [12 + 7.5 * cos, 18 - 7.5 * sin, 12 + 10.5 * cos, 18 - 10.5 * sin].map((n) => n.toFixed(2));
      return `<line class="sun-ray" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="transform-origin: ${x1}px ${y1}px"/>`;
    })
    .join("");

export const ICONS = {
  // Material Symbols "floor_lamp" (filled). Its source viewBox is 0 -960 960 960, so scale it into our 24x24 box.
  lamp: `<g transform="scale(0.025) translate(0 960)"><path d="M440-200v-320H240q-20 0-32-16t-6-36l78-252q8-25 29-40.5t47-15.5h248q26 0 47 15.5t29 40.5l78 252q6 20-6 36t-32 16H520v320h-80ZM320-80v-80h320v80H320Z"/></g>`,
  // Three dots in a row (filled). The "null" icon: what a device shows when it has no icon of its own.
  ellipsis: `<circle cx="4.5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19.5" cy="12" r="2.2"/>`,
  // Material Symbols "lightbulb" (filled), already in a 24x24 box.
  bulb: `<path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z"/>`,
  // The iOS location services arrow (filled): a pointer tilted up and to the right.
  location: `<path d="M19.5 4.5 4.5 10.5l7 2 2 7z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  // A reverse clock ("history"): a clock face whose arrow runs counterclockwise.
  history: `<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8.3M3 3.5v4.8h4.8M12 7.5V12l3 2"/>`,
  // A "back" arrow: a line with a head on the left.
  back: `<path d="M19 12H5M11 5l-7 7 7 7"/>`,
  // A half sun on the horizon with five rays, used for both the sunrise and the sunset. Each ray scales
  // from its inner end (see .sun-ray in automation-card.css), so an animated card can retract and extend them.
  sunrise: SUN,
  home: `<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>`,
  devices: `<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>`,
  colors: `<path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2h2a4 4 0 0 0 4-4c0-4.4-4-7.4-9-7.4z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/>`,
  automations: `<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
  settings: `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>`,
};

/**
 * The icon markup for a device, so every page shows the same one: its `icon` name, or the null icon (the
 * ellipsis) if it has none, the name is unknown, or the device can't be reached.
 */
export function deviceIcon(name, reachable = true) {
  return (reachable && ICONS[name]) || ICONS.ellipsis;
}
