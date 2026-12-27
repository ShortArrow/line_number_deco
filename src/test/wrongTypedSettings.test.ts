import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { nameOfExtension } from '../config';
import { onDidPaint, Paint } from '../extension';
import { buildPanelStateForTest } from '../panel';
import { renderPanelHtml } from '../panelHtml';

// settings.json is a text file, so a user can write a value of another type
// than the manifest declares: a number where a color is expected, text where
// a switch is expected. The first three tests record what VS Code then hands
// the extension, which decides whether the cases after them can happen at all.

const WAIT_MS = 5000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const written: string[] = [];

/** Write a value of any type into the user settings, to be removed after the test. */
async function writeAsUser(setting: string, value: unknown): Promise<void> {
  written.push(setting);
  await vscode.workspace
    .getConfiguration(nameOfExtension)
    .update(setting, value, vscode.ConfigurationTarget.Global);
}

/** What VS Code hands back for a setting, by each way the extension reads it. */
function handedBack(setting: string): { inspected: unknown; got: unknown } {
  const config = vscode.workspace.getConfiguration(nameOfExtension);
  return { inspected: config.inspect(setting)?.globalValue, got: config.get(setting) };
}

describe('Test settings written with a value of the wrong type', () => {
  afterEach(async () => {
    for (const setting of written.splice(0)) {
      await vscode.workspace
        .getConfiguration(nameOfExtension)
        .update(setting, undefined, vscode.ConfigurationTarget.Global);
    }
  });

  it('Given a color written as the number 0, When the extension reads it, Then VS Code hands the number through', async () => {
    await writeAsUser('foreground', 0);
    assert.deepStrictEqual(handedBack('foreground'), { inspected: 0, got: 0 }, `VS Code ${vscode.version}`);
  });

  it('Given a switch written as the text "false", When the extension reads it, Then VS Code hands the text through', async () => {
    await writeAsUser('enableRainbow', 'false');
    assert.deepStrictEqual(handedBack('enableRainbow'), { inspected: 'false', got: 'false' }, `VS Code ${vscode.version}`);
  });

  it('Given the minimum contrast written as the number 3, When the extension reads it, Then VS Code hands the number through', async () => {
    await writeAsUser('rainbowMinimumContrast', 3);
    assert.deepStrictEqual(handedBack('rainbowMinimumContrast'), { inspected: 3, got: 3 }, `VS Code ${vscode.version}`);
  });

  it('Given a color written as the number 0, When the settings panel is built, Then it is built and the row shows no saved color', async () => {
    await writeAsUser('foreground', 0);
    const { toggles, selects, rows } = buildPanelStateForTest();
    const html = renderPanelHtml(toggles, selects, rows, 'nonce', 'source', false);
    assert.ok(html.includes('data-key="foreground"'), 'the panel has no row for the color');
    assert.strictEqual(
      rows.find((row) => row.key === 'foreground')?.values.userValue,
      undefined,
      'the row shows a saved color where the user settings hold none it can show'
    );
  });

  it('Given a color written as the number 0, When an editor is shown, Then its line numbers are still drawn', async () => {
    const paints: Paint[] = [];
    const subscription = onDidPaint((paint) => paints.push(paint));
    try {
      await writeAsUser('foreground', 0);
      const document = await vscode.workspace.openTextDocument({ content: 'a\nb\nc' });
      await vscode.window.showTextDocument(document);
      const deadline = Date.now() + WAIT_MS;
      const own = () => paints.filter((paint) => paint.editor.document === document);
      while (Date.now() < deadline && own().length === 0) {
        await sleep(50);
      }
      assert.ok(own().length > 0, 'the editor was not drawn');
      assert.strictEqual(own()[own().length - 1].decorations.length, 3, 'not every line got its number');
    } finally {
      subscription.dispose();
    }
  });
});
