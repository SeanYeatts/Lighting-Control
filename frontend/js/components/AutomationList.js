import { el } from "../dom.js";
import { AutomationCard } from "./AutomationCard.js";

/**
 * A transparent card holding a vertical list of AutomationCards, one per automation in the store,
 * in the store's order. Every change made on a card is written back to the store, which saves it.
 * If the saved states are read again after the list was drawn, rebuild() draws it again from them.
 */
export class AutomationList {
  /** @param {import("../automations.js").automations} store  the shared automation data */
  constructor(store) {
    this.store = store;
    this.element = el("div", { class: "automation-list" });
    this.rebuild();
  }

  /** Draw the cards again from the store's current state. (Cards that were unfolded fold away.) */
  rebuild() {
    const store = this.store;
    this.cards = store.all().map(
      (a) =>
        new AutomationCard(a, {
          onToggle: (id, enabled) => store.setEnabled(id, enabled),
          onFollowSunChange: (id, follow) => store.setFollowSun(id, follow),
          onTimeChange: (id, time) => store.setTime(id, time),
          onPeriodChange: (id, period) => store.setPeriod(id, period),
          onDeviceChange: (id, deviceId, included) => store.setDevice(id, deviceId, included),
        }),
    );
    this.element.replaceChildren(...this.cards.map((c) => c.element));
  }
}
