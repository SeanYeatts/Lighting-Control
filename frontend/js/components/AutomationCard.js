import { el, svg } from "../dom.js";
import { ICONS } from "../icons.js";
import { devices } from "../devices.js";
import { getViewState, setViewState } from "../viewState.js";
import { ToggleSwitch } from "./ToggleSwitch.js";
import { hideableProperties, toggleProperty } from "./AutomationProperty.js";
import { TimeProperty } from "./TimeProperty.js";
import { PeriodProperty } from "./PeriodProperty.js";
import { DevicesProperty } from "./DevicesProperty.js";

/**
 * One automation: its icon and name on the left and a pill switch on the right that turns it on and
 * off, with a line describing it underneath. The icon is animated with the switch: the sun's
 * rays (sunrise or sunset) extend to full length when the automation is on and retract when it is off. Tapping anywhere else on the card (the switch and the
 * properties excepted) expands the automation's properties below that, within the card, and
 * tapping again folds them away.
 *
 * The properties are the automation's settings. Under a "Time" heading: whether it follows the
 * local sunrise (or sunset), the time of day it runs (see TimeProperty) and how often it updates
 * (PeriodProperty); while it follows the sun the last two are ignored and hidden. Then
 * the devices it applies to (DevicesProperty).
 */
export class AutomationCard {
  /**
   * @param {{ id: string, name: string, icon?: string, description?: string, enabled: boolean, followSun: boolean, sunEvent: "sunrise" | "sunset", time: string, period: number, deviceIds: string[] }} automation
   * @param {object} [handlers]
   * @param {(id: string, enabled: boolean) => void} [handlers.onToggle]  the user switched it
   * @param {(id: string, follow: boolean) => void} [handlers.onFollowSunChange]  the user switched "Use local sunrise" (or sunset)
   * @param {(id: string, time: string) => void} [handlers.onTimeChange]  the user set the time of day ("HH:MM", 24-hour)
   * @param {(id: string, period: number) => void} [handlers.onPeriodChange]  the user set the period (minutes)
   * @param {(id: string, deviceId: string, included: boolean) => void} [handlers.onDeviceChange]  the user checked or unchecked a device
   */
  constructor(automation, { onToggle = () => {}, onFollowSunChange = () => {}, onTimeChange = () => {}, onPeriodChange = () => {}, onDeviceChange = () => {} } = {}) {
    this.automationId = automation.id;
    this.toggle = new ToggleSwitch({
      label: automation.name,
      checked: automation.enabled,
      onChange: (enabled) => {
        this.element.classList.toggle("is-on", enabled); // drives the icon's animation
        onToggle(automation.id, enabled);
      },
    });

    const icon = automation.icon && ICONS[automation.icon] ? svg(ICONS[automation.icon]) : null;
    icon?.classList.add("automation-card-icon");

    // The name is a button, for keyboard and assistive tech; for touch the whole card is the target
    // (see the click handler below), so a click on the name just bubbles up to it.
    const propertiesId = `automation-properties-${automation.id}`;
    const descriptionId = `automation-description-${automation.id}`;
    this.label = el(
      "button",
      {
        type: "button",
        class: "automation-card-label",
        "aria-expanded": "false",
        "aria-controls": propertiesId,
        "aria-describedby": automation.description ? descriptionId : null,
      },
      automation.name,
    );
    const description = automation.description && el("p", { class: "automation-card-description", id: descriptionId }, automation.description);

    const time = new TimeProperty({
      stateKey: `automation/${automation.id}/time`,
      time: automation.time,
      meridiem: automation.sunEvent === "sunset" ? "PM" : "AM", // a sunrise is in the morning, a sunset in the evening
      onChange: (t) => onTimeChange(automation.id, t) });
    const period = new PeriodProperty({ stateKey: `automation/${automation.id}/period`, period: automation.period, onChange: (p) => onPeriodChange(automation.id, p) });
    // While it follows the sun the time and period are ignored, so they are not shown at all.
    const manual = hideableProperties(time.element, period.element);
    manual.setHidden(automation.followSun);
    const follow = toggleProperty(
      `Use local ${automation.sunEvent}`,
      automation.followSun,
      (following) => {
        manual.setHidden(following);
        onFollowSunChange(automation.id, following);
      },
      { icon: "location" }, // following the sun uses the device's location
    );

    // The properties grow and shrink with a grid row from 0fr to 1fr, so the height animates without being measured.
    this.properties = el(
      "div",
      { class: "automation-card-properties", id: propertiesId, inert: true },
      el(
        "div",
        { class: "automation-card-properties-inner" },
        el("div", { class: "automation-section" }, el("h3", { class: "automation-section-label" }, "Time"), follow.element, manual.element),
        new DevicesProperty({
          devices: devices.visible(),
          checkedIds: automation.deviceIds,
          onChange: (deviceId, included) => onDeviceChange(automation.id, deviceId, included),
        }).element,
      ),
    );

    this.expanded = false;
    this.stateKey = `automation/${automation.id}/expanded`;
    this.element = el(
      "div",
      {
        class: ["automation-card", automation.enabled && "is-on"].filter(Boolean).join(" "),
        on: {
          click: (e) => {
            // The switch and the properties have their own jobs; only the rest of the card expands it.
            if (!this.toggle.element.contains(e.target) && !this.properties.contains(e.target)) {
              this.setExpanded(!this.expanded);
              setViewState(this.stateKey, this.expanded); // so it is still unfolded (or folded) when the page is opened again
            }
          },
        },
      },
      // The top of the card, shown whether it is folded or not: the icon, name and description on the
      // left and the switch on the right, centred vertically against all of that, not just the name.
      el(
        "div",
        { class: "automation-card-header" },
        el(
          "div",
          { class: "automation-card-text" },
          // The icon sits inline with the name. It is decoration (the name says it all), and a tap on it is a tap on the card.
          el("span", { class: "automation-card-title" }, icon, this.label),
          description,
        ),
        this.toggle.element,
      ),
      this.properties,
    );
    // The card is not in the page yet, so this does not animate: it simply starts unfolded if it was left that way.
    if (getViewState(this.stateKey, false)) this.setExpanded(true);
  }

  /** Show or fold away the properties below the name. */
  setExpanded(expanded) {
    this.expanded = expanded;
    this.element.classList.toggle("is-expanded", expanded);
    this.label.setAttribute("aria-expanded", String(expanded));
    this.properties.inert = !expanded; // folded away: out of the tab order and hidden from assistive tech
  }
}
