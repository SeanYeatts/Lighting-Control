import { el } from "../dom.js";

const FADE_MS = 120; // keep in step with context-menu.css
const GAP = 6; // px between the anchor and the menu
const MARGIN = 8; // px kept clear of the screen's edges

/**
 * Show a small menu next to `anchor` (an element, such as a tile that was held down), over the whole app: a
 * lightly dimmed backdrop and a card of choices, below the anchor or, if there is no room there, above it. Resolves
 * to the `id` of the choice that was pressed, or to null if the menu was dismissed (a touch on the backdrop, or Escape).
 *
 * @param {object} options
 * @param {Element} options.anchor
 * @param {string} [options.label]  accessible name of the menu
 * @param {{ id: string, label: string, danger?: boolean }[]} options.items
 * @returns {Promise<string | null>}
 */
export function contextMenu({ anchor, label = "Options", items }) {
  return new Promise((resolve) => {
    const opened = performance.now();
    let settled = false;
    const finish = (answer) => {
      if (settled) return;
      settled = true;
      document.removeEventListener("keydown", onKey, true);
      overlay.classList.remove("is-open");
      setTimeout(() => {
        overlay.remove();
        previouslyFocused?.focus?.({ preventScroll: true });
      }, FADE_MS);
      resolve(answer);
    };

    const buttons = items.map((item) =>
      el(
        "button",
        { type: "button", role: "menuitem", class: item.danger ? "context-menu-item is-danger" : "context-menu-item", on: { click: () => finish(item.id) } },
        item.label,
      ),
    );
    const menu = el("div", { class: "context-menu", role: "menu", "aria-label": label, tabindex: "-1" }, buttons);
    const overlay = el(
      "div",
      {
        class: "context-menu-backdrop",
        on: {
          // A touch that ends over the backdrop dismisses the menu, but not the end of the very press that brought it
          // up (a tile is held down, and the finger may lift over the backdrop).
          click: (e) => {
            if (e.target === overlay && performance.now() - opened > 400) finish(null);
          },
          contextmenu: (e) => e.preventDefault(),
        },
      },
      menu,
    );

    // Escape dismisses; the arrow keys and Tab move between the choices.
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finish(null);
      } else if (e.key === "Tab" || e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const i = buttons.indexOf(document.activeElement);
        const step = e.key === "ArrowUp" || (e.key === "Tab" && e.shiftKey) ? -1 : 1;
        buttons[(i + step + buttons.length) % buttons.length].focus();
      }
    };
    document.addEventListener("keydown", onKey, true);

    const previouslyFocused = document.activeElement;
    document.body.append(overlay);

    // Place it: as wide as the anchor (at least a minimum), lined up with its left edge but kept on the screen.
    const rect = anchor.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(Math.max(rect.width, 176), viewportWidth - 2 * MARGIN);
    const height = menu.offsetHeight;
    const left = Math.min(Math.max(rect.left, MARGIN), viewportWidth - width - MARGIN);
    const below = rect.bottom + GAP + height <= viewportHeight - MARGIN;
    const top = below ? rect.bottom + GAP : Math.max(MARGIN, rect.top - GAP - height);
    menu.style.width = `${width}px`;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.transformOrigin = `${below ? "top" : "bottom"} left`;

    overlay.offsetWidth; // let the starting look register, so it fades in
    overlay.classList.add("is-open");
    menu.focus({ preventScroll: true }); // the menu itself, not a choice, so no ring shows until the keyboard moves to one
  });
}
