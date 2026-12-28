import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { InputBox, VSBrowser, Workbench } from "vscode-extension-tester";

// Exploration only, never for main: prints what the user is shown.

function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

const say = (what: string, value: unknown) => console.log(`EXPLORE ${what}: ${JSON.stringify(value)}`);

describe("EXPLORE what the user is shown", function () {
  this.timeout(300000);

  const driver = () => VSBrowser.instance.driver;
  let original = "";

  async function shown(): Promise<unknown> {
    return await driver().executeScript(`
      const text = (selector) => [...document.querySelectorAll(selector)].map((each) => each.innerText).filter((each) => each);
      return {
        dialogs: text(".monaco-dialog-box"),
        toasts: text(".notifications-toasts .notification-list-item"),
        center: text(".notifications-center .notification-list-item"),
        quick: text(".quick-input-widget").map((each) => each.slice(0, 300)),
        tabs: text(".tabs-container .tab"),
        status: text(".statusbar-item").filter((each) => /restrict|trust|notif/i.test(each)),
      };
    `);
  }

  const fileLines = () => fs.readFileSync(userSettingsPath(), "utf8").split("\n").filter((line) => /LineNumberDeco|wordWrap/.test(line));

  async function dismiss() {
    for (let i = 0; i < 3; i++) {
      await driver().executeScript(`
        const button = document.querySelector(".monaco-dialog-box .dialog-buttons .monaco-button");
        if (button) { button.click(); }
      `);
      await driver().sleep(400);
    }
  }

  async function palette(what: string, title: string) {
    try {
      const prompt = await new Workbench().openCommandPrompt();
      await prompt.setText(`>${title}`);
      await driver().sleep(800);
      say(`${what} picks`, (await shown() as { quick: string[] }).quick);
      await prompt.confirm();
    } catch (error) {
      say(`${what} threw`, String(error));
    }
  }

  const count = async () =>
    await driver().executeScript(`
      return [...document.querySelectorAll(".monaco-editor .view-lines span")]
        .map((span) => getComputedStyle(span, "::before").content)
        .filter((content) => /^"\\d+"$/.test(content));
    `);

  before(async function () {
    original = fs.readFileSync(userSettingsPath(), "utf8");
  });

  afterEach(async function () {
    try {
      fs.chmodSync(userSettingsPath(), 0o644);
    } catch {
      // The file may not exist.
    }
    await driver().sleep(5000);
    say("after restore, shown", await shown());
    say("after restore, file", fileLines());
    await dismiss();
    fs.writeFileSync(userSettingsPath(), original);
    await driver().sleep(3000);
  });

  it("read-only", async function () {
    fs.chmodSync(userSettingsPath(), 0o444);
    await driver().sleep(1000);
    await palette("readonly switch", "LineNumberDeco: Enable rainbow for user");
    for (const wait of [3000, 7000, 10000]) {
      await driver().sleep(wait);
      say(`readonly switch after ${wait}`, await shown());
      say(`readonly switch file after ${wait}`, fileLines());
    }
    await dismiss();
    await palette("readonly color", "LineNumberDeco: Update color of the rainbow center for user");
    try {
      const box = await InputBox.create();
      await box.setText("#123456");
      await box.confirm();
    } catch (error) {
      say("readonly color box threw", String(error));
    }
    for (const wait of [3000, 7000, 10000]) {
      await driver().sleep(wait);
      say(`readonly color after ${wait}`, await shown());
      say(`readonly color file after ${wait}`, fileLines());
    }
  });

  it("word wrap", async function () {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wrap-")), "wrapped.txt");
    fs.writeFileSync(file, ["a", "word ".repeat(120), "c"].join("\n"));
    fs.writeFileSync(userSettingsPath(), original.replace(/\}\s*$/, ', "editor.wordWrap": "on" }'));
    await VSBrowser.instance.openResources(file);
    await driver().sleep(5000);
    say("wrap shown", await shown());
    say("wrap numbers", await count());
    say("wrap rows", await driver().executeScript(`return document.querySelectorAll(".monaco-editor .view-lines .view-line").length;`));
  });

  it("zz disable", async function () {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "disable-")), "disabled.txt");
    fs.writeFileSync(file, ["a", "b", "c", "d"].join("\n"));
    fs.writeFileSync(userSettingsPath(), original.replace(/\}\s*$/, ', "LineNumberDeco.enableRainbow": true }'));
    await VSBrowser.instance.openResources(file);
    await driver().sleep(5000);
    const step = async (what: string, title?: string) => {
      if (title) {
        await palette(what, title);
      }
      for (const wait of [3000, 7000]) {
        await driver().sleep(wait);
        say(`${what} numbers after ${wait}`, await count());
        say(`${what} shown after ${wait}`, await shown());
      }
      say(`${what} file`, fileLines());
      await dismiss();
    };
    await step("disable: before");
    await step("disable: disabled all", "Extensions: Disable All Installed Extensions");
    await step("disable: restarted host", "Developer: Restart Extension Host");
    await step("disable: enabled all", "Extensions: Enable All Extensions");
    await step("disable: restarted host again", "Developer: Restart Extension Host");
  });
});
