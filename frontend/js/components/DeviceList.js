import { el } from "../dom.js";
import { DEVICE_GRAB_HOLD_MS } from "../config.js";
import { DeviceItem } from "./DeviceItem.js";

const GRAB_SLOP = 8; // px a finger may move while waiting for the hold, before it is a scroll instead
const SETTLE_MS = 150; // how long a dropped item takes to slide into its place (keep in step with device-list.css)
const CLICK_GRACE_MS = 300; // a click this soon after a drag ended is the end of the drag, not a tap

/**
 * A transparent card holding a vertical list of DeviceItems, one per device in the store, in the store's
 * order.
 *
 * Unless it is made not `reorderable`, press and hold an item to pick it up (DEVICE_GRAB_HOLD_MS): it lifts and follows the finger up and down
 * the list while the others move aside to make room. Let go and it slides into the gap, and the new order
 * is written to the store (store.move), so every page that lists the devices shows it. Moving the finger
 * before the hold is up is a scroll, not a pick-up.
 *
 * The devices here are also for workflows that need several of them picked. In selection mode
 * (setSelecting) every item shows a circular checkbox, any number can be checked, and selectedIds() says
 * which. Leaving selection mode clears the checks. This selection is the list's own and has nothing to do
 * with which devices are selected on the Home page.
 */
export class DeviceList {
  /**
   * @param {import("../devices.js").devices} store  the shared device data
   * @param {object} [options]
   * @param {(selectedIds: string[]) => void} [options.onSelectionChange]  the checked devices changed
   * @param {boolean} [options.reorderable]  false: the devices can't be picked up and moved (default true)
   * @param {(deviceId: string) => void} [options.onOpen]  in selection mode, the part of an item beside its checkbox was touched
   * @param {boolean} [options.hideUnreachable]  true: leave out the unreachable devices unless the "Show unreachable
   *   devices" setting is on (see the store's visible()). Default false: list every device, as the Devices page does.
   * @param {boolean} [options.expanded]  true or false: every device starts with its properties expanded or folded away
   *   (default: only the connected ones are expanded)
   */
  constructor(store, { onSelectionChange = () => {}, onOpen = () => {}, reorderable = true, hideUnreachable = false, expanded = null } = {}) {
    this.store = store;
    this.reorderable = reorderable;
    this.selecting = false;
    this.onSelectionChange = onSelectionChange;
    this.items = (hideUnreachable ? store.visible() : store.all()).map((device) => new DeviceItem(device, { expanded, onOpen, onCheckedChange: () => this.onSelectionChange(this.selectedIds()) }));

    this.press = null; // a touch waiting to become a hold: { item, id, x, y, timer }
    this.drag = null; // the item that is picked up, and where it is: see #grab
    this.dragEndedAt = -Infinity;

    this.element = el(
      "div",
      {
        class: "device-list",
        on: {
          pointerdown: (e) => this.#pointerDown(e),
          pointermove: (e) => this.#pointerMove(e),
          pointerup: (e) => this.#pointerEnd(e),
          pointercancel: (e) => this.#pointerEnd(e),
          // Once an item is picked up the finger moves it, so the page must not scroll under it.
          touchmove: (e) => this.drag && e.preventDefault(),
          contextmenu: (e) => e.preventDefault(), // a long press must not open the browser's menu
        },
      },
      this.items.map((item) => item.element),
    );
    // The click that follows letting go of a dragged item is not a tap on it (it would toggle its checkbox).
    this.element.addEventListener(
      "click",
      (e) => {
        if (e.timeStamp - this.dragEndedAt < CLICK_GRACE_MS) e.stopPropagation();
      },
      true,
    );
  }

  /** The ids of the checked devices, in list order. */
  selectedIds() {
    return this.items.filter((item) => item.checked).map((item) => item.deviceId);
  }

  /** The item for a device, if it is listed. */
  item(deviceId) {
    return this.items.find((i) => i.deviceId === deviceId);
  }

  /** Check exactly these devices (those of them that are listed), without calling onSelectionChange. */
  setSelectedIds(ids) {
    for (const item of this.items) item.setChecked(ids.includes(item.deviceId));
  }

  /** Show or hide the checkboxes. Hiding them also unchecks everything. */
  setSelecting(selecting) {
    if (selecting === this.selecting) return;
    this.selecting = selecting;
    const hadChecks = this.selectedIds().length > 0;
    for (const item of this.items) {
      item.setSelecting(selecting);
      if (!selecting) item.setChecked(false);
    }
    if (!selecting && hadChecks) this.onSelectionChange([]);
  }

  // --- Moving an item ---

