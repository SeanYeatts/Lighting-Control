import { el, svg } from "../dom.js";

/** One button in the nav bar. Built from a Page's id, label and icon. */
export class NavButton {
  /**
   * @param {import("./Page.js").Page} page
   * @param {(pageId: string) => void} onSelect  called when the button is tapped
   */
  constructor(page, onSelect) {
    this.pageId = page.id;
    this.element = el(
      "button",
      { type: "button", class: "nav-item", on: { click: () => onSelect(page.id) } },
      svg(page.icon),
      el("span", {}, page.label),
    );
  }

  /** An inactive button can't be pressed and is shown faded. */
  setEnabled(enabled) {
    this.element.disabled = !enabled;
  }

  setActive(active) {
    if (active) this.element.setAttribute("aria-current", "page");
    else this.element.removeAttribute("aria-current");
  }
}
