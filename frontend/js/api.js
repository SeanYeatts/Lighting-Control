// Talks to the backend (backend/server.py). Saved settings live on the server, not in the browser.

const PRESETS_URL = "/api/presets";
const SCENES_URL = "/api/scenes";
const DEVICE_ORDER_URL = "/api/device-order";
const AUTOMATIONS_URL = "/api/automations";

let lastWrite = Promise.resolve();

/** Run `send` after every earlier write has finished, so writes can never arrive out of order. */
function enqueue(send) {
  lastWrite = lastWrite
    .catch(() => {}) // a failed earlier write must not block this one
    .then(send);
  return lastWrite;
}

/*
 * A saved list (the preset colours, the scenes) is remembered here, in memory, as well as on the server.
 * That way a page that is opened while the server can't be reached still shows the list as it was, instead
 * of an empty one, and an edit that couldn't be saved is not lost: it is kept (`unsaved`) and sent the next
 * time the server can be reached. The server holds the whole list at `url`, as { [key]: list }.
 */
function createSyncedList(url, key) {
  let list = null; // the last known list: from the server, or as last edited here
  let unsaved = false; // `list` has edits the server has not confirmed
  let editVersion = 0; // counts edits, so a slow reply can't overwrite a newer edit

  /** Send the current list to the server. Rejects if it can't be reached; `unsaved` then stays set. */
  function send() {
    const version = editVersion;
    const body = JSON.stringify({ [key]: list });
    return enqueue(async () => {
      const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body });
      if (!response.ok) throw new Error(`Saving ${key} failed (${response.status})`);
      if (version === editVersion) unsaved = false; // not if there has been another edit since
    });
  }

  return {
    /** The list as last known, without asking the server (null if it has never been loaded). */
    cached: () => list && structuredClone(list),

    /**
     * The saved list. If there are edits the server hasn't got yet, it tries to send them first, and
     * returns the local list either way. Rejects only if the list has never been loaded and the server
     * can't be reached; callers should then keep showing whatever they already have.
     */
    async load() {
      if (unsaved) {
        await send().catch(() => {}); // still offline: the local list stands
        return structuredClone(list);
      }
      const version = editVersion;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Loading ${key} failed (${response.status})`);
      const fetched = (await response.json())[key];
      if (version === editVersion) list = fetched; // an edit made while this was in flight wins
      return structuredClone(list);
    },

    /** Replace the saved list. The new list is kept here even if the server can't be reached. */
    save(next) {
      list = structuredClone(next);
      unsaved = true;
      editVersion++;
      return send();
    },

    /** Take the server's list as it is now, with nothing left unsaved (after it has been reset). */
    adopt(serverList) {
      list = serverList;
      unsaved = false;
      editVersion++;
    },
  };
}

const presetList = createSyncedList(PRESETS_URL, "presets");
const sceneList = createSyncedList(SCENES_URL, "scenes");
const deviceOrderList = createSyncedList(DEVICE_ORDER_URL, "order");

/** The presets as last known, without asking the server (null if they have never been loaded). */
export const cachedPresets = presetList.cached;

/** The saved preset colours, as an array of "#rrggbb". See createSyncedList().load. */
export const loadPresets = presetList.load;

/** Replace the saved preset colours. The new list is kept here even if the server can't be reached. */
export const savePresets = presetList.save;

/** The device order (an array of ids) as last known, without asking the server (null if it has never been loaded). */
export const cachedDeviceOrder = deviceOrderList.cached;

/** The saved order of the devices, as an array of their ids (empty: the default order). See createSyncedList().load. */
export const loadDeviceOrder = deviceOrderList.load;

/** Replace the saved order of the devices. The new order is kept here even if the server can't be reached. */
export const saveDeviceOrder = deviceOrderList.save;

/** The scenes as last known, without asking the server (null if they have never been loaded). */
export const cachedScenes = sceneList.cached;

/**
 * The saved scenes, as an array of { id, name, devices: [{ id, color, level }] }. See createSyncedList().load.
 */
export const loadScenes = sceneList.load;

/** Replace the saved scenes. The new list is kept here even if the server can't be reached. */
export const saveScenes = sceneList.save;

/*
 * The state of each automation (whether it is on, its time of day, period and devices) is kept the
 * same way as the presets: remembered here as well as on the server, so a page opened while the server
 * can't be reached still shows it as it was, and an edit that couldn't be saved is kept (`unsavedStates`)
 * and sent the next time the server can be reached. The difference is that the server holds one record
 * per automation, keyed by its id, and each is read and written on its own:
 *
 *   GET  /api/automations        -> { automations: { [id]: state } }  (only those that have been saved)
 *   PUT  /api/automations/<id>   <- state                              (the state of that one automation)
 *
 * A state may hold any of: enabled, followSun, time ("HH:MM"), period (minutes), deviceIds. An
 * automation with no record on the server simply has its defaults, which automations.js supplies.
 */
let automationStates = null; // the last known states, { [id]: state }: from the server, or as last edited here
const unsavedStates = new Set(); // ids of automations whose state here the server has not confirmed
const stateVersions = new Map(); // id -> how many times its state has been edited, so a slow reply can't overwrite a newer edit

/** The automation states as last known, without asking the server (null if they have never been loaded). */
export function cachedAutomationStates() {
  return automationStates && structuredClone(automationStates);
}

/** Send one automation's current state to the server. Rejects if it can't be reached; it then stays unsaved. */
function sendAutomationState(id) {
  const version = stateVersions.get(id);
  const body = JSON.stringify(automationStates[id]);
  return enqueue(async () => {
    const response = await fetch(`${AUTOMATIONS_URL}/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body,
    });
    if (!response.ok) throw new Error(`Saving automation ${id} failed (${response.status})`);
    if (version === stateVersions.get(id)) unsavedStates.delete(id); // not if there has been another edit since
  });
}

