import * as fs from "fs";
import * as path from "path";
import { By, WebElement } from "selenium-webdriver";
import { ActivityBar, SideBarView, VSBrowser, WebviewView } from "vscode-extension-tester";
import * as assert from "assert";
import { clickInView } from "../clickInView";

/**
 * A switch flipped there and back, and an option clicked that the row already
 * shows, in the Workspace scope of the settings panel.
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
const selectSetting = `${section}.rainbowMinimumContrast`;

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

describe("settings panel in a window with a folder: a value the row already shows", function () {
  this.timeout(240000);

  let view: InstanceType<typeof WebviewView>;
  const driver = () => VSBrowser.instance.driver;

  async function element(css: string): Promise<WebElement> {
    return await view.findWebElement(By.css(css));
  }

  /** The row of a switch is named by its key, the row of a select by its full setting name. */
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

  /** The option of the select row that carries the mark, if any does. */
  async function markedOption(): Promise<string | null> {
    return await driver().executeScript<string | null>(
      "var marked = document.querySelector('[data-select-for=\"' + arguments[0] + '\"][data-current=\"true\"]');" +
        "return marked ? marked.dataset.value : null;",
      selectSetting
    );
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
    writeSettings(workspaceSettingsPath(), { [switchSetting]: undefined, [selectSetting]: undefined });
    writeSettings(userSettingsPath(), { [switchSetting]: undefined, [selectSetting]: undefined });
    await waitFor("the rows never went back to their defaults", async () =>
      (await sourceOfRow(switchKey)) === "default" && (await sourceOfRow(selectSetting)) === "default"
    );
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

  it("X1 switch, the workspace holds off itself", async function () {
    writeSettings(workspaceSettingsPath(), { [switchSetting]: false });
    await waitFor("the row never showed the value of the workspace", async () => (await sourceOfRow(switchKey)) === "workspace");
    assert.strictEqual(await flipThereAndBack(), true, "X1 the row is not marked");
    await applySwitch();
    await waitFor("X1 the row is still marked after Apply", async () => !(await rowIsPending(switchKey)));
    assert.strictEqual(ofWorkspace(switchSetting), false);
    assert.strictEqual(ofUser(switchSetting), undefined);
  });

  it("X2 switch, the user holds off and the workspace nothing", async function () {
    writeSettings(userSettingsPath(), { [switchSetting]: false });
    await waitFor("the row never showed the value of the user", async () => (await sourceOfRow(switchKey)) === "user");
    assert.strictEqual(await flipThereAndBack(), true, "X2 the row is not marked");
    await applySwitch();
    await waitFor("X2 the workspace never got the switch", () => ofWorkspace(switchSetting) === false);
    assert.strictEqual(ofUser(switchSetting), false);
    await waitFor("X2 the row never named the workspace as its source", async () => (await sourceOfRow(switchKey)) === "workspace");
  });

  it("X3 switch, nothing is saved anywhere", async function () {
    assert.strictEqual(await sourceOfRow(switchKey), "default");
    assert.strictEqual(await flipThereAndBack(), true, "X3 the row is not marked");
    await applySwitch();
    await waitFor("X3 the workspace never got the switch", () => ofWorkspace(switchSetting) === false);
    assert.strictEqual(ofUser(switchSetting), undefined);
  });

  /** Click the option the row already marks, then say whether the row is marked as changed. */
  async function clickShownOption(value: string) {
    assert.strictEqual(await markedOption(), value);
    await clickInView(await element(`[data-select-for="${selectSetting}"][data-value="${value}"]`));
    await driver().sleep(settleMs);
    return await rowIsPending(selectSetting);
  }

  async function applySelect() {
    await clickInView(await element(`button[data-apply="${selectSetting}"]`));
  }

  it("X4 select, the workspace holds the option itself", async function () {
    writeSettings(workspaceSettingsPath(), { [selectSetting]: "7" });
    await waitFor("the row never showed the value of the workspace", async () => (await sourceOfRow(selectSetting)) === "workspace");
    assert.strictEqual(await clickShownOption("7"), true, "X4 the row is not marked");
    await applySelect();
    await waitFor("X4 the row is still marked after Apply", async () => !(await rowIsPending(selectSetting)));
    assert.strictEqual(ofWorkspace(selectSetting), "7");
    assert.strictEqual(ofUser(selectSetting), undefined);
  });

  it("X5 select, the user holds the option and the workspace nothing", async function () {
    writeSettings(userSettingsPath(), { [selectSetting]: "7" });
    await waitFor("the row never showed the value of the user", async () => (await sourceOfRow(selectSetting)) === "user");
    assert.strictEqual(await clickShownOption("7"), true, "X5 the row is not marked");
    await applySelect();
    await waitFor("X5 the workspace never got the option", () => ofWorkspace(selectSetting) === "7");
    assert.strictEqual(ofUser(selectSetting), "7");
  });

  it("X6 select, nothing is saved anywhere", async function () {
    assert.strictEqual(await sourceOfRow(selectSetting), "default");
    assert.strictEqual(await clickShownOption("4.5"), true, "X6 the row is not marked");
    await applySelect();
    await waitFor("X6 the workspace never got the option", () => ofWorkspace(selectSetting) === "4.5");
    assert.strictEqual(ofUser(selectSetting), undefined);
  });
});
