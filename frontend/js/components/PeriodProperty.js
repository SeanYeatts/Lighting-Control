import { el } from "../dom.js";
import { AUTOMATION_PERIODS } from "../config.js";
import { collapsibleProperty } from "./AutomationProperty.js";
import { WheelPicker } from "./WheelPicker.js";

const summary = (minutes) => `${minutes} min`;

/**
 * An automation property: how often it updates, in minutes, picked on a carousel of AUTOMATION_PERIODS.
 * It starts folded away, as a row showing the period ("5 min"); tapping the row unfolds the carousel.
 */
export class PeriodProperty {
  /**
   * @param {object} options
   * @param {number} options.period  minutes; one of AUTOMATION_PERIODS
   * @param {string} [options.stateKey]  names the property for viewState.js, so it keeps its folding for the session
   * @param {(period: number) => void} [options.onChange]  the user changed it
   */
  constructor({ period, stateKey = null, onChange = () => {} }) {
    const wheel = new WheelPicker({
      label: "Period in minutes",
      values: AUTOMATION_PERIODS.map((minutes) => ({ value: minutes, text: String(minutes) })),
      selected: period,
      onChange: (minutes) => {
        property.setSummary(summary(minutes));
        onChange(minutes);
      },
    });
    const property = collapsibleProperty(
      "Period",
      el("div", { class: "period-property" }, wheel.element, el("span", { class: "period-unit", "aria-hidden": "true" }, "minutes")),
      summary(period),
      { stateKey },
    );
    this.element = property.element;
  }
}
