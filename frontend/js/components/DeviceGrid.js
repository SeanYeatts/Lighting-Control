import { el } from "../dom.js";
import { DeviceTile } from "./DeviceTile.js";

/**
 * A transparent card holding a wrapping grid of DeviceTiles, one per visible device in the store (see the
 * store's visible(): the unreachable ones are left out unless the setting says to show them). Levels are written back to
 * the store.
 *
 * One device is shown as a large square and two as two tall rectangles, which fill the room the page has left; three or
 * more are the usual squares in a wrapping grid.
 *
 * By default every tile is active on its own: a swipe changes its level, independently of the others, and there are
 * no checkboxes. A device that can't be reached (see the store) is shown faded with an empty bar and can't be changed.
 *
 * In selection mode (setSelecting) each tile has a checkbox and pressing it toggles that device alone; any number can
 * be selected, none at first. The selection lives in the store, so the Colors page's colour wheel acts on the same
 * devices. Only a selected tile's level can be changed, and changing it sets the other selected devices to match.
 */
export class DeviceGrid {
  /** @param {import("../devices.js").devices} store  the shared device data */
  constructor(store) {
    this.store = store;
    this.tiles = store.visible().map(
      (device) =>
        new DeviceTile(device, {
          onLevelChange: (id, level) => this.#levelChanged(id, level),
          onSelect: () => this.#toggle(device.id),
        }),
    );
    // One device is a big square and two are tall rectangles, filling the room on the page; more are the usual squares (see device-grid.css).
    const layout = { 1: " is-single", 2: " is-pair" }[this.tiles.length] ?? "";
    this.element = el(
      "div",
      { class: `device-grid${layout}` },
      this.tiles.map((t) => t.element),
    );
    this.#showSelection(); // start each tile in the look for its selection (kept in the store, so it carries over from other pages)
  }

  /** Set the colour of the given devices (those that can be reached), and show it on their tiles. */
  setColors(deviceIds, color) {
    for (const id of deviceIds) {
      if (!this.store.get(id)?.reachable) continue;
      this.store.setColor(id, color);
      this.#tile(id)?.setColor(color);
    }
  }

  /**
   * Set the level (0-100) of a device if it can be reached, and show it on its tile. Unlike a touch on a tile this
   * does not carry the level over to the other selected devices.
   */
  setLevel(id, level) {
    if (!this.store.get(id)?.reachable) return;
    this.syncing = true; // the tile reports its change (see #levelChanged), which must not sync the selection
    this.#tile(id)?.setLevel(level, 1);
    this.syncing = false;
    this.store.setLevel(id, level); // in case it has no tile
  }

  /** Turn selection mode on or off (see the store's setSelectionMode), on every tile. Both start with nothing selected. */
  setSelecting(selecting) {
    this.store.setSelectionMode(selecting);
    this.#showSelection();
  }

  /** Deselect everything. */
  clearSelection() {
    this.store.clearSelection();
    this.#showSelection();
  }

  #toggle(deviceId) {
    this.store.toggleSelected(deviceId);
    this.#showSelection();
  }

  #tile(id) {
    return this.tiles.find((t) => t.deviceId === id);
  }

  /** A tile's level changed by touch: save it, and carry it over to the other selected devices. */
  #levelChanged(id, level) {
    this.store.setLevel(id, level);
    if (this.syncing || !this.store.selectionMode) return; // outside selection mode every tile is on its own
    this.syncing = true; // each synced tile reports its own change, which must not sync again
    // Take the level as it is (step 1): the tile that was touched has already snapped it.
    for (const { id: otherId } of this.store.selection()) if (otherId !== id) this.#tile(otherId).setLevel(level, 1);
    this.syncing = false;
  }

  /** Show every tile as selected or not, as the store has it. */
  #showSelection() {
    for (const t of this.tiles) {
      t.setSelecting(this.store.selectionMode);
      t.setSelected(this.store.isSelected(t.deviceId));
    }
  }
}
