import { el, svg } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";
import { DeviceGrid } from "../components/DeviceGrid.js";
import { SceneCard } from "../components/SceneCard.js";
import { SceneEditor } from "../components/SceneEditor.js";
import { cachedScenes, loadScenes, saveScenes } from "../api.js";
import { devices } from "../devices.js";

/** True unless `target` is (inside) a device tile or the scenes grid. */
const isEmptySpace = (target) => !target.closest(".device-tile, .scene-card");

export class HomePage extends Page {
  constructor() {
    super({ id: "home", label: "Home", icon: ICONS.home });
  }

  render() {
    this.deviceGrid = new DeviceGrid(devices);

    // Selection mode (see DeviceGrid.setSelecting): off, every tile works on its own; on, tiles have checkboxes and the
    // checked ones are kept in step. The mode lives in the shared store, so it carries over from other pages.
    this.selectToggle = el(
      "button",
      {
        type: "button",
        class: "section-toggle",
        "aria-pressed": String(devices.selectionMode),
        on: { click: () => this.#setSelecting(!devices.selectionMode) },
      },
      "Select",
    );

    // The "+" in the Scenes header makes a new scene. It is only there once the scenes have loaded (nothing can be saved
    // before) and while there is room for another (the card says which: see SceneCard).
    this.addScene = el(
      "button",
      { type: "button", class: "section-pill", "aria-label": "Make a new scene", on: { click: () => this.#openEditor() } },
      svg(ICONS.plus),
    );
    this.addScene.hidden = true;

    // Scenes: pressing one applies it (each of its devices gets its own colour and level, on the tiles below too), and a held
    // one's menu can take it through the editor again.
    this.sceneCard = new SceneCard({
      onAddableChange: (addable) => (this.addScene.hidden = !addable),
      onEdit: (scene) => this.#openEditor(scene),
      onApply: ({ devices: scened }) => {
        for (const { id, color, level } of scened) {
          this.deviceGrid.setColors([id], color); // each device to its own colour...
          if (level != null) this.deviceGrid.setLevel(id, level); // ...and level (a scene saved before levels has none)
        }
      },
      onChange: (scenes) => saveScenes(scenes).catch((e) => console.error(e)),
    });
    // The saved scenes live on the server. The grid shows the last known ones straight away, then refreshes
    // them from the server. If the server can't be reached it stays as it is, and only if the scenes have
    // never been loaded does it stay empty (and inert, so a save can't overwrite what the server has).
    const known = cachedScenes();
    if (known) this.sceneCard.setScenes(known);
    loadScenes()
      .then((scenes) => this.sceneCard.setScenes(scenes))
      .catch((e) => console.error(e));

    return [
      el("h1", {}, "Home"),
      // The page is made of sections.
      el("div", { class: "section-header" }, el("h2", {}, "Scenes"), this.addScene),
      this.sceneCard.element,
      // The device tiles are a section of the page. Its header has the button for selection mode at the right.
      el("div", { class: "section-header" }, el("h2", {}, "Devices"), this.selectToggle),
      el("p", { class: "placeholder", hidden: true }, "Tap to select a device. Hold to adjust the levels of all selected devices"),
      this.deviceGrid.element,
    ];
  }

  /**
   * Begin making a scene, or (given one) editing it. The steps slide up from the nav bar over this page (it is never
   * left). A scene that is made is added to the grid; one that was edited replaces the original, in its place. If the
   * editing is cancelled the original was never touched, so it is as it was.
   */
  #openEditor(scene = null) {
    if (this.editor) return;
    const editor = new SceneEditor({
      devices,
      scene,
      defaultName: this.sceneCard.nextName(),
      onDone: (made) => {
        this.editor = null;
        if (scene) this.sceneCard.updateScene(scene.id, made);
        else this.sceneCard.addScene(made);
      },
      onCancel: () => (this.editor = null),
    });
    this.editor = editor;
    editor.open(document.getElementById("app"), document.querySelector(".navbar")); // before the nav bar, so it slides out from under it
  }

  /** Turn selection mode on or off, on the tiles and on the button. */
  #setSelecting(selecting) {
    this.deviceGrid.setSelecting(selecting);
    this.selectToggle.setAttribute("aria-pressed", String(selecting));
  }

  // In selection mode, as on the Colors page: touching empty space (anywhere in the content area that is not a device tile or a scene)
  // clears the whole selection. A touch only counts if it both starts and ends on empty space.
  onShow() {
    this.area = this.element.parentElement; // the whole scrolling content area, padding included
    this.area.addEventListener("pointerdown", this.#touchStart);
    this.area.addEventListener("click", this.#touchEnd);
  }

  onHide() {
    this.editor?.destroy(); // going to another page ends a scene that was being made
    this.editor = null;
    this.area.removeEventListener("pointerdown", this.#touchStart);
    this.area.removeEventListener("click", this.#touchEnd);
  }

  #touchStart = (e) => {
    this.startedOnEmpty = isEmptySpace(e.target);
  };

  #touchEnd = (e) => {
    if (this.startedOnEmpty && isEmptySpace(e.target)) this.deviceGrid.clearSelection();
    this.startedOnEmpty = false;
  };
}
