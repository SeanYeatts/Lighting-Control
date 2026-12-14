import { el } from "../dom.js";
import { cachedPresets, loadPresets, savePresets } from "../api.js";
import { MAX_SCENE_NAME } from "../config.js";
import { ColorCard } from "./ColorCard.js";
import { DeviceList } from "./DeviceList.js";
import { PresetCard } from "./PresetCard.js";

const SLIDE_MS = 300; // how long a panel takes to slide (keep in step with scene-editor.css)

/**
 * The steps of making a scene, as panels that slide up from the navigation bar over the page they are on, so the
 * page is never left:
 *
 *   1. Devices: the Devices page's list, in selection mode: every device with a circular checkbox. The strip of
 *      a device's card that holds the checkbox adds the device to the scene or takes it out. The rest of the card
 *      opens the colour panel for that one device:
 *        Color: the colour wheel, the brightness slider and the presets, as on the Colors page, titled with the device's
 *        name. It starts at the colour and brightness (level) the scene gives the device (for a new scene, the ones
 *        the device has now). "Done" keeps them for the device and includes the device in the scene; "Back" leaves it as it was.
 *      Each device in the scene has its own colour, shown as a dot on its card. "Next" (once there is at least
 *      one device) goes on to
 *   2. Name: a text field for the scene's name. "Done" makes the scene (once it has a name).
 *
 * "Back" on the name step slides it away to the devices, which keep what was chosen, so the steps can be gone
 * through in either direction as often as needed. Cancel (on the devices step) abandons it. The editor covers the
 * area above the nav bar, so the nav bar stays usable; going to another page also ends it, by the page calling
 * destroy().
 *
 * It can also edit a scene that exists (the `scene` option): the same steps, starting with that scene's devices
 * and colours and its name. The scene itself is not touched while it is being edited: everything is kept in the
 * steps and only handed over, as a new scene, by onDone. Cancelling (or leaving the page) just throws the steps
 * away, so the scene stays exactly as it was.
 */
export class SceneEditor {
  #devices; // the shared device data

