import { el } from "../dom.js";

/**
 * Top-level component: one navigable page, reached from a button on the nav bar.
 *
 * Subclass it, pass the nav metadata to super(), and implement render():
 *
 *   export class FooPage extends Page {
 *     constructor() { super({ id: "foo", label: "Foo", icon: ICONS.foo }); }
 *     render() { return [el("h1", {}, "Foo")]; }
 *   }
 *
 * Then add an instance to js/pages/index.js. The nav bar button and the
 * #/foo route are created from that list; nothing else needs to change.
 */
export class Page {
  /**
   * @param {object} meta
   * @param {string} meta.id     route name, used in the URL (#/id)
   * @param {string} meta.label  text on the nav button
   * @param {string} meta.icon   inner SVG markup for the nav button (see icons.js)
   */
  constructor({ id, label, icon }) {
    this.id = id;
    this.label = label;
    this.icon = icon;
    this.element = null;
    this.availabilityListeners = [];
  }

  /**
   * Whether the page can be used right now. Its nav button is inactive, and the page cannot be opened, while this
   * is false. Subclasses that are sometimes pointless to open override it, and call availabilityChanged() when the
   * answer may have changed.
   */
  isAvailable() {
    return true;
  }

  /** Call `listener` when isAvailable() may have changed (used by the app to update the nav bar). */
  onAvailabilityChange(listener) {
    this.availabilityListeners.push(listener);
  }

  /** Tell whoever is listening that isAvailable() may have changed. */
  availabilityChanged() {
    this.availabilityListeners.forEach((listener) => listener());
  }

  /** Return the page's content as a Node or an array of Nodes. Subclasses must override. */
  render() {
    throw new Error(`${this.constructor.name} must implement render()`);
  }

  /** Lifecycle hooks, called after the page is added to / before it is removed from the DOM. */
  onShow() {}
  onHide() {}

  /** Build the page and put it in `container`, replacing whatever was there. */
  mount(container) {
    this.element = el("section", { class: "page", "data-page": this.id }, this.render());
    container.replaceChildren(this.element);
    this.onShow();
  }

  unmount() {
    if (!this.element) return;
    this.onHide();
    this.element.remove();
    this.element = null;
  }
}
