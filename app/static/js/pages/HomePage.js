import { el } from "../dom.js";
import { ICONS } from "../icons.js";
import { Page } from "../components/Page.js";

export class HomePage extends Page {
  constructor() {
    super({ id: "home", label: "Home", icon: ICONS.home });
  }

  render() {
    return [
      el("h1", {}, "Home"),
      el("p", { class: "placeholder" }, "Overview of your home will go here."),
    ];
  }
}
