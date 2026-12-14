import { el, svg } from "../dom.js";
import { ICONS } from "../icons.js";
import { ToggleSwitch } from "./ToggleSwitch.js";
import { getViewState, setViewState } from "../viewState.js";

/**
 * The frame every automation property shares: a small label above the property's control.
 * @param {string} label
 * @param {Node} control
 */
export function automationProperty(label, control) {
  return el("div", { class: "automation-property" }, el("h4", { class: "automation-property-label" }, label), control);
}

/**
 * A property that is just an on/off switch: the label on the left and a pill switch on the right.
 * @param {string} label
 * @param {boolean} checked  whether it starts on
 * @param {(checked: boolean) => void} onChange  the user switched it
 * @param {{ icon?: string }} [options]  `icon`: the name of an icon (see icons.js) shown at the end of the label
 * @returns {{ element: HTMLElement, toggle: ToggleSwitch }}
 */
export function toggleProperty(label, checked, onChange, { icon } = {}) {
  const toggle = new ToggleSwitch({ label, checked, onChange });
  const element = el(
    "div",
    { class: "automation-property is-toggle" },
    el("span", { class: "automation-property-label" }, label, icon && svg(ICONS[icon])),
    toggle.element,
  );
  return { element, toggle };
}

let collapsibles = 0; // makes each collapsible property's ids unique

/**
 * A property whose control is big (a carousel), so it starts folded away: just a row with the label
 * on the left and the current value on the right. Tapping the row unfolds the control below it, and
 * tapping again folds it away.
 * @param {string} label
 * @param {Node} control
 * @param {string} summary  the current value, as shown in the folded row
 * @param {{ stateKey?: string }} [options]  `stateKey`: a name for this property (unique in the app), so it is still unfolded or
 *   folded when the page is opened again later in the session (see viewState.js)
 * @returns {{ element: HTMLElement, setSummary: (summary: string) => void }}
 */
export function collapsibleProperty(label, control, summary, { stateKey = null } = {}) {
  const bodyId = `automation-property-body-${++collapsibles}`;
  const summaryNode = el("span", { class: "automation-property-summary" }, summary);
  const header = el(
    "button",
    { type: "button", class: "automation-property-header", "aria-expanded": "false", "aria-controls": bodyId },
    el("span", { class: "automation-property-label" }, label),
    summaryNode,
  );
  // The control grows and shrinks with a grid row from 0fr to 1fr, so the height animates without being measured.
  const body = el(
    "div",
    { class: "automation-property-body", id: bodyId, inert: true },
    el("div", { class: "automation-property-body-inner" }, control),
  );
  const element = el("div", { class: "automation-property is-collapsible" }, header, body);

  const setExpanded = (expanded) => {
    header.setAttribute("aria-expanded", String(expanded));
    element.classList.toggle("is-expanded", expanded);
    body.inert = !expanded; // folded away: out of the tab order and hidden from assistive tech
  };
  header.addEventListener("click", () => {
    const expanded = header.getAttribute("aria-expanded") !== "true";
    setExpanded(expanded);
    if (stateKey) setViewState(stateKey, expanded);
  });
  if (stateKey && getViewState(stateKey, false)) setExpanded(true);

  return { element, setSummary: (text) => (summaryNode.textContent = text) };
}

/**
 * A group of properties that can be hidden: they fold away to nothing, with a short animation, and
 * come back as they were (a property that was unfolded is still unfolded). While they are hidden
 * they can't be reached by touch, keyboard or assistive tech.
 * @param {...Node} properties
 * @returns {{ element: HTMLElement, setHidden: (hidden: boolean) => void }}
 */
export function hideableProperties(...properties) {
  // Like the collapsible properties, this uses a grid row going between 1fr and 0fr, so the height animates without being measured.
  const element = el("div", { class: "automation-hideable" }, el("div", { class: "automation-hideable-inner" }, properties));
  return {
    element,
    setHidden: (hidden) => {
      element.classList.toggle("is-hidden", hidden);
      element.inert = hidden;
    },
  };
}
