import { HomePage } from "./HomePage.js";
import { DevicesPage } from "./DevicesPage.js";
import { ColorsPage } from "./ColorsPage.js";
import { AutomationsPage } from "./AutomationsPage.js";
import { SettingsPage } from "./SettingsPage.js";

/** Every page in the app, in nav-bar order. The first one is the landing page. */
export const pages = [
  new HomePage(),
  new ColorsPage(),
  new AutomationsPage(),
  new DevicesPage(),
  new SettingsPage(),
];
