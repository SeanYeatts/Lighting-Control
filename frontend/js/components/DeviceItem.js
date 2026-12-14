import { el, svg } from "../dom.js";
import { deviceIcon } from "../icons.js";
import { getViewState, setViewState } from "../viewState.js";

const CHECK_STRIP_EXTRA = 6; // px past the checkbox that still count as touching it: half the gap to the icon (see --item-check-gap)

/**
 * One device in the Devices list, laid out like an AutomationCard but without a switch: the device's icon
 * and name on the left, and on the right, in line with the name, a readout of its connectivity, "Connected"
 * in green or "Disconnected" in grey (a device that can't be reached). The icon is the device's own, the same
 * as on its tile on the Home page (see deviceIcon), or the ellipsis (the "null" icon) for a device that can't
 * be reached.
 *
 * The item can start with its properties expanded below it, within the card, or folded away (the `expanded`
 * option). By default a device that is connected starts expanded and one that can't be reached starts folded
 * away. Tapping the item expands or folds them. So
 * far there is one, a readout of the device's current colour as a hex code. A device that can't be reached
 * has no colour to read (a null colour): an empty dot and two dashes, in grey.
 *
 * A circular checkbox sits on the left, for picking several devices for a workflow. It is hidden until the
 * list is put in selection mode (see setSelecting). A device that can't be reached can't be checked.
 * In selection mode the item is two touch areas instead of expanding: the strip of the card that holds the
 * checkbox (from the card's left edge to just past the checkbox, the full height of the card) toggles the checkbox,
 * and the rest of the card opens the device (onOpen), unless it can't be reached. A small dot at the right of the
 * name can show a colour chosen for the device (see setSceneColor).
 */
export class DeviceItem {
  /**
   * @param {{ id: string, name: string, icon?: string, color: string, reachable?: boolean }} device  `color` is "#rrggbb"
   * @param {object} [options]
   * @param {(deviceId: string, checked: boolean) => void} [options.onCheckedChange]  the user checked or unchecked it
   * @param {(deviceId: string) => void} [options.onOpen]  in selection mode, the user touched the part of the card
   *   beside the checkbox (never called for a device that can't be reached)
   * @param {boolean} [options.expanded]  start with the properties expanded or folded away (default: expanded if
   *   the device is connected, folded if it can't be reached)
   */
  constructor(device, { onCheckedChange = () => {}, onOpen = () => {}, expanded = null } = {}) {
    this.deviceId = device.id;
    this.reachable = device.reachable !== false;
    this.checked = false;

    // The checkbox button itself; a touch in the strip of the card that holds it clicks it too (see the click handler).
    this.checkbox = el(
      "button",
      {
        type: "button",
        class: "device-item-check",
        role: "checkbox",
        "aria-checked": "false",
        "aria-label": `Select ${device.name}`,
        disabled: !this.reachable,
        inert: true, // hidden until selection mode
        on: {
          click: () => {
            this.setChecked(!this.checked);
            onCheckedChange(device.id, this.checked);
          },
        },
      },
      el("span", { class: "device-item-check-circle" }),
    );

    const icon = svg(deviceIcon(device.icon, this.reachable));
    icon.classList.add("device-item-icon");

    // The name is a button, for keyboard and assistive tech; for touch the whole item is the target (see the
    // click handler below), so a click on the name just bubbles up to it.
    const propertiesId = `device-properties-${device.id}`;
    this.title = el(
      "button",
      { type: "button", class: "device-item-title", "aria-expanded": "false", "aria-controls": propertiesId },
      icon,
      el("span", { class: "device-item-name" }, device.name),
    );

    // The properties grow and shrink with a grid row from 0fr to 1fr, so the height animates without being measured.
    const hex = this.reachable ? device.color.toUpperCase() : "--"; // two dashes: no colour
    this.properties = el(
      "div",
      { class: "device-item-properties", id: propertiesId, inert: true },
      el(
        "div",
        { class: "device-item-properties-inner" },
        el(
          "div",
          { class: "device-item-property" },
          el("span", { class: "device-item-property-label" }, "Color"),
          el(
            "span",
            { class: this.reachable ? "device-item-property-value" : "device-item-property-value is-null" },
            el("span", {
              class: this.reachable ? "device-item-swatch" : "device-item-swatch is-null",
              style: this.reachable ? `background: ${device.color}` : null,
              "aria-hidden": "true",
            }),
            hex,
          ),
        ),
      ),
    );

    this.dot = el("span", { class: "device-item-dot", "aria-hidden": "true" });
    this.dot.hidden = true;

    this.expanded = false;
    this.element = el(
      "div",
      {
        class: "device-item",
        on: {
          click: (e) => {
            if (this.properties.contains(e.target)) return; // inside the properties a tap is not a tap on the item
            if (this.element.classList.contains("is-selecting")) {
              if (this.checkbox.contains(e.target)) return; // the checkbox's own handler
              // A touch or click has a position: the strip up to just past the checkbox is its touch area. One from the
              // keyboard (no position) is on the name, which is the other area.
              const strip = this.checkbox.getBoundingClientRect().right + CHECK_STRIP_EXTRA;
              if (e.detail > 0 && e.clientX <= strip) this.checkbox.click();
              else if (this.reachable) onOpen(device.id);
            } else {
              this.setExpanded(!this.expanded);
              setViewState(`device/${device.id}/expanded`, this.expanded); // kept for the session
            }
          },
        },
      },
      el(
        "div",
        { class: "device-item-header" },
        this.checkbox,
        this.title,
        this.dot,
        el("span", { class: this.reachable ? "device-item-status is-connected" : "device-item-status is-disconnected" }, this.reachable ? "Connected" : "Disconnected"),
      ),
      this.properties,
    );
    // Unless the list says how to start, a device starts as the user last left it, or else by whether it is connected.
    this.setExpanded(expanded ?? getViewState(`device/${device.id}/expanded`, this.reachable));
  }

  /** Show or fold away the properties below the name. */
  setExpanded(expanded) {
    this.expanded = expanded;
    this.element.classList.toggle("is-expanded", expanded);
    this.title.setAttribute("aria-expanded", String(expanded));
    this.properties.inert = !expanded; // folded away: out of the tab order and hidden from assistive tech
  }

  /** Show or hide the checkbox. */
  setSelecting(selecting) {
    this.element.classList.toggle("is-selecting", selecting);
    this.checkbox.inert = !selecting; // hidden: out of the tab order and hidden from assistive tech
  }

  /** Show a dot in `color` ("#rrggbb") at the right of the name, or hide it (null). */
  setSceneColor(color) {
    this.dot.hidden = color == null;
    this.dot.style.background = color ?? "";
  }

  /** Check or uncheck it, without calling onCheckedChange. */
  setChecked(checked) {
    this.checked = checked;
    this.checkbox.setAttribute("aria-checked", String(checked));
  }
}
