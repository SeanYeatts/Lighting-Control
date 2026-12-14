import { el, svg } from "../dom.js";

/**
 * An icon over a line of text, each on a mask that keeps whatever is behind them (a level bar, a
 * photo, a gradient...) from running right up to them. Any icon and any text will do: the masks are
 * worked out from the content, not drawn by hand for it.
 *
 *  - The icon's mask is a halo that follows its contour. The icon's own shapes are drawn a second time
 *    underneath it, thickened by `--halo` on every side (a stroke with round joins, in the icon mask
 *    colour), so it fits whatever the icon looks like, and a filled icon and an outline icon alike.
 *  - The text's mask works the same way: the text is drawn a second time underneath itself, thickened by
 *    `--halo` on every side (a stroke around the letters), in the text mask colour, so it follows the shape
 *    of the letters, whatever the font, size or length.
 *
 * The look is set with CSS custom properties, from the label or anything around it (see masked-label.css):
 *   --icon-size  how big the icon is drawn (default 2em)         --halo       how far both halos reach (3.5px)
 *   --gap        space between the icon and the text (.7em)     --icon-mask  the icon halo's colour
 *   --name-mask  the text halo's colour (a see-through grey)
 * The icon and text are drawn in the current text colour. Both masks need a colour that suits what is behind them.
 */
export class MaskedLabel {
  /**
   * @param {object} options
   * @param {string} options.icon  the icon's inner markup: shapes in a 24x24 viewBox (see icons.js)
   * @param {string} options.text
   * @param {number} [options.outline]  for an icon that is drawn with a line and no fill: the line's width in px
   *   (default: the icon is filled in)
   */
  constructor({ icon, text, outline = null }) {
    // The icon's markup twice: the copy that is the mask, then the icon itself on top of it.
    this.icon = svg(`<g class="masked-label-halo">${icon}</g><g class="masked-label-art">${icon}</g>`);
    this.icon.classList.add("masked-label-icon");
    if (outline) {
      this.icon.classList.add("is-outlined");
      this.icon.style.setProperty("--outline", `${outline}px`);
    }
    // The text twice, in the same place: the copy that is the mask (hidden from assistive tech), then the text itself.
    this.text = el(
      "span",
      { class: "masked-label-text" },
      el("span", { class: "masked-label-text-halo", "aria-hidden": "true" }, text),
      el("span", { class: "masked-label-text-art" }, text),
    );
    this.element = el("span", { class: "masked-label" }, this.icon, this.text);
  }
}
