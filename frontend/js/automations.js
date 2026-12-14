// The app's automations, shared by every page that shows them.
//
// An automation has two parts. Its *definition* (name, icon, description, which solar event it can
// follow) is part of the app and is listed at the bottom of this file. Its *state* (whether it is
// on, whether it follows the sun, its time of day and period, and the devices it applies to) is what
// the user sets, and is saved on the server, one record per automation, much like the presets (see
// api.js). Every change is saved as it is made; refresh() reads the saved states back.

import { AUTOMATION_PERIODS } from "./config.js";
import { cachedAutomationStates, loadAutomationStates, saveAutomationState } from "./api.js";

/** "HH:MM" moved into the half of the day its solar event belongs to: a sunrise is AM, a sunset PM. */
const inItsHalfOfDay = (time, sunEvent) => {
  const [hour, minute] = time.split(":").map(Number);
  return `${String((hour % 12) + (sunEvent === "sunset" ? 12 : 0)).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

/** What an automation is set to until it is changed. A definition can override any of it (see the list below). */
const DEFAULT_STATE = { enabled: false, followSun: false, time: "06:30", period: 15, deviceIds: [] };
const STATE_KEYS = Object.keys(DEFAULT_STATE);

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

class AutomationStore {
  /**
   * @param {{ id: string, name: string, icon?: string, description?: string, sunEvent?: "sunrise" | "sunset", enabled?: boolean, followSun?: boolean, time?: string, period?: number, deviceIds?: string[] }[]} definitions
   *   `icon` names an entry in icons.js, shown beside the name (none, if omitted); `sunEvent` (default
   *   sunrise) is the solar event it can follow. The rest is the state it starts from, in place of
   *   DEFAULT_STATE: `followSun` makes it follow the local sunrise or sunset, and while it is on `time` and
   *   `period` are ignored (they are kept, for when it is turned off); `time` is the time of day it runs,
   *   "HH:MM" on a 24-hour clock, kept in the morning for a sunrise and the evening for a sunset; `period` is
   *   how often it updates, in minutes (see AUTOMATION_PERIODS); `deviceIds` are the devices it applies to.
   */
  constructor(definitions) {
    this.defaults = new Map(); // id -> the state it has when nothing has been saved
    this.automations = definitions.map((definition) => {
      const automation = { ...DEFAULT_STATE, sunEvent: "sunrise", ...definition, deviceIds: [...(definition.deviceIds ?? [])] };
      this.#fixed(automation);
      this.defaults.set(automation.id, this.#stateOf(automation));
      return automation;
    });
    // Show the states as last known (if this page load has any yet) straight away.
    const known = cachedAutomationStates();
    if (known) this.#apply(known);
  }

  all() {
    return this.automations;
  }

  get(id) {
    return this.automations.find((a) => a.id === id);
  }

  /**
   * Read the saved states from the server and apply them, so the automations show what was saved. An
   * automation with nothing saved goes back to its default state. Resolves to true if anything
   * changed, so a page that is showing them knows to redraw; rejects if the server can't be reached,
   * and the automations then stay as they are.
   */
  async refresh() {
    return this.#apply(await loadAutomationStates());
  }

  setEnabled(id, enabled) {
    this.#edit(id, { enabled });
  }

  setFollowSun(id, followSun) {
    this.#edit(id, { followSun });
  }

  setTime(id, time) {
    this.#edit(id, { time });
  }

  setPeriod(id, period) {
    this.#edit(id, { period });
  }

  /** Make the automation apply to the device, or stop it applying. */
  setDevice(id, deviceId, included) {
    const { deviceIds } = this.get(id);
    this.#edit(id, { deviceIds: included ? [...new Set([...deviceIds, deviceId])] : deviceIds.filter((d) => d !== deviceId) });
  }

  /** Change part of an automation's state, and save it. A save that fails is kept and retried (see api.js). */
  #edit(id, changes) {
    const automation = this.get(id);
    Object.assign(automation, changes);
    this.#fixed(automation);
    saveAutomationState(id, this.#stateOf(automation)).catch((e) => console.error(e));
  }

  /** The part of an automation that is saved. */
  #stateOf(automation) {
    return Object.fromEntries(STATE_KEYS.map((key) => [key, Array.isArray(automation[key]) ? [...automation[key]] : automation[key]]));
  }

  /** Bring an automation's state in line with what is allowed, in place: the time in its half of the day. */
  #fixed(automation) {
    automation.time = inItsHalfOfDay(automation.time, automation.sunEvent);
    return automation;
  }

  /**
   * Set every automation to its saved state, or to its default if there is none. Fields that are missing
   * or not valid fall back to the default too. Returns whether anything changed.
   */
  #apply(states) {
    let changed = false;
    for (const automation of this.automations) {
      const before = JSON.stringify(this.#stateOf(automation));
      const saved = states[automation.id] ?? {};
      const next = { ...this.defaults.get(automation.id) };
      if (typeof saved.enabled === "boolean") next.enabled = saved.enabled;
      if (typeof saved.followSun === "boolean") next.followSun = saved.followSun;
      if (typeof saved.time === "string" && TIME.test(saved.time)) next.time = saved.time;
      if (AUTOMATION_PERIODS.includes(saved.period)) next.period = saved.period;
      if (Array.isArray(saved.deviceIds)) next.deviceIds = saved.deviceIds.filter((d) => typeof d === "string");
      Object.assign(automation, next);
      this.#fixed(automation);
      changed ||= JSON.stringify(this.#stateOf(automation)) !== before;
    }
    return changed;
  }
}

export const automations = new AutomationStore([
  { id: "sunrise-wakeup", name: "Sunrise Wakeup", icon: "sunrise", description: "Slowly illuminate the environment" },
  // The same, the other way round: it dims instead of brightening, in the evening.
  { id: "sunset-winddown", name: "Sunset Winddown", icon: "sunrise", sunEvent: "sunset", time: "20:00", description: "Slowly dim the environment" },
]);
