import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { ActivityBar, ExtensionsViewSection, VSBrowser } from "vscode-extension-tester";

// Exploration only: disabling the extension from the Extensions view.

const say = (what: string, value: unknown) => console.log(`EXPLORE ${what}: ${JSON.stringify(value)}`);

describe("EXPLORE disabling", function () {
  this.timeout(300000);
  const driver = () => VSBrowser.instance.driver;

  const screen = async () =>
    await driver().executeScript(`
      const text = (selector) => [...document.querySelectorAll(selector)].map((each) => each.innerText).filter((each) => each);
      return {
        numbers: [...document.querySelectorAll(".monaco-editor .view-lines span")]
          .map((span) => getComputedStyle(span, "::before").content)
          .filter((content) => /^"\\d+"$/.test(content)).length,
        dialogs: text(".monaco-dialog-box"),
        toasts: text(".notifications-toasts .notification-list-item"),
        buttons: text(".extensions-viewlet .monaco-list-row .action-label, .extensions-viewlet .monaco-list-row .monaco-button").slice(0, 30),
        rows: text(".extensions-viewlet .monaco-list-row").map((each) => each.slice(0, 120)),
      };
    `);

  async function manage(what: string, choice: string) {
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const view = await (await new ActivityBar().getViewControl("Extensions"))!.openView();
        await driver().sleep(3000);
        const section = (await view.getContent().getSection("Installed")) as ExtensionsViewSection;
        const item = await section.findItem("@installed LineNumberDeco");
        await driver().sleep(2000);
        const menu = await item!.manage();
        const labels = await Promise.all((await menu.getItems()).map((each) => each.getLabel()));
        say(`${what} menu, attempt ${attempt}`, labels);
        await menu.select(choice);
        say(`${what} selected`, attempt);
        break;
      } catch (error) {
        say(`${what} threw, attempt ${attempt}`, String(error).slice(0, 200));
      }
    }
    for (const wait of [3000, 7000]) {
      await driver().sleep(wait);
      say(`${what} after ${wait}`, await screen());
    }
  }

  it("zz disable from the view", async function () {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "disable-")), "disabled.txt");
    fs.writeFileSync(file, ["a", "b", "c", "d"].join("\n"));
    await VSBrowser.instance.openResources(file);
    await driver().sleep(4000);
    say("before", await screen());
    await manage("disable", "Disable");
    say(
      "restart candidates",
      await driver().executeScript(`
        return [...document.querySelectorAll(".extensions-viewlet .monaco-list-row *")]
          .filter((each) => each.children.length === 0 && /restart/i.test(each.innerText + " " + (each.getAttribute("title") || "") + " " + (each.getAttribute("aria-label") || "")))
          .map((each) => each.tagName + "." + each.className + " | " + each.innerText + " | " + each.getAttribute("aria-label") + " | " + (each.offsetParent !== null));
      `)
    );
    say(
      "clicked",
      await driver().executeScript(`
        const target = [...document.querySelectorAll(".extensions-viewlet .monaco-list-row a, .extensions-viewlet .monaco-list-row .monaco-button")]
          .find((each) => /restart/i.test(each.innerText) && each.offsetParent !== null);
        if (target) { target.click(); }
        return target ? target.outerHTML.slice(0, 300) : null;
      `)
    );
    for (const wait of [4000, 8000]) {
      await driver().sleep(wait);
      say(`after restart click ${wait}`, await screen());
    }
  });
});
