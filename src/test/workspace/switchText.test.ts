import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { getEnableRainbow, nameOfExtension } from '../../config';
import { buildPanelStateForTest } from '../../panel';

// A switch whose workspace setting holds text. These run in the window opened
// on a folder, the only one with workspace settings.

const setting = 'enableRainbow';

async function save(value: unknown, target: vscode.ConfigurationTarget) {
  await vscode.workspace.getConfiguration(nameOfExtension).update(setting, value, target);
}

/** What the panel's state carries for the switch in each place. */
function inPanel(): { userValue?: unknown; workspaceValue?: unknown } {
  const entries: { key: string; values: { userValue?: unknown; workspaceValue?: unknown } }[] = buildPanelStateForTest().toggles;
  const values = entries.find((entry) => entry.key === setting)?.values ?? {};
  return { userValue: values.userValue, workspaceValue: values.workspaceValue };
}

describe('Test a switch whose workspace setting holds text', () => {
  afterEach(async () => {
    await save(undefined, vscode.ConfigurationTarget.Workspace);
    await save(undefined, vscode.ConfigurationTarget.Global);
  });

  it('J5-W4 with the text "false" in the workspace settings and on in the user settings, the rainbow is on, as the user settings say', async () => {
    await save(true, vscode.ConfigurationTarget.Global);
    await save('false', vscode.ConfigurationTarget.Workspace);
    assert.strictEqual(getEnableRainbow(), true, 'the drawing did not read the rainbow from the user settings');
    assert.deepStrictEqual(inPanel(), { userValue: true, workspaceValue: undefined }, 'the panel did not leave the text of the workspace out');
  });

  it('J5-W5 with the text "true" in the workspace settings and nothing in the user settings, the rainbow keeps its default, off', async () => {
    await save('true', vscode.ConfigurationTarget.Workspace);
    assert.strictEqual(getEnableRainbow(), false, 'the text "true" of the workspace turned the rainbow on');
    assert.deepStrictEqual(inPanel(), { userValue: undefined, workspaceValue: undefined }, 'the panel took the text of the workspace for a saved state');
  });
});
