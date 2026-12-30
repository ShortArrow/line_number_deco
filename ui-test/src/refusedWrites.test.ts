import * as fs from "fs";
import * as path from "path";
import * as assert from "assert";
import { InputBox, TextEditor, VSBrowser, Workbench } from "vscode-extension-tester";

/**
 * What the user is shown when a command of the extension cannot write the
 * setting: the extension shows nothing itself, it lets the failure reach
 * VS Code, and VS Code puts it in a dialog. Only a real window shows whether
 * that dialog appears and whether a color that was not saved is announced.
 *
 * The window under test has no folder open, so the workspace cannot be
 * written; the user settings cannot be written while the file has a syntax
 * error. A file that is read-only, or open with unsaved edits, is written by
 * VS Code in its own way, which the last tests record.
 */

/** How long VS Code is given to read an edit of the settings file. */
const readSettingsMs = 3000;

/** How long the dialog of a failed command is given to appear. */
const dialogTimeoutMs = 15000;

/** How long a notification that must not come is waited for, once the dialog is up. */
const quietMs = 2000;

/** How long a write that should happen is given to reach the file. */
const writeTimeoutMs = 15000;

/** How long a read-only file is watched for a write or a message that must not come. */
const refusedMs = 10000;

const noWorkspace = "Unable to write to Workspace Settings because no workspace is opened";
const brokenFile = "Unable to write into user settings. Please open the user settings to correct errors/warnings in it";

/** The user settings file of the VS Code instance under test; see panel.test.ts. */
function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

