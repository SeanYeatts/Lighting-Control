import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";
import { DeviceList } from "../components/DeviceList.js";
import { devices } from "../devices.js";

export class DevicesPage extends Page {
  constructor() {
    super({ id: "devices", label: "Devices", icon: ICONS.devices });
  }

  render() {
    // A plain list of the devices and how they are connected. Its checkboxes (for picking several devices
    // for a workflow) stay hidden until something puts the list in selection mode: list.setSelecting(true).
    const list = new DeviceList(devices);
    return [el("h1", {}, "Devices"), list.element];
  }
}
