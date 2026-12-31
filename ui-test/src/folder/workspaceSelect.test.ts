import * as fs from "fs";
import * as path from "path";
import { By, WebElement } from "selenium-webdriver";
import { ActivityBar, SideBarView, VSBrowser, WebviewView } from "vscode-extension-tester";
import * as assert from "assert";
import { clickInView } from "../clickInView";

/**
 * An option of a select clicked that the row already shows, in the Workspace
 * scope of the settings panel.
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

describe("settings panel in a window with a folder: an option the row already shows", function () {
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
    writeSettings(workspaceSettingsPath(), { [selectSetting]: undefined });
    writeSettings(userSettingsPath(), { [selectSetting]: undefined });
    await waitFor("the row never went back to its default", async () => (await sourceOfRow(selectSetting)) === "default");
  });

  after(async function () {
    await view?.switchBack();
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

  it("U46 clicking the rainbow minimum contrast of 7 already saved for Workspace marks the row until Apply clears the mark and leaves the saved value at 7", async function () {
    writeSettings(workspaceSettingsPath(), { [selectSetting]: "7" });
    await waitFor("the row never showed the value of the workspace", async () => (await sourceOfRow(selectSetting)) === "workspace");
    assert.strictEqual(await clickShownOption("7"), true, "the row is not marked after a click on the option the workspace holds");
    await applySelect();
    await waitFor("the row is still marked after the Apply of the option the workspace holds", async () => !(await rowIsPending(selectSetting)));
    assert.strictEqual(ofWorkspace(selectSetting), "7");
    assert.strictEqual(ofUser(selectSetting), undefined);
  });

  it("U47 clicking the rainbow minimum contrast of 7 inherited from User marks the Workspace row, and Apply saves 7 for Workspace so the row keeps it when the user setting changes", async function () {
    writeSettings(userSettingsPath(), { [selectSetting]: "7" });
    await waitFor("the row never showed the value of the user", async () => (await sourceOfRow(selectSetting)) === "user");
    assert.strictEqual(await clickShownOption("7"), true, "the row is not marked after a click on the option the user holds");
    await applySelect();
    await waitFor("the workspace settings never held the option the user holds", () => ofWorkspace(selectSetting) === "7");
    assert.strictEqual(ofUser(selectSetting), "7");
    await waitFor("the row never named the workspace as the place of its option", async () => (await sourceOfRow(selectSetting)) === "workspace");
    await waitFor("the row is still marked after the Apply of the option the user holds", async () => !(await rowIsPending(selectSetting)));
    writeSettings(userSettingsPath(), { [selectSetting]: "3" });
    await selectScope("user");
    await waitFor("the User row never showed the option the user settings changed to", async () => (await markedOption()) === "3");
    await selectScope("workspace");
    await waitFor("the Workspace row did not keep its option once the user settings changed", async () => (await markedOption()) === "7");
  });

  it("U48 with nothing saved, clicking the default rainbow minimum contrast of 4.5 marks the Workspace row, and its Apply writes 4.5 only into the workspace settings", async function () {
    assert.strictEqual(await sourceOfRow(selectSetting), "default");
    assert.strictEqual(await clickShownOption("4.5"), true, "the row is not marked after a click on the default option");
    await applySelect();
    await waitFor("the workspace settings never held the option that was saved nowhere", () => ofWorkspace(selectSetting) === "4.5");
    assert.strictEqual(ofUser(selectSetting), undefined);
    await waitFor("the row is still marked after the Apply of the default option", async () => !(await rowIsPending(selectSetting)));
  });
});
