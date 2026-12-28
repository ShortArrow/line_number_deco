import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { VSBrowser } from "vscode-extension-tester";

// Exploration only: what a window shows once the extension was uninstalled.

const say = (what: string, value: unknown) => console.log(`EXPLORE ${what}: ${JSON.stringify(value)}`);

function userSettingsPath(): string {
  const storage = process.env.TEST_RESOURCES ?? path.resolve(".resources");
  return path.join(storage, "settings", "User", "settings.json");
}

describe("EXPLORE after uninstall", function () {
  this.timeout(120000);
  it("shows", async function () {
    const driver = VSBrowser.instance.driver;
    say("settings before", fs.readFileSync(userSettingsPath(), "utf8").split("\n").filter((line) => /LineNumberDeco/.test(line)));
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gone-")), "gone.txt");
    fs.writeFileSync(file, ["a", "b", "c", "d"].join("\n"));
    await VSBrowser.instance.openResources(file);
    await driver.sleep(8000);
    say(
      "screen",
      await driver.executeScript(`
        return {
          numbers: [...document.querySelectorAll(".monaco-editor .view-lines span")]
            .map((span) => getComputedStyle(span, "::before").content)
            .filter((content) => /^"\\d+"$/.test(content)),
          rows: document.querySelectorAll(".monaco-editor .view-lines .view-line").length,
          tabs: [...document.querySelectorAll(".tabs-container .tab")].map((each) => each.innerText),
          activity: [...document.querySelectorAll(".activitybar .action-item a")].map((each) => each.getAttribute("aria-label")),
        };
      `)
    );
    say("settings after", fs.readFileSync(userSettingsPath(), "utf8").split("\n").filter((line) => /LineNumberDeco/.test(line)));
  });
});
