import { el } from "../dom.js";
import { collapsibleProperty } from "./AutomationProperty.js";
import { WheelPicker } from "./WheelPicker.js";

const HOURS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, text: String(i + 1) })); // 1-12
const MINUTES = Array.from({ length: 60 }, (_, i) => ({ value: i, text: String(i).padStart(2, "0") })); // 00-59
const summary = ({ hour, minute, meridiem }) => `${hour}:${String(minute).padStart(2, "0")} ${meridiem}`;
const MERIDIEMS = ["AM", "PM"].map((m) => ({ value: m, text: m }));

/** "HH:MM" (24-hour, as stored) to the pieces of a 12-hour clock. 00:xx is 12 AM and 12:xx is 12 PM. */
const to12Hour = (time) => {
  const [h, m] = time.split(":").map(Number);
  return { hour: h % 12 || 12, minute: m, meridiem: h >= 12 ? "PM" : "AM" };
};

/** The pieces of a 12-hour clock to "HH:MM". */
const to24Hour = ({ hour, minute, meridiem }) =>
  `${String((hour % 12) + (meridiem === "PM" ? 12 : 0)).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

/**
 * An automation property: the time of day it runs, picked in 12-hour format on three carousels:
 * hour, minute and AM / PM. Each has two ends and doesn't wrap round. With `meridiem` given, the
 * time is fixed to that half of the day (a sunrise is always AM, a sunset always PM) and AM / PM is
 * shown as plain text, not a carousel. It starts folded away, as a row
 * showing the time ("6:30 AM"); tapping the row unfolds the carousels. The time is kept as "HH:MM"
 * on a 24-hour clock.
 */
export class TimeProperty {
  /**
   * @param {object} options
   * @param {string} options.time  "HH:MM", 24-hour
   * @param {string} [options.stateKey]  names the property for viewState.js, so it keeps its folding for the session
   * @param {"AM" | "PM"} [options.meridiem]  fix the time to this half of the day (default: free to choose either)
   * @param {(time: string) => void} [options.onChange]  the user changed it
   */
  constructor({ time, stateKey = null, meridiem: fixed = null, onChange = () => {} }) {
    const start = { ...to12Hour(time), ...(fixed && { meridiem: fixed }) };
    const picked = () => ({ hour: hour.value, minute: minute.value, meridiem: meridiem.value });
    const changed = () => {
      property.setSummary(summary(picked()));
      onChange(to24Hour(picked()));
    };
    const hour = new WheelPicker({ label: "Hour", values: HOURS, selected: start.hour, onChange: changed });
    const minute = new WheelPicker({ label: "Minute", values: MINUTES, selected: start.minute, onChange: changed });
    // Free to choose: a carousel. Fixed: just the letters, so nothing suggests a choice.
    const meridiem = fixed
      ? { value: fixed, element: el("span", { class: "time-meridiem" }, fixed) }
      : new WheelPicker({ label: "AM or PM", values: MERIDIEMS, selected: start.meridiem, onChange: changed });

    const property = collapsibleProperty(
      "Time of day",
      el(
        "div",
        { class: "time-property", role: "group", "aria-label": "Time of day" },
        hour.element,
        el("span", { class: "time-separator", "aria-hidden": "true" }, ":"),
        minute.element,
        meridiem.element,
      ),
      summary(start),
      { stateKey },
    );
    this.element = property.element;
  }
}
