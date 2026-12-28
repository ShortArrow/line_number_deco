import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { Key } from "selenium-webdriver";
import { InputBox, TextEditor, VSBrowser, Workbench } from "vscode-extension-tester";

// Exploration only, never for main: prints what the user is shown.

function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

const say = (what: string, value: unknown) => console.log(`EXPLORE ${what}: ${JSON.stringify(value)}`);

describe("EXPLORE what the user is shown", function () {
  this.timeout(180000);

  const driver = () => VSBrowser.instance.driver;
  let original = "";

  /** Every dialog and notification on screen, as text. */
  async function shown(): Promise<{ dialogs: string[]; toasts: string[] }> {
    return await driver().executeScript(`
      return {
        dialogs: [...document.querySelectorAll(".monaco-dialog-box")].map((box) => box.innerText),
        toasts: [...document.querySelectorAll(".notifications-toasts .notification-list-item-message")].map((item) => item.innerText),
      };
    `);
  }

  async function dismiss() {
    for (let i = 0; i < 3; i++) {
      const clicked = await driver().executeScript(`
        const button = document.querySelector(".monaco-dialog-box .dialog-buttons .monaco-button");
        if (button) { button.click(); }
        return !!button;
      `);
      if (!clicked) {
        await driver().actions().sendKeys(Key.ESCAPE).perform();
      }
      await driver().sleep(500);
    }
    try {
      await new Workbench().executeCommand("Notifications: Clear All Notifications");
    } catch (error) {
      say("clear threw", String(error));
    }
    await driver().sleep(500);
  }

  async function runSwitch(what: string, title: string) {
    try {
      await new Workbench().executeCommand(title);
    } catch (error) {
      say(`${what} run threw`, String(error));
    }
    await driver().sleep(3000);
    say(what, await shown());
    say(`${what} file`, fs.readFileSync(userSettingsPath(), "utf8").split("\n").filter((line) => /LineNumberDeco|wordWrap/.test(line)));
    await dismiss();
  }

  async function runColor(what: string, title: string) {
    try {
      await new Workbench().executeCommand(title);
      const box = await InputBox.create();
      await box.setText("#123456");
      await box.confirm();
    } catch (error) {
      say(`${what} run threw`, String(error));
    }
    await driver().sleep(3000);
    say(what, await shown());
    say(`${what} file`, fs.readFileSync(userSettingsPath(), "utf8").split("\n").filter((line) => /LineNumberDeco|wordWrap/.test(line)));
    await dismiss();
  }

  before(async function () {
    original = fs.existsSync(userSettingsPath()) ? fs.readFileSync(userSettingsPath(), "utf8") : "{}";
    say("original", original.length);
  });

  afterEach(async function () {
    try {
      fs.chmodSync(userSettingsPath(), 0o644);
    } catch {
      // The file may not exist.
    }
    fs.writeFileSync(userSettingsPath(), original);
    await driver().sleep(3000);
  });

  it("no folder", async function () {
    await runSwitch("nofolder switch", "LineNumberDeco: Enable rainbow for workspace");
    await runColor("nofolder color", "LineNumberDeco: Update color of the rainbow center for workspace");
    await runColor("user color ok", "LineNumberDeco: Update color of the rainbow center for user");
  });

  it("syntax error", async function () {
    fs.writeFileSync(userSettingsPath(), original.replace(/\}\s*$/, ', "LineNumberDeco.broken": }'));
    await driver().sleep(3000);
    await runSwitch("syntax switch", "LineNumberDeco: Enable rainbow for user");
    await runColor("syntax color", "LineNumberDeco: Update color of the rainbow center for user");
  });

  it("read-only", async function () {
    fs.chmodSync(userSettingsPath(), 0o444);
    await driver().sleep(1000);
    await runSwitch("readonly switch", "LineNumberDeco: Enable rainbow for user");
    await runColor("readonly color", "LineNumberDeco: Update color of the rainbow center for user");
  });

  it("unsaved edits", async function () {
    await VSBrowser.instance.openResources(userSettingsPath());
    await driver().sleep(2000);
    const editor = new TextEditor();
    await editor.typeTextAt(1, 1, " ");
    await driver().sleep(1000);
    say("dirty", await editor.isDirty());
    await runSwitch("dirty switch", "LineNumberDeco: Enable rainbow for user");
    await runColor("dirty color", "LineNumberDeco: Update color of the rainbow center for user");
    try {
      await new Workbench().executeCommand("File: Revert File");
      await driver().sleep(1000);
      await new Workbench().executeCommand("View: Close All Editors");
    } catch (error) {
      say("revert threw", String(error));
    }
  });

  it("zz disable", async function () {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "disable-")), "lines.txt");
    fs.writeFileSync(file, ["a", "b", "c", "d"].join("\n"));
    fs.writeFileSync(userSettingsPath(), original.replace(/\}\s*$/, ', "LineNumberDeco.enableRainbow": true }'));
    await VSBrowser.instance.openResources(file);
    const count = async () =>
      await driver().executeScript(`
        return [...document.querySelectorAll(".monaco-editor .view-lines span")]
          .filter((span) => /^"\\d+"$/.test(getComputedStyle(span, "::before").content)).length;
      `);
    const step = async (what: string, title?: string) => {
      if (title) {
        try {
          await new Workbench().executeCommand(title);
        } catch (error) {
          say(`${what} threw`, String(error));
        }
      }
      await driver().sleep(6000);
      say(`${what} numbers`, await count());
      say(`${what} shown`, await shown());
      say(`${what} file`, fs.readFileSync(userSettingsPath(), "utf8").split("\n").filter((line) => /LineNumberDeco|wordWrap/.test(line)));
    };
    await step("disable: before");
    await step("disable: disabled all", "Extensions: Disable All Installed Extensions");
    await step("disable: restarted host", "Developer: Restart Extension Host");
    await step("disable: enabled all", "Extensions: Enable All Extensions");
    await step("disable: restarted host again", "Developer: Restart Extension Host");
  });

  it("word wrap", async function () {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wrap-")), "lines.txt");
    fs.writeFileSync(file, ["a", "word ".repeat(600), "c"].join("\n"));
    fs.writeFileSync(userSettingsPath(), original.replace(/\}\s*$/, ', "editor.wordWrap": "on" }'));
    await VSBrowser.instance.openResources(file);
    await driver().sleep(4000);
    say(
      "wrap",
      await driver().executeScript(`
        const numbers = [...document.querySelectorAll(".monaco-editor .view-lines span")]
          .map((span) => ({ top: Math.round(span.getBoundingClientRect().top), content: getComputedStyle(span, "::before").content }))
          .filter(({ content }) => /^"\\d+"$/.test(content));
        return { rows: document.querySelectorAll(".monaco-editor .view-lines .view-line").length, numbers };
      `)
    );
  });
});
