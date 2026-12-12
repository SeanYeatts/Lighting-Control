import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";

export class AutomationsPage extends Page {
  constructor() {
    super({ id: "automations", label: "Automations", icon: ICONS.automations });
  }

  render() {
    return [
      el("h1", {}, "Automations"),
      el("p", { class: "placeholder" }, "Schedules and rules for your lights will go here."),
    ];
  }
}
