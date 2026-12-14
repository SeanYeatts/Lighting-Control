import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";
import { ColorCard } from "../components/ColorCard.js";
import { PresetCard } from "../components/PresetCard.js";
import { cachedPresets, loadPresets, savePresets } from "../api.js";
import { devices } from "../devices.js";

export class ColorsPage extends Page {
  constructor() {
    super({ id: "colors", label: "Colors", icon: ICONS.colors });
    devices.onSelectionChange(() => this.availabilityChanged());
  }

  /** The wheel, slider and presets act on the devices in `targets()`, so with none (no device can be reached, or selection mode with none selected) there is nothing to do here. */
  isAvailable() {
    return devices.targets().length > 0;
  }

  render() {
    // The devices themselves aren't shown here. The wheel and presets act on every device that can be reached, or, if
    // the Home page is in selection mode, on the ones selected there (the selection lives in the shared store).
    // The wheel shows the colour of the device they are taken from (see the store's reference()), or rests at white with none.
    // The brightness slider is the devices' level, the same dimension as the level on the Home page's tiles: it shows the
    // level of that same device, and moving it sets the level of every device the page drives. It has no
    // effect on the colour, which is just what the wheel shows.
    const colorCard = new ColorCard(
      (color) => this.#setColor(color),
      (level) => this.#setLevel(level),
      { stateKey: "colors" }, // its mode and recent colours are still as they were when the page is opened again
    );
    const latest = devices.reference();
    colorCard.setTarget(latest?.color ?? null);
    colorCard.setLevel(latest?.level ?? 100);

    // Presets: "+" saves whatever colour the wheel shows; pressing a saved one applies it the
    // same way the wheel would (to the devices it drives) and moves the wheel's pip.
    const presetCard = new PresetCard({
      getColor: () => colorCard.color,
      onApply: (color) => {
        this.#setColor(color);
        colorCard.choose(color);
      },
      onChange: (presets) => savePresets(presets).catch((e) => console.error(e)),
    });
    // The saved presets live on the server. The row shows the last known presets straight away,
    // then refreshes them from the server. If the server can't be reached, the row stays exactly
    // as it is. Only if the presets have never been loaded does it stay empty (and inert, so a
    // save can't overwrite what the server has).
    const known = cachedPresets();
    if (known) presetCard.setPresets(known);
    loadPresets()
      .then((presets) => presetCard.setPresets(presets))
      .catch((e) => console.error(e));

    colorCard.append(presetCard.element); // the wheel, its buttons and the presets are one card
    return [el("h1", {}, "Colors"), colorCard.element];
  }

  /** Set the level of every device the page drives. */
  #setLevel(level) {
    for (const { id } of devices.targets()) devices.setLevel(id, level);
  }

  /** Set the colour of every device the page drives. */
  #setColor(color) {
    for (const { id } of devices.targets()) devices.setColor(id, color);
  }
}
