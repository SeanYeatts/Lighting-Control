import { el } from "../dom.js";

/**
 * An automation property, shown as a section under a "Devices" heading in the same format as
 * the "Time" one: the list of all devices, each with a circular checkbox on its left, for choosing
 * the devices the automation applies to. Any number can be checked. The whole row is the checkbox,
 * so pressing the name works too. A device that can't be reached is listed but can't be checked.
 */
export class DevicesProperty {
  /**
   * @param {object} options
   * @param {{ id: string, name: string, reachable?: boolean }[]} options.devices  every device, in the order to list them
   * @param {string[]} [options.checkedIds]  the devices that start checked
   * @param {(deviceId: string, checked: boolean) => void} [options.onChange]  the user checked or unchecked one
   */
  constructor({ devices, checkedIds = [], onChange = () => {} }) {
    this.element = el(
      "div",
      { class: "automation-section" },
      el("h3", { class: "automation-section-label" }, "Devices"),
      el(
        "div",
        { class: "automation-property-devices", role: "group", "aria-label": "Devices" },
        devices.map((device) => {
          const row = el(
            "button",
            {
              type: "button",
              class: "device-check",
              role: "checkbox",
              "aria-checked": String(checkedIds.includes(device.id)),
              disabled: device.reachable === false,
            },
            el("span", { class: "device-check-circle" }),
            el("span", { class: "device-check-name" }, device.name),
          );
          row.addEventListener("click", () => {
            const checked = row.getAttribute("aria-checked") !== "true";
            row.setAttribute("aria-checked", String(checked));
            onChange(device.id, checked);
          });
          return row;
        }),
      ),
    );
  }
}
