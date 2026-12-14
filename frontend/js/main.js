import { App } from "./components/App.js";
import { pages } from "./pages/index.js";
import { disableTextSelection } from "./gestures.js";
import { devices } from "./devices.js";

disableTextSelection();

// The order of the devices is saved on the server, and every list of the devices uses it. Read it before the first
// page is drawn, so they come up in the right order; but don't wait long for a server that can't be reached (the
// order is then read when it answers, and used by the pages opened after that).
const order = devices.refresh().catch((e) => console.error(e));
await Promise.race([order, new Promise((resolve) => setTimeout(resolve, 1500))]);

new App(document.getElementById("app"), pages).start();