describe("commands that cannot write their setting", function () {
  this.timeout(120000);

  const driver = () => VSBrowser.instance.driver;
  let original = "";

  /** The text of every dialog and of every notification on screen. */
  async function shown(): Promise<{ dialogs: string[]; notifications: string[] }> {
    return await driver().executeScript(`
      const text = (selector) => [...document.querySelectorAll(selector)].map((each) => each.innerText);
      return {
        dialogs: text(".monaco-dialog-box"),
        notifications: text(".notifications-toasts .notification-list-item-message"),
      };
    `);
  }

  /** The text of the dialog the command ends in, failing if none comes. */
  async function dialogAfter(run: () => Promise<void>): Promise<string> {
    await run();
    try {
      await driver().wait(async () => (await shown()).dialogs.length > 0, dialogTimeoutMs);
    } catch {
      // The assertion of the caller names what is missing.
    }
    return (await shown()).dialogs.join("\n");
  }

  const runSwitch = (title: string) => async () => {
    await new Workbench().executeCommand(title);
  };

  const typeColor = (title: string) => async () => {
    await new Workbench().executeCommand(title);
    const box = await InputBox.create();
    await box.setText("#123456");
    await box.confirm();
  };

  /** The notifications on screen once one that says a color was updated has had time to come. */
  async function notificationsOnceQuiet(): Promise<string[]> {
    await driver().sleep(quietMs);
    return (await shown()).notifications;
  }

  const settingsText = () => fs.readFileSync(userSettingsPath(), "utf8");

  before(function () {
    original = settingsText();
  });

  /** Whether the text reaches the settings file in time. */
  async function reachesFile(text: string): Promise<boolean> {
    try {
      await driver().wait(async () => settingsText().includes(text), writeTimeoutMs);
    } catch {
      // The caller asserts on the answer.
    }
    return settingsText().includes(text);
  }

  afterEach(async function () {
    fs.chmodSync(userSettingsPath(), 0o644);
    await driver().executeScript(`
      for (const button of document.querySelectorAll(".monaco-dialog-box .dialog-buttons .monaco-button")) {
        button.click();
      }
    `);
    fs.writeFileSync(userSettingsPath(), original);
    await driver().sleep(readSettingsMs);
  });

  it("U24 tells the user the workspace cannot be written when a switch command for the workspace runs with no folder open", async function () {
    const dialog = await dialogAfter(runSwitch("LineNumberDeco: Enable rainbow for workspace"));
    assert.ok(dialog.includes(noWorkspace), `the user was not told the workspace cannot be written, but: ${dialog}`);
    assert.ok(!settingsText().includes("LineNumberDeco.enableRainbow"), "the switch was written to the user settings instead");
  });

  it("U25 tells the user the workspace cannot be written when a color is typed for the workspace with no folder open, and announces no color", async function () {
    const dialog = await dialogAfter(typeColor("LineNumberDeco: Update color of the rainbow center for workspace"));
    assert.ok(dialog.includes(noWorkspace), `the user was not told the workspace cannot be written, but: ${dialog}`);
    assert.deepStrictEqual(await notificationsOnceQuiet(), [], "a color that was not saved was announced");
    assert.ok(!settingsText().includes("#123456"), "the color was written to the user settings instead");
  });

  it("U37 refuses text that is no color in the box of a color command, says what the box takes, and saves nothing", async function () {
    await new Workbench().executeCommand("LineNumberDeco: Update color of error lines for user");
    const box = await InputBox.create();
    await box.setText("banana");
    await driver().wait(async () => await box.hasError(), dialogTimeoutMs, "the box showed no error for text that is no color");
    const message = await box.getMessage();
    await box.confirm();
    await driver().sleep(quietMs);
    const stillOpen = await box.isDisplayed().catch(() => false);
    const notifications = (await shown()).notifications;
    if (stillOpen) {
      await box.cancel();
    }
    assert.ok(message.includes('"banana" is not a color'), `the box did not say the text is not a color, but: ${message}`);
    assert.strictEqual(stillOpen, true, "the box took text that is no color");
    assert.deepStrictEqual(notifications, [], "text that is no color was announced");
    assert.ok(!settingsText().includes("banana"), "text that is no color was saved");
  });

  describe("while the user settings file has a syntax error", function () {
    beforeEach(async function () {
      fs.writeFileSync(userSettingsPath(), original.replace(/\}\s*$/, ', "LineNumberDeco.unfinished": }'));
      await driver().sleep(readSettingsMs);
    });

    it("U26 tells the user the settings file has to be corrected when a switch command for the user runs", async function () {
      const dialog = await dialogAfter(runSwitch("LineNumberDeco: Enable rainbow for user"));
      assert.ok(dialog.includes(brokenFile), `the user was not told the settings file has to be corrected, but: ${dialog}`);
      assert.ok(!settingsText().includes("LineNumberDeco.enableRainbow"), "the switch was written into the file with the error");
    });

    it("U27 tells the user the settings file has to be corrected when a color is typed for the user, and announces no color", async function () {
      const dialog = await dialogAfter(typeColor("LineNumberDeco: Update color of the rainbow center for user"));
      assert.ok(dialog.includes(brokenFile), `the user was not told the settings file has to be corrected, but: ${dialog}`);
      assert.deepStrictEqual(await notificationsOnceQuiet(), [], "a color that was not saved was announced");
      assert.ok(!settingsText().includes("#123456"), "the color was written into the file with the error");
    });
  });

  // VS Code decides what a read-only settings file means, and decides it per
  // system: on Windows it keeps the write waiting, without a word, until the
  // file can be written; on Linux and macOS it writes the file all the same.
  describe("while the user settings file is read-only", function () {
    const waits = process.platform === "win32";

    beforeEach(function () {
      fs.chmodSync(userSettingsPath(), 0o444);
      assert.throws(
        () => fs.closeSync(fs.openSync(userSettingsPath(), "r+")),
        "this test needs a settings file that cannot be opened for writing"
      );
    });

    it("U28 today a switch command for the user says nothing, and saves at once or once the file can be written, by the system", async function () {
      await new Workbench().executeCommand("LineNumberDeco: Enable rainbow for user");
      if (waits) {
        await driver().sleep(refusedMs);
        assert.deepStrictEqual(await shown(), { dialogs: [], notifications: [] }, "the user was told something while the file was read-only");
        assert.ok(!settingsText().includes("LineNumberDeco.enableRainbow"), "the switch was written into the read-only file");
        fs.chmodSync(userSettingsPath(), 0o644);
      }
      assert.ok(await reachesFile('"LineNumberDeco.enableRainbow": true'), "the switch was never saved");
      assert.deepStrictEqual((await shown()).dialogs, [], "the command ended in a dialog");
    });

    it("U29 today a typed color is announced only once it is saved, at once or once the file can be written, by the system", async function () {
      await typeColor("LineNumberDeco: Update color of the rainbow center for user")();
      if (waits) {
        await driver().sleep(refusedMs);
        assert.deepStrictEqual(await shown(), { dialogs: [], notifications: [] }, "the user was told something while the file was read-only");
        assert.ok(!settingsText().includes("#123456"), "the color was written into the read-only file");
        fs.chmodSync(userSettingsPath(), 0o644);
      }
      assert.ok(await reachesFile("#123456"), "the color was never saved");
      await driver().wait(
        async () => (await shown()).notifications.some((text) => text.includes("Color is updated by, #123456!")),
        writeTimeoutMs,
        "the saved color was not announced"
      );
    });
  });

  describe("while the user settings file is open with unsaved edits", function () {
    const edit = "// typed and not saved";

    after(async function () {
      await new Workbench().executeCommand("File: Revert File");
      await new Workbench().executeCommand("View: Close All Editors");
    });

    // VS Code writes the value into the file on disk and leaves the editor
    // alone: the edits stay in it, unsaved, and it does not show the value.
    it("U30 saves the switch of a command for the user to the file and leaves the unsaved edits in the editor", async function () {
      await VSBrowser.instance.openResources(userSettingsPath());
      const editor = new TextEditor();
      await editor.typeTextAt(1, 1, edit);
      assert.ok(await editor.isDirty(), "this test needs the settings file to have unsaved edits");
      assert.ok(!settingsText().includes(edit), "this test needs the edit not to be on disk yet");
      await new Workbench().executeCommand("LineNumberDeco: Enable rainbow for user");
      assert.ok(await reachesFile('"LineNumberDeco.enableRainbow": true'), "the switch was not saved");
      await driver().sleep(quietMs);
      const text = await editor.getText();
      assert.deepStrictEqual(
        {
          editOnDisk: settingsText().includes(edit),
          editInEditor: text.includes(edit),
          switchInEditor: text.includes('"LineNumberDeco.enableRainbow": true'),
          unsaved: await editor.isDirty(),
          shown: await shown(),
        },
        { editOnDisk: false, editInEditor: true, switchInEditor: false, unsaved: true, shown: { dialogs: [], notifications: [] } },
        "the unsaved edits did not stay in the editor as they were, unsaved"
      );
    });
  });
});