  #pointerDown(e) {
    if (!this.reorderable || e.button > 0 || this.press || this.drag) return; // primary button / touch / pen only, one at a time
    const item = this.items.find((i) => i.element.contains(e.target));
    if (!item) return;
    this.press = { item, id: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(() => this.#grab(), DEVICE_GRAB_HOLD_MS) };
  }

  #pointerMove(e) {
    if (this.drag?.id === e.pointerId) {
      this.#dragTo(e.clientY);
    } else if (this.press?.id === e.pointerId && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > GRAB_SLOP) {
      this.#cancelPress(); // moved before the hold was up: that is a scroll
    }
  }

  #pointerEnd(e) {
    if (this.drag?.id === e.pointerId) this.#drop(e.type === "pointercancel", e.timeStamp);
    else if (this.press?.id === e.pointerId) this.#cancelPress();
  }

  #cancelPress() {
    clearTimeout(this.press.timer);
    this.press = null;
  }

  /**
   * Pick up the item that has been held. The positions of every item are measured now, once, as they were
   * before anything moved; while it is held the items are only moved with transforms, and the list itself
   * is not changed until it is dropped.
   */
  #grab() {
    const { item, id, y } = this.press;
    this.press = null;
    const from = this.items.indexOf(item);
    const rects = this.items.map((i) => ({ top: i.element.offsetTop, height: i.element.offsetHeight }));
    const gap = parseFloat(getComputedStyle(this.element).rowGap) || 0;
    this.drag = { item, id, startY: y, from, to: from, dy: 0, rects, gap };
    this.element.setPointerCapture(id); // keep the finger even when it leaves the list
    this.element.classList.add("is-reordering");
    item.element.classList.add("is-grabbed");
    this.#layout(this.drag);
  }

  /** Follow the finger: the picked-up item goes with it (kept inside the list), and the slot it is over is the one it will land in. */
  #dragTo(clientY) {
    const d = this.drag;
    const me = d.rects[d.from];
    const last = d.rects.at(-1);
    d.dy = Math.min(Math.max(clientY - d.startY, d.rects[0].top - me.top), last.top + last.height - (me.top + me.height));
    // The slot it is over is the one whose middle is nearest its own. (Comparing with the other items'
    // middles instead would never reach the last slot: dragged as far down as it goes, its middle only
    // equals that of the item there, and does not pass it.)
    const middle = me.top + me.height / 2 + d.dy;
    const others = d.rects.filter((_, k) => k !== d.from);
    let nearest = Infinity;
    for (let slot = 0; slot <= others.length; slot++) {
      const top = others.slice(0, slot).reduce((sum, r) => sum + r.height + d.gap, d.rects[0].top); // where it would sit in that slot
      const distance = Math.abs(top + me.height / 2 - middle);
      if (distance < nearest) [nearest, d.to] = [distance, slot];
    }
    this.#layout(d);
  }

  /** Put every item where it should be drawn for the drag `d`: the picked-up one under the finger, and those it has passed shifted out of its way. */
  #layout(d) {
    const shift = d.rects[d.from].height + d.gap;
    this.items.forEach((item, k) => {
      if (k === d.from) item.element.style.transform = `translateY(${d.dy}px) scale(1.03)`;
      else if (k > d.from && k <= d.to) item.element.style.transform = `translateY(${-shift}px)`;
      else if (k < d.from && k >= d.to) item.element.style.transform = `translateY(${shift}px)`;
      else item.element.style.transform = "";
    });
  }

  /** Let go: the item slides into the slot it is over (or back, if the touch was cancelled), and then the new order is made real. */
  #drop(cancelled, timeStamp) {
    const d = this.drag;
    this.drag = null;
    this.dragEndedAt = timeStamp;
    if (this.element.hasPointerCapture(d.id)) this.element.releasePointerCapture(d.id);
    const to = cancelled ? d.from : d.to;

    // The top of the slot it is going to: where it would sit in the new order.
    const order = d.rects.map((_, k) => k).filter((k) => k !== d.from);
    order.splice(to, 0, d.from);
    let top = d.rects[0].top;
    for (const k of order) {
      if (k === d.from) break;
      top += d.rects[k].height + d.gap;
    }
    d.dy = top - d.rects[d.from].top;
    d.to = to;
    d.item.element.style.transition = `transform ${SETTLE_MS}ms ease, box-shadow ${SETTLE_MS}ms ease`;
    this.#layout(d);
    d.item.element.style.transform = `translateY(${d.dy}px)`; // dropped: no longer lifted
    d.item.element.classList.remove("is-grabbed");

    setTimeout(() => {
      // Make the order real, and take every transform away in the same moment (the transitions only exist
      // while the list is "reordering", so nothing animates back).
      this.items.splice(d.from, 1);
      this.items.splice(to, 0, d.item);
      this.element.replaceChildren(...this.items.map((i) => i.element));
      for (const i of this.items) i.element.style.transform = "";
      d.item.element.style.transition = "";
      this.element.classList.remove("is-reordering");
      if (to !== d.from) this.store.move(d.item.deviceId, to);
    }, SETTLE_MS);
  }
}
