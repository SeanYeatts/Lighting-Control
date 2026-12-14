// How the app's views were left (which automation is unfolded, which colour mode the wheel is in...), kept for the
// length of the session so that leaving a page and coming back finds it as it was. Pages are built again each time they are
// opened, so they read their state from here when they are built and write it here when the user changes it.
//
// It is kept in sessionStorage, which lasts as long as the tab (or home-screen app) is open, reloads included, and is
// not shared with other tabs. If storage is blocked it is still kept in memory, so it lasts until the page is reloaded.
// This is only how things look. What the user has set (an automation's time, the presets...) is saved on the server.

const STORAGE_KEY = "viewState";

let state;
try {
  state = JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? {};
} catch {
  state = {};
}
if (typeof state !== "object" || Array.isArray(state)) state = {};

/** The state kept under `key` (a string like "automation/sunrise-wakeup"), or `fallback` if nothing has been kept. */
export function getViewState(key, fallback = undefined) {
  return key in state ? state[key] : fallback;
}

/** Keep `value` (anything JSON can hold) under `key` for the rest of the session. */
export function setViewState(key, value) {
  state[key] = value;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage blocked or full: it is still kept in memory
  }
}
