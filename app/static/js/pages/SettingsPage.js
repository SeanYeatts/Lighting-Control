import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";

export class SettingsPage extends Page {
  constructor() {
    super({ id: "settings", label: "Settings", icon: ICONS.settings });
  }

  render() {
    return [
      el("h1", {}, "Settings"),
      el("p", { class: "placeholder" }, "Settings will go here."),
    ];
  }
}
