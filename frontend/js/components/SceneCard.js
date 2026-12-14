import { el } from "../dom.js";
import { MAX_SCENE_NAME, SCENE_LIMIT } from "../config.js";
import { confirmDialog } from "./ConfirmDialog.js";
import { contextMenu } from "./ContextMenu.js";
import { SceneTile } from "./SceneTile.js";

const isScene = (s) =>
  s &&
  typeof s.id === "string" &&
  typeof s.name === "string" &&
  Array.isArray(s.devices) &&
  s.devices.every((d) => d && typeof d.id === "string" && /^#[0-9a-f]{6}$/i.test(d.color) && (d.level == null || typeof d.level === "number"));

/**
 * A transparent card holding a grid of SceneTiles, two wide: the saved scenes in order. (Making another is a button
 * in the page's section header, which hears from onAddableChange whether it should be there.) A scene is a set of
 * devices, each with the colour and level (brightness) it is set to. A scene's tile is momentary, not latching: pressing it applies the scene (onApply) and that is all; the tile keeps no state, so pressing it again
 * applies the scene again. Holding a scene's tile down opens a menu (see ContextMenu) to edit the scene (onEdit: the
 * owner takes it through the scene editor, and hands the result back to updateScene) or remove it, which asks first
 * (see ConfirmDialog).
 *
 * The grid is empty until setScenes() supplies the saved scenes; no more can be made once there are SCENE_LIMIT.
 */
export class SceneCard {
  /**
   * @param {object} handlers
   * @param {(addable: boolean) => void} [handlers.onAddableChange]  whether another scene can be made (see canAdd) changed
   * @param {(scene: { id: string, name: string, devices: { id: string, color: string, level?: number }[] }) => void} [handlers.onEdit]
   *   "Edit" was chosen from a scene's menu: take the scene through the editor
   * @param {(scene: { id: string, name: string, devices: { id: string, color: string, level?: number }[] }) => void} [handlers.onApply]
   *   a scene's tile was pressed: apply it
   * @param {(scenes: object[]) => void} [handlers.onChange]  the list of saved scenes changed
   */
  constructor({ onAddableChange = () => {}, onEdit = () => {}, onApply = () => {}, onChange = () => {} }) {
    this.scenes = null; // not loaded yet
    this.onAddableChange = onAddableChange;
    this.onEdit = onEdit;
    this.onApply = onApply;
    this.onChange = onChange;

    this.element = el("div", { class: "scene-card", role: "group", "aria-label": "Scenes" });
    this.#render();
  }

  /** Show the saved scenes, in order; invalid entries are dropped. Does not call onChange. */
  setScenes(scenes) {
    this.scenes = scenes.filter(isScene).slice(0, SCENE_LIMIT);
    this.#render();
  }

  /** Whether another scene can be made: the scenes have loaded (nothing can be saved before) and there is room. */
  canAdd() {
    return this.scenes !== null && this.scenes.length < SCENE_LIMIT;
  }

  /** A name for a new scene that no other has by default: "Scene 1", "Scene 2"... */
  nextName() {
    const numbers = (this.scenes ?? []).map((s) => Number(/^Scene (\d+)$/.exec(s.name)?.[1] ?? 0));
    return `Scene ${Math.max(0, ...numbers) + 1}`;
  }

  /** Add a scene ({ devices, name }) at the end, with an id made up for it, and save it. Without a name it gets the next default one. */
  addScene({ devices, name }) {
    if (!this.scenes || this.scenes.length >= SCENE_LIMIT) return;
    const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    this.scenes.push({ id, name: name?.trim().slice(0, MAX_SCENE_NAME) || this.nextName(), devices: devices.map((d) => ({ ...d })) });
    this.#changed();
  }

  /** Replace the scene with this id by an edited one ({ devices, name }), in the same place, and save it. */
  updateScene(id, { devices, name }) {
    const index = this.scenes?.findIndex((s) => s.id === id) ?? -1;
    if (index === -1) return; // it was removed meanwhile
    this.scenes[index] = { id, name: name?.trim().slice(0, MAX_SCENE_NAME) || this.scenes[index].name, devices: devices.map((d) => ({ ...d })) };
    this.#changed();
  }

  /** A scene's tile was held down: offer to edit or remove it. */
  async #showMenu(scene, tile) {
    const choice = await contextMenu({
      anchor: tile.element,
      label: scene.name,
      items: [
        { id: "edit", label: "Edit Scene" },
        { id: "remove", label: "Remove", danger: true },
      ],
    });
    const current = this.scenes?.find((s) => s.id === scene.id); // the list may have changed meanwhile
    if (!current) return;
    if (choice === "edit") this.onEdit(structuredClone(current));
    else if (choice === "remove") this.#confirmErase(current);
  }

  /** Ask first: an erased scene can't be got back. */
  async #confirmErase(scene) {
    const confirmed = await confirmDialog({
      title: `Remove "${scene.name}"?`,
      message: "The scene will be removed for all users.",
    });
    const index = this.scenes.findIndex((s) => s.id === scene.id); // the list may have changed meanwhile
    if (confirmed && index !== -1) this.#erase(index);
  }

  #erase(index) {
    this.scenes.splice(index, 1);
    this.#changed();
  }

  #changed() {
    this.onChange(structuredClone(this.scenes));
    this.#render();
  }

  #render() {
    const tiles = [];
    // While loading there is no "+" tile either: nothing can be saved yet.
    for (const scene of this.scenes ?? []) {
      const tile = new SceneTile({
        name: scene.name,
        onPress: () => this.onApply(scene),
        onMenu: () => this.#showMenu(scene, tile),
      });
      tiles.push(tile);
    }
    this.onAddableChange(this.canAdd());
    this.element.replaceChildren(...tiles.map((t) => t.element));
  }
}
