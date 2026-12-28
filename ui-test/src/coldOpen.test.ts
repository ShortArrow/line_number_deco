import * as fs from "fs";
import * as path from "path";
import { By } from "selenium-webdriver";
import { ActivityBar, SideBarView, VSBrowser, WebviewView } from "vscode-extension-tester";
import * as assert from "assert";

/**
 * The first opening of the settings panel in a window, while settings.json
 * holds a color that is not text.
 *
 * The panel's html is built once, when the view is first shown, so this file
 * has to run before every other one that opens the view: the files run in the
 * order of their names, and this one is named to come first.
 */

/** How long VS Code is given to read an edit of the settings file. */
const readSettingsMs = 3000;

/** How long the webview iframe is given to appear in the sidebar. */
const frameTimeoutMs = 30000;

const setting = "LineNumberDeco.foreground";

/** The user settings file of the VS Code instance under test; see panel.test.ts. */
function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

function readSettings(): Record<string, unknown> {
  const file = userSettingsPath();
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>) : {};
}

describe("settings panel opened for the first time", function () {
  this.timeout(120000);

  let view: InstanceType<typeof WebviewView> | undefined;
  const driver = () => VSBrowser.instance.driver;

  after(async function () {
    await view?.switchBack();
    const settings = readSettings();
    delete settings[setting];
    fs.writeFileSync(userSettingsPath(), JSON.stringify(settings, null, 2));
    await driver().sleep(readSettingsMs);
  });

  it("U23 shows its rows while a color is saved as the number 0", async function () {
    fs.mkdirSync(path.dirname(userSettingsPath()), { recursive: true });
    fs.writeFileSync(userSettingsPath(), JSON.stringify({ ...readSettings(), [setting]: 0 }, null, 2));
    await driver().sleep(readSettingsMs);
    const control = await new ActivityBar().getViewControl("LineNumberDeco");
    assert.ok(control, "the extension contributes no LineNumberDeco view container");
    await control.openView();
    const sideBar = new SideBarView();
    await driver().wait(async () => await sideBar.isDisplayed(), frameTimeoutMs, "the sidebar never showed the settings view");
    view = new WebviewView(sideBar);
    await view.switchToFrame(frameTimeoutMs);
    const rows = await view.findWebElements(By.css("[data-row]"));
    assert.ok(rows.length > 0, "the panel shows no row");
    const field = await view.findWebElement(By.css('[data-hex-for="foreground"]'));
    assert.strictEqual(await field.getAttribute("value"), "", "the row shows a color where none it can show is saved");
  });
});
