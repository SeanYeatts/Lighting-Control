import { el } from "../dom.js";
import { DeviceTile } from "./DeviceTile.js";

/**
 * A transparent card holding a horizontally scrolling row of DeviceTiles, one per device, in
 * the order given. Two tiles fit on screen at a time; any more are scrolled into view.
 *
 * Any number of devices can be selected, and none are at first. Pressing a tile's button
 * toggles that device alone: it never changes whether any other device is selected. A selected
 * tile is shown normally and an unselected one is faded, always, so with nothing selected
 * every tile is faded. Changes apply to the selected devices together: setColor() recolors all
 * of them. With nothing selected, changes apply to no device at all. The tiles show each
 * device's level but don't let it be changed (that is done on the Home page).
 *
 * A device that can't be reached (reachable: false) is shown faded with an empty bar and can't
 * be selected.
 */
export class DeviceCard {
  /**
   * @param {{ id: string, name: string, level: number, color: string }[]} devices
   * @param {object} [handlers]
   * @param {(deviceId: string, color: string) => void} [handlers.onColorChange]  a device's colour was changed (see setColor)
   * @param {(selected: { id: string, color: string }[]) => void} [handlers.onSelect]
   *   the selection changed; the array is in the order the devices were selected, empty for none
   */
  constructor(devices, { onColorChange = () => {}, onSelect = () => {} } = {}) {
    this.onColorChange = onColorChange;
    this.onSelect = onSelect;
    this.selected = new Set(); // the selected DeviceTiles, in the order they were selected

    this.tiles = devices.map(
      (device) =>
        new DeviceTile(device, {
          adjustable: false, // the level is set on the Home page; here a tile only selects its device
          onSelect: () => this.#toggle(device.id),
        }),
    );
    this.element = el(
      "div",
      { class: "device-card" },
      // Each tile sits in an unscaled slot, and the slot is what scroll-snaps. A tile's
      // shrink effect is a transform, which would otherwise move its snap position and
      // nudge the scroll whenever the selection changes.
      this.tiles.map((t) => el("div", { class: "device-slot" }, t.element)),
    );
    this.#showSelection(); // nothing is selected yet, so every tile starts in the unselected look
  }

  /** Set the colour ("#rrggbb") of every selected device. Does nothing if none is selected. */
  setColor(color) {
    for (const tile of this.#targets()) {
      tile.setColor(color);
      this.onColorChange(tile.deviceId, color);
    }
  }

  /** Deselect everything. No-op if nothing is selected. */
  clearSelection() {
    if (this.selected.size === 0) return;
    this.selected.clear();
    this.#selectionChanged();
  }

  /** The devices changes apply to: the selected ones. */
  #targets() {
    return [...this.selected];
  }

  #toggle(deviceId) {
    const tile = this.tiles.find((t) => t.deviceId === deviceId);
    if (!this.selected.delete(tile)) this.selected.add(tile);
    this.#selectionChanged();
  }

  #selectionChanged() {
    this.#showSelection();
    this.onSelect([...this.selected].map((t) => ({ id: t.deviceId, color: t.color })));
  }

  /** Show every tile as selected or not. */
  #showSelection() {
    for (const t of this.tiles) t.setSelected(this.selected.has(t));
  }
}
