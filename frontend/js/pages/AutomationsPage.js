import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";
import { AutomationList } from "../components/AutomationList.js";
import { automations } from "../automations.js";

export class AutomationsPage extends Page {
  constructor() {
    super({ id: "automations", label: "Automations", icon: ICONS.automations });
  }

  render() {
    // The list shows the states as last known straight away, then the saved ones are read from the
    // server. If they differ it is drawn again. If the server can't be reached, the list stays as it is.
    const list = new AutomationList(automations);
    automations
      .refresh()
      .then((changed) => changed && list.rebuild())
      .catch((e) => console.error(e));

    return [
      el("h1", {}, "Automations"),
      list.element,
    ];
  }
}
