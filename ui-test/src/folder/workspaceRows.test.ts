import * as fs from "fs";
import * as path from "path";
import { By, WebElement } from "selenium-webdriver";
import { ActivityBar, SideBarView, VSBrowser, WebviewView } from "vscode-extension-tester";
import * as assert from "assert";
import { clickInView } from "../clickInView";

/**
 * The color rows of the settings panel in the Workspace scope, clicked in a
 * window that has a folder open: only there does the panel offer the scope.
 *
 * The folder is the one the test run opens, panel-folder beside the tests.
 */

/** How long the webview iframe is given to appear in the sidebar. */
const frameTimeoutMs = 30000;

/** How long a save, or an edit of a settings file, is given to arrive. */
const saveTimeoutMs = 10000;

const section = "LineNumberDeco";
const key = "foreground";
const setting = `${section}.${key}`;

function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

function workspaceSettingsPath(): string {
  return path.join(path.resolve("panel-folder"), ".vscode", "settings.json");
}

function settingsIn(file: string): Record<string, unknown> {
  if (!fs.existsSync(file)) {
    return {};
  }
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    // Caught mid-write; the next poll reads the finished file.
    return {};
  }
}

function writeSettings(file: string, patch: Record<string, unknown>) {
  const settings = settingsIn(file);
  for (const [name, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete settings[name];
    } else {
      settings[name] = value;
    }
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(settings, null, 2));
}

describe("settings panel in a window with a folder", function () {
  this.timeout(240000);

  let view: InstanceType<typeof WebviewView>;
  const driver = () => VSBrowser.instance.driver;

  async function element(css: string): Promise<WebElement> {
    return await view.findWebElement(By.css(css));
  }

  async function shownHex(): Promise<string> {
    return await driver().executeScript<string>(
      "return document.querySelector('[data-hex-for=\"' + arguments[0] + '\"]').value;",
      key
    );
  }

  /** Where the panel says the value the row shows is written. */
  async function sourceOfRow(): Promise<string> {
    return await driver().executeScript<string>(
      "return document.querySelector('[data-row=\"' + arguments[0] + '\"]').dataset.source || '';",
      key
    );
  }

  /** Put text into the row's hex field with the field focused, as typing it does. */
  async function type(text: string) {
    await driver().executeScript(
      "var field = document.querySelector('[data-hex-for=\"' + arguments[0] + '\"]');" +
        "field.focus();" +
        "field.value = arguments[1];" +
        "field.dispatchEvent(new Event('input'));",
      key,
      text
    );
  }

  async function selectScope(scope: "user" | "workspace") {
    await clickInView(await element(`input[name="scope"][value="${scope}"]`));
  }

  async function apply() {
    await clickInView(await element(`button[data-apply="${key}"]`));
  }

  async function waitFor(what: string, holds: () => Promise<boolean> | boolean) {
    await driver().wait(async () => await holds(), saveTimeoutMs, what);
  }

  const ofUser = () => settingsIn(userSettingsPath())[setting];
  const ofWorkspace = () => settingsIn(workspaceSettingsPath())[setting];

  before(async function () {
    const control = await new ActivityBar().getViewControl("LineNumberDeco");
    assert.ok(control, "the extension contributes no LineNumberDeco view container");
    await control.openView();
    const sideBar = new SideBarView();
    await driver().wait(async () => await sideBar.isDisplayed(), frameTimeoutMs, "the sidebar never showed the settings view");
    view = new WebviewView(sideBar);
    await view.switchToFrame(frameTimeoutMs);
  });

  beforeEach(async function () {
    await selectScope("user");
    await type("#00bb00");
    await apply();
    await waitFor("the color of the user was never saved", () => ofUser() === "#00bb00");
    await selectScope("workspace");
    await waitFor("the Workspace row never showed the color of the user", async () => (await shownHex()) === "#00bb00");
  });

  afterEach(async function () {
    await clickInView(await element("button[data-reset-all]"));
    writeSettings(workspaceSettingsPath(), { [setting]: undefined });
  });

  after(async function () {
    writeSettings(userSettingsPath(), { [setting]: undefined });
    await view?.switchBack();
  });

  it("U34 an emptied Workspace row that held a color of its own follows the color of the user again", async function () {
    await type("#123456");
    await apply();
    await waitFor("the color of the workspace was never saved", () => ofWorkspace() === "#123456");
    await type("");
    await apply();
    await waitFor(
      "the workspace settings still hold a value for the emptied row",
      () => !(setting in settingsIn(workspaceSettingsPath()))
    );
    await waitFor("the row never showed the color of the user again", async () => (await shownHex()) === "#00bb00");
    assert.strictEqual(await sourceOfRow(), "user");
    assert.strictEqual(ofUser(), "#00bb00");
  });

  it("U35 an emptied Workspace row that shows the color of the user saves nothing for the workspace", async function () {
    await type("");
    await apply();
    await waitFor("the row never showed the color of the user again", async () => (await shownHex()) === "#00bb00");
    assert.strictEqual(setting in settingsIn(workspaceSettingsPath()), false, "the workspace settings hold a value for the emptied row");
    assert.strictEqual(ofUser(), "#00bb00");
  });

  it("U36 Apply on a Workspace row that holds an empty color written in settings.json removes it, and the row follows the color of the user", async function () {
    writeSettings(workspaceSettingsPath(), { [setting]: "" });
    await waitFor("the panel never showed the empty color of the workspace", async () => (await sourceOfRow()) === "workspace");
    assert.strictEqual(await shownHex(), "");
    await apply();
    await waitFor(
      "the workspace settings still hold the empty color",
      () => !(setting in settingsIn(workspaceSettingsPath()))
    );
    await waitFor("the row never showed the color of the user", async () => (await shownHex()) === "#00bb00");
  });
});
