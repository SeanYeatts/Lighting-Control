import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";

export class DevicesPage extends Page {
  constructor() {
    super({ id: "devices", label: "Devices", icon: ICONS.devices });
  }

  render() {
    return [
      el("h1", {}, "Devices"),
      el("p", { class: "placeholder" }, "Your devices will be listed here."),
    ];
  }
}
