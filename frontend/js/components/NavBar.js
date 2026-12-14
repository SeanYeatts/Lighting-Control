import { el } from "../dom.js";
import { NavButton } from "./NavButton.js";

/** The bottom navigation bar: one NavButton per Page, in the order given. */
export class NavBar {
  /**
   * @param {import("./Page.js").Page[]} pages
   * @param {(pageId: string) => void} onSelect  called with the id of the tapped page
   */
  constructor(pages, onSelect) {
    this.buttons = pages.map((page) => new NavButton(page, onSelect));
    this.element = el(
      "nav",
      { class: "navbar", "aria-label": "Primary" },
      this.buttons.map((b) => b.element),
    );
  }

  /** Make the button for a page active or inactive. */
  setEnabled(pageId, enabled) {
    this.buttons.find((b) => b.pageId === pageId)?.setEnabled(enabled);
  }

  /** Highlight the button for the page that is currently showing. */
  setActive(pageId) {
    for (const button of this.buttons) button.setActive(button.pageId === pageId);
  }
}
