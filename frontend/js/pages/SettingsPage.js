import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";
import { ConfirmButton } from "../components/ConfirmButton.js";
import { ToggleSwitch } from "../components/ToggleSwitch.js";
import { restoreDefaults } from "../api.js";
import { devices } from "../devices.js";

export class SettingsPage extends Page {
  constructor() {
    super({ id: "settings", label: "Settings", icon: ICONS.settings });
  }

  render() {
    // "Show unreachable devices" (off by default): when off, they are left out everywhere but the Devices page (see the store's visible()).
    const showUnreachable = new ToggleSwitch({
      label: "Show unreachable devices",
      checked: devices.showUnreachable,
      onChange: (show) => devices.setShowUnreachable(show),
    });
    const showRow = el(
      "div",
      { class: "settings-row" },
      el("span", { class: "settings-row-label" }, "Show unreachable devices"),
      showUnreachable.element,
    );

    const status = el("p", { class: "settings-status", role: "status" });
    const restore = new ConfirmButton({
      label: "Restore defaults",
      confirmLabel: "Tap again to confirm",
      onConfirm: async () => {
        status.textContent = "";
        try {
          await restoreDefaults();
          devices.resetOrder(); // the devices go back to their default order
          devices.setShowUnreachable(false);
          showUnreachable.setChecked(false);
          status.textContent = "Default settings restored.";
        } catch (e) {
          console.error(e);
          status.textContent = "Couldn't restore the defaults. Is the server running?";
        }
      },
    });

    return [
      el("h1", {}, "Settings"),
      showRow,
      restore.element,
      status,
    ];
  }
}
