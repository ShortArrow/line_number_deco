import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { getConfig, getEnableRainbow, getEnableRelativeLine, getRainbowMinimumContrast, nameOfExtension, Setting } from '../config';
import { minimumContrastOf } from '../decorations';
import { onDidPaint, Paint } from '../extension';
import { buildPanelStateForTest } from '../panel';
import { renderPanelHtml } from '../panelHtml';

// settings.json is a text file, so a user can write a value of another type
// than the manifest declares: a number where a color is expected, text where
// a switch is expected. The first three tests record what then reaches the
// extension's two readers, the one the panel is built from and the one the
// drawing uses. The tests named Today show what the extension does with such
// a value today, which docs/user-actions.md marks as differing from what a
// user expects; when one of these behaviours is changed on purpose, its test
// and its row change with it.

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

/**
 * What reaches the extension for a user setting: the value the panel's state
 * carries for the user scope, and the value `getConfig` hands on.
 *
 * @param kind which list of the panel's state holds the setting
 * @param key the key its row carries in the panel
 * @param setting the setting as `getConfig` names it
 */
function received(kind: 'rows' | 'toggles' | 'selects', key: string, setting: Setting): { panel: unknown; drawing: unknown } {
  const entries: { key: string; values: { userValue?: unknown } }[] = buildPanelStateForTest()[kind];
  return { panel: entries.find((entry) => entry.key === key)?.values.userValue, drawing: getConfig(setting) };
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

  it('Given a color written as the number 0, When the extension reads it, Then the drawing gets the number and the panel gets no color', async () => {
    await writeAsUser('foreground', 0);
    assert.deepStrictEqual(received('rows', 'foreground', 'foreground'), { panel: undefined, drawing: 0 }, `VS Code ${vscode.version}`);
  });

  it('J5-W0 Given the rainbow is saved as the text false for User, When getConfig reads it, Then it receives the text false from VS Code and the panel state carries no user value for the switch', async () => {
    await writeAsUser('enableRainbow', 'false');
    assert.deepStrictEqual(received('toggles', 'enableRainbow', 'enableRainbow'), { panel: undefined, drawing: 'false' }, `VS Code ${vscode.version}`);
  });

  it('Given the minimum contrast written as the number 3, When the extension reads it, Then VS Code hands the number through', async () => {
    await writeAsUser('rainbowMinimumContrast', 3);
    assert.deepStrictEqual(received('selects', `${nameOfExtension}.rainbowMinimumContrast`, 'rainbowMinimumContrast'), { panel: 3, drawing: 3 }, `VS Code ${vscode.version}`);
  });

  it('Today the minimum contrast written as the number 3 holds the rainbow to 4.5', async () => {
    await writeAsUser('rainbowMinimumContrast', 3);
    assert.strictEqual(minimumContrastOf(getRainbowMinimumContrast()), 4.5);
  });

  it('J5-W1 Given relative numbers are saved as the text false for User, When the editor draws its lines, Then the drawing reads the default of on, the relative numbers are drawn, and the panel state carries no user value', async () => {
    const paint = await drawnAfter(() => writeAsUser('enableRelativeLine', 'false'));
    assert.strictEqual(paint.decorations.length, 3, 'the text "false" turned the numbers off');
    assert.strictEqual(getEnableRelativeLine(), true, 'the drawing did not read relative numbers as on, their default');
    assert.strictEqual(received('toggles', 'enableRelativeLine', 'enableRelativeLine').panel, undefined, 'the panel took the text "false" for a saved state of relative numbers');
  });

  it('J5-W2 Given the rainbow is saved as the text true for User, When the drawing reads the switch, Then it reads the default of off and the panel state carries no user value', async () => {
    await writeAsUser('enableRainbow', 'true');
    assert.strictEqual(getEnableRainbow(), false, 'the drawing did not read the rainbow as off, its default');
    assert.strictEqual(received('toggles', 'enableRainbow', 'enableRainbow').panel, undefined, 'the panel took the text "true" for a saved state of the rainbow');
  });

  it('J5-W3 Given the rainbow is saved as the text false for User, When the drawing reads the switch, Then it reads off', async () => {
    await writeAsUser('enableRainbow', 'false');
    assert.strictEqual(getEnableRainbow(), false, 'the text "false" turned the rainbow on');
  });

  it('J5-W6 Given relative numbers are saved as the number 0 for User, When the editor draws its lines, Then the drawing reads the default of on and the relative numbers are drawn', async () => {
    const paint = await drawnAfter(() => writeAsUser('enableRelativeLine', 0));
    assert.strictEqual(getEnableRelativeLine(), true, 'the number 0 turned relative numbers off');
    assert.strictEqual(paint.decorations.length, 3, 'the numbers were not drawn with the number 0 saved');
  });

  it('J5-W7 Given the rainbow is saved as an empty object for User, When getConfig and the drawing each read the switch, Then getConfig receives the empty object and the drawing reads the default of off', async () => {
    await writeAsUser('enableRainbow', {});
    assert.deepStrictEqual(getConfig('enableRainbow'), {}, `VS Code ${vscode.version} did not hand the object through`);
    assert.strictEqual(getEnableRainbow(), false, 'the object turned the rainbow on');
  });

  it('J5-W8 Given relative numbers are saved as null for User, When the editor draws its lines and getConfig reads the switch, Then getConfig receives null, the drawing reads the default of on and the relative numbers are drawn', async () => {
    const paint = await drawnAfter(() => writeAsUser('enableRelativeLine', null));
    assert.strictEqual(getConfig('enableRelativeLine'), null, `VS Code ${vscode.version} did not hand null through`);
    assert.strictEqual(getEnableRelativeLine(), true, 'null turned relative numbers off');
    assert.strictEqual(paint.decorations.length, 3, 'the numbers were not drawn with null saved');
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
    const paint = await drawnAfter(() => writeAsUser('foreground', 0));
    assert.strictEqual(paint.decorations.length, 3, 'not every line got its number');
  });
});