/**
 * The saved state of every automation that has one, as { [id]: state }. Any edits the server hasn't
 * got yet are sent first, and an automation with such edits keeps its local state in the result.
 * Rejects only if the states have never been loaded and the server can't be reached; callers should
 * then keep showing whatever they already have.
 */
export async function loadAutomationStates() {
  if (unsavedStates.size) await Promise.all([...unsavedStates].map((id) => sendAutomationState(id).catch(() => {})));
  const versions = new Map(stateVersions);
  const response = await fetch(AUTOMATIONS_URL);
  if (!response.ok) throw new Error(`Loading automations failed (${response.status})`);
  const merged = (await response.json()).automations;
  // The server's states, except where an automation has edits the server doesn't have, or was edited
  // while this was in flight: there the local state wins.
  for (const [id, state] of Object.entries(automationStates ?? {})) {
    if (unsavedStates.has(id) || stateVersions.get(id) !== versions.get(id)) merged[id] = state;
  }
  automationStates = merged;
  return structuredClone(automationStates);
}

/** Replace one automation's saved state. It is kept here even if the server can't be reached. */
export function saveAutomationState(id, state) {
  automationStates = { ...automationStates, [id]: structuredClone(state) };
  unsavedStates.add(id);
  stateVersions.set(id, (stateVersions.get(id) ?? 0) + 1);
  return sendAutomationState(id);
}

/**
 * Restore the default settings: the server forgets everything saved (the presets, the scenes, the device
 * order and the automation states). Pages re-read what they need, so a page already on screen keeps showing the old
 * values until it is reloaded.
 */
export function restoreDefaults() {
  return enqueue(async () => {
    for (const [url, key, saved] of [[PRESETS_URL, "presets", presetList], [SCENES_URL, "scenes", sceneList], [DEVICE_ORDER_URL, "order", deviceOrderList]]) {
      const reset = await fetch(url, { method: "DELETE" });
      if (!reset.ok) throw new Error(`Restoring defaults failed (${reset.status})`);
      saved.adopt((await reset.json())[key]); // the server's defaults, nothing left unsaved
    }

    const cleared = await fetch(AUTOMATIONS_URL, { method: "DELETE" });
    if (!cleared.ok) throw new Error(`Restoring defaults failed (${cleared.status})`);
    automationStates = {}; // none saved: every automation has its defaults
    unsavedStates.clear();
    for (const id of stateVersions.keys()) stateVersions.set(id, stateVersions.get(id) + 1);
  });
}