  /**
   * @param {object} options
   * @param {import("../devices.js").devices} options.devices  the shared device data
   * @param {{ devices: { id: string, color: string, level: number }[], name: string }} [options.scene]  a scene to edit: the steps
   *   start with its devices, their colours and its name (default: a new scene)
   * @param {string} [options.defaultName]  the name a new scene starts with
   * @param {(scene: { devices: { id: string, color: string, level: number }[], name: string }) => void} options.onDone  the scene was made
   * @param {() => void} [options.onCancel]  it was cancelled
   */
  constructor({ devices, scene = null, defaultName = "", onDone, onCancel = () => {} }) {
    this.onDone = onDone;
    this.onCancel = onCancel;

    // Step 1: the devices, as on the Devices page, with its checkboxes showing. (Here the list only chooses: it
    // can't be reordered, and its devices start folded, as their properties are not what is being chosen.)
    this.deviceList = new DeviceList(devices, {
      reorderable: false,
      hideUnreachable: true, // unless the "Show unreachable devices" setting is on
      expanded: false,
      onSelectionChange: () => this.#devicesChanged(),
      onOpen: (id) => this.#openColor(id),
    });
    this.deviceList.setSelecting(true);
    this.#devices = devices;
    // The colour each device gets: the scene's, or else the one the device has now.
    this.colors = new Map(devices.all().map((d) => [d.id, d.color ?? "#ffffff"]));
    this.levels = new Map(devices.all().map((d) => [d.id, d.level ?? 100])); // and the brightness (its level)
    // Devices in the scene that the list doesn't offer (unreachable ones left out by the setting) can't be
    // unchecked here, so they stay in the scene, with their colours.
    this.keptIds = [];
    if (scene) {
      for (const { id, color, level } of scene.devices) {
        this.colors.set(id, color);
        if (level != null) this.levels.set(id, level); // (a scene saved before levels has none: the device's own)
      }
      const ids = scene.devices.map((d) => d.id);
      this.deviceList.setSelectedIds(ids);
      this.keptIds = ids.filter((id) => !this.deviceList.item(id));
    }
    this.next = this.#button("Next", () => this.#setStep(1), { primary: true });
    this.#devicesChanged(); // sets Next (disabled until a device is chosen) and the dots

    // A device's colour panel: the colour wheel and the presets, as on the Colors page.
    this.colorCard = new ColorCard(() => {});
    const presetCard = new PresetCard({
      getColor: () => this.colorCard.color,
      onApply: (color) => this.colorCard.choose(color),
      onChange: (presets) => savePresets(presets).catch((e) => console.error(e)),
    });
    const known = cachedPresets();
    if (known) presetCard.setPresets(known);
    loadPresets()
      .then((presets) => presetCard.setPresets(presets))
      .catch((e) => console.error(e));

    // The name step.
    if (scene) defaultName = scene.name;
    this.nameInput = el("input", {
      type: "text",
      class: "scene-editor-name",
      maxlength: String(MAX_SCENE_NAME),
      placeholder: "Scene name",
      "aria-label": "Scene name",
      autocomplete: "off",
      value: defaultName,
      on: { input: () => this.#nameChanged() },
    });
    this.done = this.#button("Done", () => this.#finish(), { primary: true });
    this.done.disabled = defaultName.trim() === "";

    this.devicesPanel = this.#panel("is-devices", {
      left: this.#button("Cancel", () => this.#cancel()),
      title: scene ? "Edit devices" : "Add devices",
      right: this.next,
      body: [
        el("p", { class: "placeholder" }, "Check the devices to include in the scene. Touch a device to choose its color."),
        this.deviceList.element,
      ],
    });
    this.colorPanel = this.#panel("is-color", {
      left: this.#button("Back", () => this.#closeColor()),
      title: "", // the device's name, set when it is opened
      right: this.#button("Done", () => this.#colorDone(), { primary: true }),
      body: [this.colorCard.element],
    });
    this.colorTitle = this.colorPanel.querySelector(".scene-editor-title");
    this.colorDeviceId = null; // the device whose colour the colour panel is choosing
    this.namePanel = this.#panel("is-name", {
      left: this.#button("Back", () => this.#setStep(0)),
      title: "Name the scene",
      right: this.done,
      body: [el("p", { class: "placeholder" }, "Give the scene a name."), this.nameInput],
    });
    this.colorCard.append(presetCard.element); // the wheel, its buttons and the presets are one card, as on the Colors page
    this.element = el("div", { class: "scene-editor" }, this.devicesPanel, this.namePanel, this.colorPanel);
    this.#setStep(0);
  }

  /** Put the editor in `container` (before `before`, if given, so whatever is after it, the nav bar, stays on top) and slide the devices up. */
  open(container, before = null) {
    container.insertBefore(this.element, before);
    this.element.offsetWidth; // let the starting position register, so the slide animates
    this.element.classList.add("is-open");
  }

  /** Slide everything away, and then remove the editor. */
  close() {
    this.element.classList.remove("is-open", "is-color", "is-name");
    setTimeout(() => this.destroy(), SLIDE_MS + 50);
  }

  /** Remove the editor at once (no slide). Safe to call more than once. */
  destroy() {
    this.element.remove();
  }

  // --- Steps ---

  #nameChanged() {
    this.done.disabled = this.nameInput.value.trim() === ""; // a scene needs a name
  }

  /**
   * Show a step: 0 devices, 1 name. The name slides up over the devices. Only the panel that is on top can be
   * reached by keyboard and assistive tech.
   */
  #setStep(step) {
    this.step = step;
    this.element.classList.toggle("is-name", step === 1);
    this.#updateInert();
  }

  #updateInert() {
    const colorOpen = this.element.classList.contains("is-color");
    this.devicesPanel.inert = this.step !== 0 || colorOpen;
    this.namePanel.inert = this.step !== 1;
    this.colorPanel.inert = !colorOpen;
  }

  /** The checked devices changed (or the colours): Next needs a device, and each checked device shows its colour. */
  #devicesChanged() {
    this.next.disabled = this.deviceList.selectedIds().length + this.keptIds.length === 0;
    for (const item of this.deviceList.items) item.setSceneColor(item.checked ? this.colors.get(item.deviceId) : null);
  }

  /** Slide the colour panel up for one device, starting at the colour it has in the scene. */
  #openColor(deviceId) {
    const device = this.#devices.get(deviceId);
    if (!device) return;
    this.colorDeviceId = deviceId;
    this.colorTitle.textContent = device.name;
    this.colorCard.setTarget(this.colors.get(deviceId));
    this.colorCard.setLevel(this.levels.get(deviceId));
    this.element.classList.add("is-color");
    this.#updateInert();
  }

  /** Slide the colour panel away. */
  #closeColor() {
    this.element.classList.remove("is-color");
    this.#updateInert();
  }

  /** Keep the colour and brightness for the device, and put the device in the scene. */
  #colorDone() {
    const item = this.deviceList.item(this.colorDeviceId);
    this.colors.set(this.colorDeviceId, this.colorCard.color);
    this.levels.set(this.colorDeviceId, this.colorCard.level);
    item?.setChecked(true);
    this.#devicesChanged();
    this.#closeColor();
  }

  #cancel() {
    this.close();
    this.onCancel();
  }

  #finish() {
    // In the order the devices are listed (the store's), with the ones the list didn't offer kept as they were.
    const chosen = new Set([...this.deviceList.selectedIds(), ...this.keptIds]);
    const devices = this.#devices
      .all()
      .filter((d) => chosen.has(d.id))
      .map((d) => ({ id: d.id, color: this.colors.get(d.id), level: this.levels.get(d.id) }));
    this.close();
    this.onDone({ devices, name: this.nameInput.value.trim() });
  }

  // --- Building ---

  #button(label, onClick, { primary = false } = {}) {
    return el("button", { type: "button", class: primary ? "scene-editor-action is-primary" : "scene-editor-action", on: { click: onClick } }, label);
  }

  /** A full-size panel: a header (an action on each side, a title between) over a body. */
  #panel(name, { left, title, right, body }) {
    return el(
      "section",
      { class: `scene-editor-panel ${name}` },
      el("header", { class: "scene-editor-header" }, left, el("h2", { class: "scene-editor-title" }, title), right),
      el("div", { class: "scene-editor-body" }, body),
    );
  }
}
