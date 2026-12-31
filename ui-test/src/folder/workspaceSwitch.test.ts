import * as fs from "fs";
import * as path from "path";
import { By, WebElement } from "selenium-webdriver";
import { ActivityBar, SideBarView, VSBrowser, WebviewView } from "vscode-extension-tester";
import * as assert from "assert";
import { clickInView } from "../clickInView";

/**
 * A switch flipped there and back in the Workspace scope of the settings panel.
 *
 * The folder is the one the test run opens, panel-folder beside the tests.
 */

/** How long a late state message is given to redraw a row before the row counts as settled. */
const settleMs = 2000;

/** How long the webview iframe is given to appear in the sidebar. */
const frameTimeoutMs = 30000;

/** How long a save, or an edit of a settings file, is given to arrive. */
const saveTimeoutMs = 10000;

const section = "LineNumberDeco";
const switchKey = "enableSequentialDigits";
const switchSetting = `${section}.${switchKey}`;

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

describe("settings panel in a window with a folder: a switch flipped there and back", function () {
  this.timeout(240000);

  let view: InstanceType<typeof WebviewView>;
  const driver = () => VSBrowser.instance.driver;

  async function element(css: string): Promise<WebElement> {
    return await view.findWebElement(By.css(css));
  }

  async function rowIsPending(row: string): Promise<boolean> {
    const found = await element(`[data-row="${row}"]`);
    return ((await found.getAttribute("class")) ?? "").split(/\s+/).includes("pending");
  }

  /** Where the panel says the value the row shows is written. */
  async function sourceOfRow(row: string): Promise<string> {
    return await driver().executeScript<string>(
      "return document.querySelector('[data-row=\"' + arguments[0] + '\"]').dataset.source || '';",
      row
    );
  }

  async function switchIsOn(): Promise<boolean> {
    return await driver().executeScript<boolean>(
      "return document.querySelector('input[data-toggle=\"' + arguments[0] + '\"]').checked;",
      switchKey
    );
  }

  /** Flip the switch as a click on it does. */
  async function flip() {
    await driver().executeScript("document.querySelector('input[data-toggle=\"' + arguments[0] + '\"]').click();", switchKey);
  }

  async function selectScope(scope: "user" | "workspace") {
    await clickInView(await element(`input[name="scope"][value="${scope}"]`));
  }

  async function waitFor(what: string, holds: () => Promise<boolean> | boolean) {
    await driver().wait(async () => await holds(), saveTimeoutMs, what);
  }

  const ofUser = (setting: string) => settingsIn(userSettingsPath())[setting];
  const ofWorkspace = (setting: string) => settingsIn(workspaceSettingsPath())[setting];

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
    await selectScope("workspace");
  });

  afterEach(async function () {
    await clickInView(await element("button[data-reset-all]"));
    writeSettings(workspaceSettingsPath(), { [switchSetting]: undefined });
    writeSettings(userSettingsPath(), { [switchSetting]: undefined });
    await waitFor("the row never went back to its default", async () => (await sourceOfRow(switchKey)) === "default");
  });

  after(async function () {
    await view?.switchBack();
  });

  /** Flip the switch on and off again, then say what the row shows. */
  async function flipThereAndBack() {
    await flip();
    await flip();
    await driver().sleep(settleMs);
    assert.strictEqual(await switchIsOn(), false);
    return await rowIsPending(switchKey);
  }

  async function applySwitch() {
    await clickInView(await element(`button[data-apply-toggle="${switchKey}"]`));
  }

  it("U39 flipping a switch back to the off value saved for Workspace leaves the row marked until Apply clears the mark and leaves the saved value off", async function () {
    writeSettings(workspaceSettingsPath(), { [switchSetting]: false });
    await waitFor("the row never showed the value of the workspace", async () => (await sourceOfRow(switchKey)) === "workspace");
    assert.strictEqual(await flipThereAndBack(), true, "the row is not marked after the switch came back to the off the workspace holds");
    await applySwitch();
    await waitFor("the row is still marked after its Apply was saved", async () => !(await rowIsPending(switchKey)));
    assert.strictEqual(ofWorkspace(switchSetting), false);
    assert.strictEqual(ofUser(switchSetting), undefined);
  });

  it("U40 after a switch is flipped back to the off value it inherits from User, Apply saves off for Workspace, keeps the user value, and the row names Workspace as its source", async function () {
    writeSettings(userSettingsPath(), { [switchSetting]: false });
    await waitFor("the row never showed the value of the user", async () => (await sourceOfRow(switchKey)) === "user");
    assert.strictEqual(await flipThereAndBack(), true, "the row is not marked after the switch came back to the off the user holds");
    await applySwitch();
    await waitFor("the workspace settings never held the off the user holds", () => ofWorkspace(switchSetting) === false);
    assert.strictEqual(ofUser(switchSetting), false);
    await waitFor("the row never named the workspace as the place of its value", async () => (await sourceOfRow(switchKey)) === "workspace");
    await waitFor("the row is still marked after its Apply was saved", async () => !(await rowIsPending(switchKey)));
    writeSettings(userSettingsPath(), { [switchSetting]: true });
    await selectScope("user");
    await waitFor("the User row never showed the switch turned on in the user settings", async () => await switchIsOn());
    await selectScope("workspace");
    await waitFor("the Workspace row did not keep the switch off once the user settings turned it on", async () => !(await switchIsOn()));
    assert.strictEqual(await sourceOfRow(switchKey), "workspace");
  });

  it("U52 with the text false in the workspace settings and true in the user settings, the Workspace row shows on and names User as its source, and flipping it off and clicking its Apply writes false over the workspace text and leaves the user setting on", async function () {
    writeSettings(userSettingsPath(), { [switchSetting]: true });
    writeSettings(workspaceSettingsPath(), { [switchSetting]: "false" });
    await waitFor("the Workspace row never showed the on of the user settings", async () => await switchIsOn());
    assert.strictEqual(await sourceOfRow(switchKey), "user", "the row names the workspace, which holds text, as the place of its value");
    await flip();
    await driver().sleep(settleMs);
    assert.strictEqual(await switchIsOn(), false, "the flip over the text of the workspace did not stay");
    assert.strictEqual(await rowIsPending(switchKey), true, "the row is not marked after the flip over the text of the workspace");
    await applySwitch();
    await waitFor("the workspace settings never held off in place of the text", () => ofWorkspace(switchSetting) === false);
    assert.strictEqual(ofUser(switchSetting), true, "the user settings lost their on");
    await waitFor("the row never named the workspace once it held off", async () => (await sourceOfRow(switchKey)) === "workspace");
  });

  it("U41 with nothing saved, flipping a switch on and back off leaves the row marked, and its Apply writes off only into the workspace settings", async function () {
    assert.strictEqual(await sourceOfRow(switchKey), "default");
    assert.strictEqual(await flipThereAndBack(), true, "the row is not marked after the switch came back to its default");
    await applySwitch();
    await waitFor("the workspace settings never held the off that was saved nowhere", () => ofWorkspace(switchSetting) === false);
    assert.strictEqual(ofUser(switchSetting), undefined);
    await waitFor("the row is still marked after its Apply was saved", async () => !(await rowIsPending(switchKey)));
  });
});
