import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as assert from "assert";
import { VSBrowser } from "vscode-extension-tester";

/**
 * A line that wraps is one line of the document shown on several rows. The
 * extension hands VS Code one number per document line; only a real window
 * shows on how many rows VS Code paints it.
 */

/** How long VS Code is given to read the settings file, open the file and paint it. */
const paintTimeoutMs = 15000;

/** The user settings file of the VS Code instance under test; see panel.test.ts. */
function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

describe("line numbers of a wrapped line", function () {
  this.timeout(120000);

  const driver = () => VSBrowser.instance.driver;
  let original = "";

  /** The rows of the editor on screen, and the line numbers painted in it from top to bottom. */
  async function painted(): Promise<{ rows: number; numbers: string[] }> {
    return await driver().executeScript(`
      const numbers = [...document.querySelectorAll(".monaco-editor .view-lines span")]
        .map((span) => ({ top: span.getBoundingClientRect().top, content: getComputedStyle(span, "::before").content }))
        .filter(({ content }) => /^"\\d+"$/.test(content))
        .sort((a, b) => a.top - b.top)
        .map(({ content }) => content.slice(1, -1));
      return { rows: document.querySelectorAll(".monaco-editor .view-lines .view-line").length, numbers };
    `);
  }

  before(function () {
    original = fs.readFileSync(userSettingsPath(), "utf8");
  });

  after(function () {
    fs.writeFileSync(userSettingsPath(), original);
  });

  it("U31 paints one number for a line that wraps over several rows", async function () {
    const settings = JSON.parse(original) as Record<string, unknown>;
    fs.writeFileSync(userSettingsPath(), JSON.stringify({ ...settings, "editor.wordWrap": "on" }, null, 2));
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wrap-")), "wrapped.txt");
    fs.writeFileSync(file, ["first", "word ".repeat(120), "last"].join("\n"));
    await VSBrowser.instance.openResources(file);
    try {
      await driver().wait(async () => {
        const { rows, numbers } = await painted();
        return rows > 3 && numbers.length === 3;
      }, paintTimeoutMs);
    } catch {
      // The assertions below name what is wrong.
    }
    const { rows, numbers } = await painted();
    if (rows <= 3) {
      const before = JSON.stringify({ rows, numbers });
      fs.writeFileSync(userSettingsPath(), JSON.stringify({ ...settings, "editor.wordWrap": "on" }, null, 4));
      await driver().wait(async () => (await painted()).rows > 3, 10000).catch(() => undefined);
      console.log(`PROBE not wrapped ${before}; after writing the same settings again ${JSON.stringify(await painted())}`);
    }
    assert.ok(rows > 3, `this test needs the second line to wrap, and the file shows on ${rows} rows`);
    assert.deepStrictEqual(numbers, ["1", "1", "2"], "the three lines of the file are not numbered once each");
  });
});
