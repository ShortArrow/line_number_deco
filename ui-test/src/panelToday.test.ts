import * as fs from "fs";
import * as path from "path";
import { By, WebElement } from "selenium-webdriver";
import { ActivityBar, SideBarView, VSBrowser, WebviewView } from "vscode-extension-tester";
import * as assert from "assert";
import { clickInView } from "./clickInView";

/**
 * What the settings panel does today in the cases docs/user-actions.md marks
 * as differing from what a user expects.
 *
 * Each test shows today's behaviour, not the wanted one: when one of these
 * behaviours is changed on purpose, its test and its row change with it.
 */

/** How long a late state message is given to redraw a row before the row counts as settled. */
const settleMs = 2000;

/** How long the webview iframe is given to appear in the sidebar. */
const frameTimeoutMs = 30000;

/** How long a save, or an edit of the settings file, is given to arrive. */
const saveTimeoutMs = 10000;

const section = "LineNumberDeco";

/** The row whose field shows that an edit of the settings file has reached the panel. */
const markerKey = "warningForeground";

/** The user settings file of the VS Code instance under test; see panel.test.ts. */
function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

function savedSettings(): Record<string, unknown> {
  const file = userSettingsPath();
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

function saved(key: string): unknown {
  return savedSettings()[`${section}.${key}`];
}

describe("settings panel today", function () {
  this.timeout(240000);

  let view: InstanceType<typeof WebviewView>;
  let edits = 0;
  const written = new Set<string>();
  const driver = () => VSBrowser.instance.driver;

  async function element(css: string): Promise<WebElement> {
    return await view.findWebElement(By.css(css));
  }

  async function rowIsPending(key: string): Promise<boolean> {
    const row = await element(`[data-row="${key}"]`);
    return ((await row.getAttribute("class")) ?? "").split(/\s+/).includes("pending");
  }

  async function shownHex(key: string): Promise<string> {
    return await driver().executeScript<string>(
      "return document.querySelector('[data-hex-for=\"' + arguments[0] + '\"]').value;",
      key
    );
  }

  /** The option of a select row that carries the mark, if any does. */
  async function markedOption(key: string): Promise<string | null> {
    return await driver().executeScript<string | null>(
      "var marked = document.querySelector('[data-select-for=\"' + arguments[0] + '\"][data-current=\"true\"]');" +
        "return marked ? marked.dataset.value : null;",
      key
    );
  }

  async function switchIsOn(key: string): Promise<boolean> {
    return await driver().executeScript<boolean>(
      "return document.querySelector('input[data-toggle=\"' + arguments[0] + '\"]').checked;",
      key
    );
  }

  /** Flip a switch as a click on it does. */
  async function flip(key: string) {
    await driver().executeScript("document.querySelector('input[data-toggle=\"' + arguments[0] + '\"]').click();", key);
  }

  /** Give a row's native picker a color, as dragging in it does. */
  async function pick(key: string, hex: string) {
    await driver().executeScript(
      "var input = document.querySelector('input[type=\"color\"][data-key=\"' + arguments[0] + '\"]');" +
        "input.value = arguments[1];" +
        "input.dispatchEvent(new Event('input'));",
      key,
      hex
    );
  }

  /** Put text into a row's hex field with the field focused, as typing it does. */
  async function type(key: string, text: string) {
    await driver().executeScript(
      "var field = document.querySelector('[data-hex-for=\"' + arguments[0] + '\"]');" +
        "field.focus();" +
        "field.value = arguments[1];" +
        "field.dispatchEvent(new Event('input'));",
      key,
      text
    );
  }

  async function waitForSaved(key: string, value: unknown) {
    await driver().wait(
      async () => saved(key) === value,
      saveTimeoutMs,
      `${key} never reached the settings file as ${JSON.stringify(value)}; it holds ${JSON.stringify(saved(key))}`
    );
  }

  /**
   * Edit the settings file as a reader editing settings.json does, and wait
   * until the panel has drawn a state message that carries the edit.
   *
   * @param patch the settings of this extension to write, or to remove when undefined
   */
  async function editSettingsFile(patch: Record<string, unknown>) {
    edits += 1;
    const marker = "#0a0b" + String(edits).padStart(2, "0");
    const settings = savedSettings();
    for (const [key, value] of Object.entries({ ...patch, [markerKey]: marker })) {
      written.add(key);
      if (value === undefined) {
        delete settings[`${section}.${key}`];
      } else {
        settings[`${section}.${key}`] = value;
      }
    }
    fs.writeFileSync(userSettingsPath(), JSON.stringify(settings, null, 2));
    await driver().wait(
      async () => (await shownHex(markerKey)) === marker,
      saveTimeoutMs,
      "the panel never showed an edit of the settings file"
    );
  }

  before(async function () {
    const control = await new ActivityBar().getViewControl("LineNumberDeco");
    assert.ok(control, "the extension contributes no LineNumberDeco view container");
    await control.openView();
    const sideBar = new SideBarView();
    await driver().wait(async () => await sideBar.isDisplayed(), frameTimeoutMs, "the sidebar never showed the settings view");
    view = new WebviewView(sideBar);
    await view.switchToFrame(frameTimeoutMs);
  });

  afterEach(async function () {
    await clickInView(await element("button[data-reset-all]"));
  });

  after(async function () {
    const settings = savedSettings();
    for (const key of written) {
      delete settings[`${section}.${key}`];
    }
    fs.writeFileSync(userSettingsPath(), JSON.stringify(settings, null, 2));
    await view?.switchBack();
  });

  async function shownInPicker(key: string): Promise<string> {
    return await driver().executeScript<string>(
      "return document.querySelector('input[type=\"color\"][data-key=\"' + arguments[0] + '\"]').value;",
      key
    );
  }

  async function fieldIsInvalid(key: string): Promise<boolean> {
    const field = await element(`[data-hex-for="${key}"]`);
    return ((await field.getAttribute("class")) ?? "").split(/\s+/).includes("invalid");
  }

  it("U19 shows a picked color in the hex field and saves nothing", async function () {
    const key = "foreground";
    const before = saved(key);
    await pick(key, "#223344");
    await driver().sleep(settleMs);
    assert.strictEqual(await shownHex(key), "#223344", "the hex field does not show the picked color");
    assert.strictEqual(await rowIsPending(key), true);
    assert.strictEqual(saved(key), before, "picking a color saved it");
  });

  it("U20 marks a field invalid for text that is no hex color and keeps the staged color", async function () {
    const key = "activeForeground";
    written.add(key);
    await pick(key, "#223344");
    for (const text of ["#12", "#fff", "red"]) {
      await type(key, text);
      assert.strictEqual(await fieldIsInvalid(key), true, `the field is not marked invalid for ${text}`);
    }
    await type(key, "");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved(key, "#223344");
  });

  it("U21 saves nothing and marks the field invalid when Apply is clicked on text that is no hex color", async function () {
    const key = "centerColorOfRainbow";
    const before = saved(key);
    await type(key, "red");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(saved(key), before, "Apply saved text that is no hex color");
    assert.strictEqual(await fieldIsInvalid(key), true, "the field is not marked invalid after Apply");
  });

  it("U22 shows a saved css color name in the field and black in the picker", async function () {
    const key = "foreground";
    await editSettingsFile({ [key]: "red" });
    assert.strictEqual(await shownHex(key), "red", "the field does not show the saved name");
    assert.strictEqual(await shownInPicker(key), "#000000");
  });

  it("U12 with nothing saved, flipping a switch on and back off leaves the row marked, and its Apply writes off into the user settings", async function () {
    const key = "enableSequentialDigits";
    written.add(key);
    assert.strictEqual(saved(key), undefined, "the switch was already saved before the test");
    await flip(key);
    await flip(key);
    await driver().sleep(settleMs);
    assert.strictEqual(await switchIsOn(key), false);
    assert.strictEqual(await rowIsPending(key), true, "the row is no longer marked after the switch came back");
    assert.strictEqual(saved(key), undefined, "a flip alone saved the switch");
    await clickInView(await element(`button[data-apply-toggle="${key}"]`));
    await waitForSaved(key, false);
    await driver().wait(async () => !(await rowIsPending(key)), settleMs, "the row is still marked after its Apply was saved");
  });

  it("U13 with nothing saved, clicking the default rainbow minimum contrast of 4.5 marks the row, and its Apply writes 4.5 into the user settings", async function () {
    const key = `${section}.rainbowMinimumContrast`;
    written.add("rainbowMinimumContrast");
    assert.strictEqual(saved("rainbowMinimumContrast"), undefined, "the option was already saved before the test");
    const inForce = await markedOption(key);
    assert.strictEqual(inForce, "4.5");
    await clickInView(await element(`[data-select-for="${key}"][data-value="4.5"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked after the click");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await waitForSaved("rainbowMinimumContrast", "4.5");
  });

  it("U38 flipping a switch back to the off value saved for User leaves the row marked until Apply clears the mark and leaves the saved value off", async function () {
    const key = "enableMultiplesOfFive";
    await editSettingsFile({ [key]: false });
    await flip(key);
    await flip(key);
    await driver().sleep(settleMs);
    assert.strictEqual(await switchIsOn(key), false);
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked after the switch came back to the saved state");
    await clickInView(await element(`button[data-apply-toggle="${key}"]`));
    await driver().wait(async () => !(await rowIsPending(key)), settleMs, "the row is still marked after its Apply");
    assert.strictEqual(saved(key), false);
    await editSettingsFile({ [key]: undefined });
  });

  it("U42 with nothing saved, flipping enableRelativeLine off and back on leaves the row marked, and its Apply writes on into the user settings", async function () {
    const key = "enableRelativeLine";
    written.add(key);
    assert.strictEqual(saved(key), undefined, "the switch was already saved before the test");
    assert.strictEqual(await switchIsOn(key), true);
    await flip(key);
    await flip(key);
    await driver().sleep(settleMs);
    assert.strictEqual(await switchIsOn(key), true);
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked after the switch came back on");
    await clickInView(await element(`button[data-apply-toggle="${key}"]`));
    await waitForSaved(key, true);
    assert.strictEqual(saved(key), true, "Apply did not write the on that was saved nowhere");
    await driver().wait(async () => !(await rowIsPending(key)), saveTimeoutMs, "the row is still marked after the save");
  });

  it("U43 with nothing saved, flipping a switch on and back off leaves the row marked, and Apply all writes off into the user settings", async function () {
    const key = "enableDiagnostics";
    written.add(key);
    assert.strictEqual(saved(key), undefined, "the switch was already saved before the test");
    await flip(key);
    await flip(key);
    await driver().sleep(settleMs);
    assert.strictEqual(await switchIsOn(key), false);
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked before Apply all");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved(key, false);
    assert.strictEqual(saved(key), false, "Apply all did not write the off that was saved nowhere");
    await driver().wait(async () => !(await rowIsPending(key)), saveTimeoutMs, "the row is still marked after the save");
  });

  it("U44 clicking the rainbow minimum contrast of 7 already saved for User marks the row until Apply clears the mark and leaves the saved value at 7", async function () {
    const key = `${section}.rainbowMinimumContrast`;
    await editSettingsFile({ rainbowMinimumContrast: "7" });
    assert.strictEqual(await markedOption(key), "7");
    await clickInView(await element(`[data-select-for="${key}"][data-value="7"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked after a click on the saved option");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await driver().wait(async () => !(await rowIsPending(key)), saveTimeoutMs, "the row is still marked after the Apply of the saved option");
    assert.strictEqual(saved("rainbowMinimumContrast"), "7");
  });

  it("U45 with nothing saved, clicking the default rainbow minimum contrast of 4.5 marks the row, and Apply all writes 4.5 into the user settings", async function () {
    const key = `${section}.rainbowMinimumContrast`;
    await editSettingsFile({ rainbowMinimumContrast: undefined });
    assert.strictEqual(await markedOption(key), "4.5");
    await clickInView(await element(`[data-select-for="${key}"][data-value="4.5"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked before Apply all");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved("rainbowMinimumContrast", "4.5");
    assert.strictEqual(saved("rainbowMinimumContrast"), "4.5", "Apply all did not write the option that was saved nowhere");
    await driver().wait(async () => !(await rowIsPending(key)), saveTimeoutMs, "the row is still marked after Apply all");
  });

  it("U49 with nothing saved, clicking the default on option for Built-in line numbers marks the row, and its Apply writes on into the user settings", async function () {
    const key = "editor.lineNumbers";
    const settings = savedSettings();
    delete settings[key];
    fs.writeFileSync(userSettingsPath(), JSON.stringify(settings, null, 2));
    await editSettingsFile({});
    assert.strictEqual(await markedOption(key), "on");
    await clickInView(await element(`[data-select-for="${key}"][data-value="on"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(await rowIsPending(key), true, "the row of the built-in numbers is not marked after a click on the default option");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await driver().wait(
      async () => savedSettings()[key] === "on",
      saveTimeoutMs,
      "Apply did not write the default option of the built-in numbers"
    );
    await driver().wait(async () => !(await rowIsPending(key)), saveTimeoutMs, "the row of the built-in numbers is still marked after its Apply");
    const after = savedSettings();
    delete after[key];
    fs.writeFileSync(userSettingsPath(), JSON.stringify(after, null, 2));
    await editSettingsFile({});
  });

  it("U14 today Apply all saves the picked color of a row whose field was then edited to text that is no color", async function () {
    const key = "foregroundColorOfSequentialDigits";
    written.add(key);
    await pick(key, "#445566");
    await type(key, "zz");
    assert.strictEqual(await shownHex(key), "zz");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved(key, "#445566");
  });

  it("U15 an emptied field and Apply save the empty color, which leaves the theme color in force", async function () {
    const key = "foregroundColorOfMultiplesOfFive";
    written.add(key);
    await type(key, "#778899");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await waitForSaved(key, "#778899");
    await type(key, "");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await waitForSaved(key, "");
  });

  it("U33 an emptied field is left alone by Apply all, which saves the other rows", async function () {
    const key = "foregroundColorOfSequentialDigits";
    const other = "foregroundColorOfRepeatingDigits";
    written.add(key);
    written.add(other);
    await type(key, "#556677");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await waitForSaved(key, "#556677");
    await type(key, "");
    await type(other, "#665544");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved(other, "#665544");
    assert.strictEqual(saved(key), "#556677", "Apply all emptied a row whose field was only cleared");
  });

  it("U16 a state message leaves a hex field being typed in alone, also when the picker was moved just before", async function () {
    const key = "errorForeground";
    written.add(key);
    await pick(key, "#111111");
    await type(key, "#12");
    assert.strictEqual(await shownHex(key), "#12");
    const focused = await driver().executeScript<boolean>(
      "return document.activeElement === document.querySelector('[data-hex-for=\"' + arguments[0] + '\"]');",
      key
    );
    assert.strictEqual(focused, true, "the field lost the focus before the state message");
    await editSettingsFile({});
    assert.strictEqual(await shownHex(key), "#12", "the typed text was replaced by the picked color");
  });

  it("U17 today a minimum contrast saved as a number drops the mark of a picked option, and only Apply all saves it", async function () {
    const key = `${section}.rainbowMinimumContrast`;
    await editSettingsFile({ rainbowMinimumContrast: 3 });
    assert.strictEqual(await markedOption(key), null, "an option is marked for a number no option stands for");
    await clickInView(await element(`[data-select-for="${key}"][data-value="7"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(await markedOption(key), null, "the picked option kept its mark");
    await clickInView(await element(`button[data-apply="${key}"]`));
    await driver().sleep(settleMs);
    assert.strictEqual(saved("rainbowMinimumContrast"), 3, "the row's Apply wrote something");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved("rainbowMinimumContrast", "7");
  });

  it("U18 a default-off switch saved as the text false for User shows off, flipping it keeps it on and marks the row as changed, and the row's Apply writes true over the text", async function () {
    const key = "enableRepeatingDigits";
    await editSettingsFile({ [key]: "false" });
    assert.strictEqual(await switchIsOn(key), false);
    await flip(key);
    assert.strictEqual(await switchIsOn(key), true);
    await editSettingsFile({});
    assert.strictEqual(await switchIsOn(key), true, "the flipped switch went back off at the next state message");
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked after the flip over the text");
    await clickInView(await element(`button[data-apply-toggle="${key}"]`));
    await waitForSaved(key, true);
    assert.strictEqual(saved(key), true, "Apply did not write on over the text");
    await driver().wait(async () => !(await rowIsPending(key)), saveTimeoutMs, "the row is still marked after the text was replaced");
  });

  it("U50 relative numbers saved as the text false for User show on by default and the row stays unmarked", async function () {
    const key = "enableRelativeLine";
    await editSettingsFile({ [key]: "false" });
    assert.strictEqual(await switchIsOn(key), true, "the text false is shown as a switch turned off");
    assert.strictEqual(await rowIsPending(key), false, "the row is marked though nothing was flipped");
    await editSettingsFile({ [key]: undefined });
  });

  it("U51 a default-off switch saved as the text true for User shows off, flipping it marks the row as changed, and Apply all writes true over the text", async function () {
    const key = "enableSequentialDigits";
    await editSettingsFile({ [key]: "true" });
    assert.strictEqual(await switchIsOn(key), false, "the text true is shown as a switch turned on");
    await flip(key);
    await editSettingsFile({});
    assert.strictEqual(await rowIsPending(key), true, "the row is not marked after the flip over the text true");
    await clickInView(await element("button[data-apply-all]"));
    await waitForSaved(key, true);
    assert.strictEqual(saved(key), true, "Apply all did not write on over the text true");
  });
});
