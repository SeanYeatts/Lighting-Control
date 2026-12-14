import { el } from "../dom.js";
import { NavBar } from "./NavBar.js";
import { Router } from "../router.js";

/**
 * Root component. Lays out the scrolling content area and the nav bar, and
 * shows whichever Page the router says is current.
 */
export class App {
  /**
   * @param {HTMLElement} root  element to build the app inside
   * @param {import("./Page.js").Page[]} pages  in nav-bar order; the first is the landing page
   */
  constructor(root, pages) {
    this.pages = new Map(pages.map((page) => [page.id, page]));
    this.currentPage = null;

    this.view = el("main", { class: "view" });
    this.router = new Router(pages.map((p) => p.id), (id) => this.show(id));
    this.navBar = new NavBar(pages, (id) => this.router.navigate(id));

    for (const page of pages) page.onAvailabilityChange(() => this.#updateNav(page));
    pages.forEach((page) => this.#updateNav(page));

    root.replaceChildren(this.view, this.navBar.element);
  }

  /** Bring a page's nav button in line with whether the page can be used. */
  #updateNav(page) {
    this.navBar.setEnabled(page.id, page.isAvailable());
  }

  start() {
    this.router.start();
  }

  show(pageId) {
    const next = this.pages.get(pageId);
    if (next === this.currentPage) return;
    if (!next.isAvailable()) {
      // Reached by a typed or old address, or the back button: go to the landing page instead.
      this.router.navigate(this.router.routes[0]);
      return;
    }

    this.currentPage?.unmount();
    next.mount(this.view);
    this.view.scrollTop = 0;
    this.currentPage = next;
    this.navBar.setActive(pageId);
  }
}
