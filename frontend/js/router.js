/**
 * Hash-based routing: #/home, #/devices, #/colors, ...
 * Keeping the page in the URL means reloads and the back button land on the right page.
 */
export class Router {
  /**
   * @param {string[]} routes         valid page ids; the first is the default
   * @param {(pageId: string) => void} onChange  called whenever the current page changes
   */
  constructor(routes, onChange) {
    this.routes = routes;
    this.onChange = onChange;
  }

  /** The page id in the current URL, or the default if it is missing/unknown. */
  current() {
    const id = location.hash.replace(/^#\/?/, "");
    return this.routes.includes(id) ? id : this.routes[0];
  }

  navigate(id) {
    location.hash = `/${id}`; // fires "hashchange" when the page actually changes
  }

  start() {
    window.addEventListener("hashchange", () => this.onChange(this.current()));
    this.onChange(this.current());
  }
}
