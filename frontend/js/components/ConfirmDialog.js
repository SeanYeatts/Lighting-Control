import { el } from "../dom.js";

const FADE_MS = 150; // keep in step with confirm-dialog.css

/**
 * Ask the user to confirm something that can't be undone, in a modal over the whole app: a dimmed backdrop and a
 * small card, in the vertical middle of the screen, with a title, a message (and, if given, something to show what is affected), and a Cancel and a
 * confirm button (red, like the "Restore defaults" button when it is armed). Resolves to true if they confirm,
 * and to false if they cancel, press Escape or touch the backdrop.
 *
 * @param {object} options
 * @param {string} options.title
 * @param {string} [options.message]
 * @param {Node} [options.detail]  shown between the message and the buttons
 * @param {string} [options.confirmLabel]  default "Erase"
 * @returns {Promise<boolean>}
 */
export function confirmDialog({ title, message = "", detail = null, confirmLabel = "Remove" }) {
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

    const cancel = el("button", { type: "button", class: "confirm-dialog-button", on: { click: () => finish(false) } }, "Cancel");
    const confirm = el("button", { type: "button", class: "confirm-dialog-button is-danger", on: { click: () => finish(true) } }, confirmLabel);
    const titleId = `confirm-dialog-title-${Math.random().toString(36).slice(2, 8)}`;
    const overlay = el(
      "div",
      {
        class: "confirm-dialog-backdrop",
        on: {
          // A touch that ends over the backdrop cancels it, but not the end of the very press that brought the dialog up
          // (a held tile is erased while the finger is still down, so it may lift over the backdrop).
          click: (e) => {
            if (e.target === overlay && performance.now() - opened > 400) finish(false);
          },
        },
      },
      el(
        "div",
        { class: "confirm-dialog", role: "alertdialog", "aria-modal": "true", "aria-labelledby": titleId, tabindex: "-1" },
        el("h2", { class: "confirm-dialog-title", id: titleId }, title),
        message && el("p", { class: "confirm-dialog-message" }, message),
        detail,
        el("div", { class: "confirm-dialog-actions" }, cancel, confirm),
      ),
    );

    // Escape cancels; Tab stays between the two buttons.
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      } else if (e.key === "Tab") {
        e.preventDefault();
        (document.activeElement === cancel ? confirm : cancel).focus(); // from the dialog itself it goes to Cancel
      }
    };
    document.addEventListener("keydown", onKey, true);

    const previouslyFocused = document.activeElement;
    document.body.append(overlay);
    overlay.offsetWidth; // let the starting look register, so it fades in
    overlay.classList.add("is-open");
    // The dialog takes the focus, not a button: a button focused this way shows a ring that looks like a border.
    // Tab then goes to Cancel first, the safe choice.
    overlay.firstElementChild.focus({ preventScroll: true });
  });
}
