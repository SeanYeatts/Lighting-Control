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

    root.replaceChildren(this.view, this.navBar.element);
  }

  start() {
    this.router.start();
  }

  show(pageId) {
    const next = this.pages.get(pageId);
    if (next === this.currentPage) return;

    this.currentPage?.unmount();
    next.mount(this.view);
    this.view.scrollTop = 0;
    this.currentPage = next;
    this.navBar.setActive(pageId);
  }
}
