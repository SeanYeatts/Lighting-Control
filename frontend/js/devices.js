// The app's devices and their state, shared by every page that shows them, so each page is
// just a different view of the same data. The order of the devices is saved on the server (see move()),
// but nothing else about them is yet: the rest of the state lives for as long as the page stays open.
// (When devices come from the backend, this is the one place to change.)

import { cachedDeviceOrder, loadDeviceOrder, saveDeviceOrder } from "./api.js";

// Placeholder lights (made-up levels, one amber for all, one unreachable) until real devices come from the backend.
const AMBER = "#FF9D30";

const SHOW_UNREACHABLE_KEY = "showUnreachableDevices";

class DeviceStore {
  /**
   * @param {{ id: string, name: string, level: number, color: string, icon?: string, reachable?: boolean }[]} devices
   *   level is 0-100. `icon` names an icon in icons.js; without one a device shows the null icon (an
   *   ellipsis). `reachable` is false when communication with the device can't be
   *   established (default true); nothing sets it yet, since there is no device API.
   */
  constructor(devices) {
    this.devices = devices.map((d) => ({ reachable: true, ...d }));
    this.defaultOrder = this.devices.map((d) => d.id); // the order they are listed in below
    const known = cachedDeviceOrder(); // the order as last known, if this page load has any yet
    if (known) this.#order(known);
    this.selectedIds = []; // the selected devices, in the order they were selected
    this.selectionMode = false; // see setSelectionMode
    this.selectionListeners = [];
    try {
      this.showUnreachable = localStorage.getItem(SHOW_UNREACHABLE_KEY) === "true"; // the Settings page's switch (off unless turned on; see visible())
    } catch {
      this.showUnreachable = false;
    }
  }

  /** Every device, in order, reachable or not. The Devices page lists these. */
  all() {
    return this.devices;
  }

  /**
   * The devices to show everywhere but the Devices page (the Home page's tiles, an automation's devices, the
   * scene steps): all() in order, without the ones that can't be reached unless "Show unreachable devices" is on.
   */
  visible() {
    return this.showUnreachable ? this.devices : this.devices.filter((d) => d.reachable);
  }

  /** Turn "Show unreachable devices" on or off. It is remembered on this device; pages read it when they are built. */
  setShowUnreachable(show) {
    this.showUnreachable = show;
    try {
      localStorage.setItem(SHOW_UNREACHABLE_KEY, String(show));
    } catch {
      // storage blocked: the setting then only lasts until the page is closed
    }
  }

  get(id) {
    return this.devices.find((d) => d.id === id);
  }

  /**
   * Move a device to position `index` in the list (0 is first); the others keep their order. This is the order
   * the Devices page shows, and it drives every other list of the devices (the Home page's tiles, an
   * automation's devices, the scene steps...), which all take theirs from all(). It is saved on the server.
   */
  move(id, index) {
    const from = this.devices.findIndex((d) => d.id === id);
    if (from === -1) return;
    const [device] = this.devices.splice(from, 1);
    this.devices.splice(Math.min(Math.max(index, 0), this.devices.length), 0, device);
    saveDeviceOrder(this.devices.map((d) => d.id)).catch((e) => console.error(e)); // a failed save is kept and retried (see api.js)
  }

  /**
   * Read the saved order from the server and put the devices in it (a device it doesn't mention goes after the
   * ones it does, in its default place). Resolves to true if the order changed, so a page that is showing the
   * devices knows to draw them again; rejects if the server can't be reached, and the order then stays as it is.
   */
  async refresh() {
    return this.#order(await loadDeviceOrder());
  }

  /** Go back to the default order (after the defaults were restored). */
  resetOrder() {
    this.#order([]);
  }

  /** Sort the devices by `ids`, then by default place. Returns whether anything moved. */
  #order(ids) {
    const before = this.devices.map((d) => d.id).join();
    const rank = (id) => (ids.includes(id) ? ids.indexOf(id) : Infinity);
    this.devices.sort((a, b) => rank(a.id) - rank(b.id) || this.defaultOrder.indexOf(a.id) - this.defaultOrder.indexOf(b.id));
    return this.devices.map((d) => d.id).join() !== before;
  }

  setLevel(id, level) {
    this.get(id).level = level;
  }

  setColor(id, color) {
    this.get(id).color = color;
  }

  // Which devices are selected, shared by every page: pick devices on the Home page and the
  // Colors page's colour wheel and presets act on them. Any number can be selected; none at first.

  /**
   * Turn selection mode on or off. Off (the default), every device that can be reached is active on its own, and
   * there is no selection. On, devices are picked one by one (toggleSelected), the Home page keeps the levels of the
   * selected ones in step, and what the Colors page drives is just them. Either way it starts with nothing selected.
   */
  setSelectionMode(on) {
    if (on === this.selectionMode) return;
    this.selectionMode = on;
    this.selectedIds = [];
    this.selectionListeners.forEach((listener) => listener());
  }

  /** Call `listener` whenever the selection changes (a device is selected or deselected, or all are cleared). */
  onSelectionChange(listener) {
    this.selectionListeners.push(listener);
  }

  isSelected(id) {
    return this.selectedIds.includes(id);
  }

  /** Select the device, or deselect it if it was selected. Others are unaffected. A device that can't be reached can't be selected. */
  toggleSelected(id) {
    if (!this.selectionMode || !this.get(id).reachable) return;
    this.selectedIds = this.isSelected(id) ? this.selectedIds.filter((i) => i !== id) : [...this.selectedIds, id];
    this.selectionListeners.forEach((listener) => listener());
  }

  /** Deselect everything. */
  clearSelection() {
    if (this.selectedIds.length === 0) return;
    this.selectedIds = [];
    this.selectionListeners.forEach((listener) => listener());
  }

  /** The selected devices that can be reached, in the order they were selected (always none outside selection mode). */
  selection() {
    return this.selectedIds.map((id) => this.get(id)).filter((d) => d.reachable);
  }

  /**
   * The devices the Colors page drives: in selection mode the selected ones, otherwise every device that can be
   * reached (in the order of all()).
   */
  targets() {
    return this.selectionMode ? this.selection() : this.devices.filter((d) => d.reachable);
  }

  /** The device whose colour and level the Colors page shows: the one selected last in selection mode, otherwise the first that can be reached. */
  reference() {
    const targets = this.targets();
    return this.selectionMode ? targets.at(-1) : targets[0];
  }
}

export const devices = new DeviceStore([
  { id: "living-room", name: "Living Room", icon: "bulb", level: 70, color: AMBER },
  { id: "bedroom", name: "Bedroom", icon: "bulb", level: 35, color: AMBER },
  { id: "placeholder", name: "Placeholder", level: 55, color: AMBER, reachable: false },
]);
