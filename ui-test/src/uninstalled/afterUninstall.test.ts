import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as assert from "assert";
import { VSBrowser } from "vscode-extension-tester";

/**
 * A window opened after the extension was uninstalled.
 *
 * The workflow uninstalls the extension with VS Code's own command line once
 * every other test has run, and starts this window with a setting of the
 * extension in the user settings. The extension has no code that runs on
 * uninstall, so what is left is VS Code's doing; this test reads it from a
 * real window, where a user would see it.
 */

/** How long the numbers are waited for, which the other tests see within a second or two. */
const quietMs = 8000;

const setting = '"LineNumberDeco.enableRainbow": true';

/** The user settings file of the VS Code instance under test; see panel.test.ts. */
function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

describe("a window after the extension was uninstalled", function () {
  this.timeout(120000);

  it("U32 draws no line numbers and keeps the extension's settings in the settings file", async function () {
    const driver = VSBrowser.instance.driver;
    assert.ok(fs.readFileSync(userSettingsPath(), "utf8").includes(setting), "this test needs a setting of the extension in the user settings");
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "uninstalled-")), "lines.txt");
    fs.writeFileSync(file, ["a", "b", "c", "d"].join("\n"));
    await VSBrowser.instance.openResources(file);
    await driver.sleep(quietMs);
    const screen = await driver.executeScript<{ rows: number; numbers: string[]; containers: string[] }>(`
      return {
        rows: document.querySelectorAll(".monaco-editor .view-lines .view-line").length,
        numbers: [...document.querySelectorAll(".monaco-editor .view-lines span")]
          .map((span) => getComputedStyle(span, "::before").content)
          .filter((content) => /^"\\d+"$/.test(content)),
        containers: [...document.querySelectorAll(".activitybar .action-item a")].map((each) => each.getAttribute("aria-label") || ""),
      };
    `);
    assert.strictEqual(screen.rows, 4, "this test needs the four lines of the file on screen");
    assert.deepStrictEqual(screen.numbers, [], "line numbers are drawn although the extension was uninstalled");
    assert.deepStrictEqual(screen.containers.filter((label) => label.includes("LineNumberDeco")), [], "the settings panel is offered although the extension was uninstalled");
    assert.ok(fs.readFileSync(userSettingsPath(), "utf8").includes(setting), "the setting of the extension left the user settings");
  });
});
