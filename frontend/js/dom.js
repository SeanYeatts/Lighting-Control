// Tiny DOM helpers shared by the components.

/**
 * Create an element.
 *   el("button", { class: "nav-item", type: "button", on: { click: fn } }, "Label", childNode)
 * Children can be strings, Nodes, arrays of those, or null/undefined/false (ignored).
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "on") for (const [type, fn] of Object.entries(value)) node.addEventListener(type, fn);
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return node;
}

/** Create a 24x24 icon <svg> from inner markup (trusted constants from icons.js only). */
export function svg(innerMarkup) {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${innerMarkup}</svg>`;
  return wrapper.firstElementChild;
}
