import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { getRainbowMinimumContrast, nameOfExtension } from '../config';
import { minimumContrastOf } from '../decorations';
import { onDidPaint, Paint } from '../extension';
import { buildPanelStateForTest } from '../panel';
import { renderPanelHtml } from '../panelHtml';

// settings.json is a text file, so a user can write a value of another type
// than the manifest declares: a number where a color is expected, text where
// a switch is expected. The first three tests record what VS Code then hands
// the extension; the ones after them show what the extension does with it
// today, which docs/user-actions.md marks as differing from what a user
// expects. When one of these behaviours is changed on purpose, its test and
// its row change with it.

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

/** The last drawing of a new three-line document, shown after the given setup has run. */
async function drawnAfter(setup: () => Promise<void>): Promise<Paint> {
  const paints: Paint[] = [];
  const subscription = onDidPaint((paint) => paints.push(paint));
  try {
    await setup();
    const document = await vscode.workspace.openTextDocument({ content: 'a\nb\nc' });
    await vscode.window.showTextDocument(document);
    const own = () => paints.filter((paint) => paint.editor.document === document);
    const deadline = Date.now() + WAIT_MS;
    while (Date.now() < deadline && own().length === 0) {
      await sleep(50);
    }
    assert.ok(own().length > 0, 'the editor was not drawn');
    return own()[own().length - 1];
  } finally {
    subscription.dispose();
  }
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

  it('Today the minimum contrast written as the number 3 holds the rainbow to 4.5', async () => {
    await writeAsUser('rainbowMinimumContrast', 3);
    assert.strictEqual(minimumContrastOf(getRainbowMinimumContrast()), 4.5);
  });

  it('Today relative numbers switched off with the text "false" are still drawn', async () => {
    const paint = await drawnAfter(() => writeAsUser('enableRelativeLine', 'false'));
    assert.strictEqual(paint.decorations.length, 3, 'the text "false" turned the numbers off');
  });

  it('Today the settings panel cannot be built while a color is written as the number 0', async () => {
    await writeAsUser('foreground', 0);
    const { toggles, selects, rows } = buildPanelStateForTest();
    assert.throws(() => renderPanelHtml(toggles, selects, rows, 'nonce', 'source', false), TypeError);
  });

  it('Given a color written as the number 0, When an editor is shown, Then its line numbers are still drawn', async () => {
    const paint = await drawnAfter(() => writeAsUser('foreground', 0));
    assert.strictEqual(paint.decorations.length, 3, 'not every line got its number');
  });
});
