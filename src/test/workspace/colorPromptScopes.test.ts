import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { nameOfExtension } from '../../config';
import { PromptIo, promptForColor } from '../../ui';

// What a "for user" color command does while the workspace holds a color of
// its own. These run in the window opened on a folder, the only one with
// workspace settings.

const setting = 'errorForeground';

/** A reader who answers the box with a fixed reply, remembering what was asked and told. */
function answering(reply: string | undefined) {
  const asked: vscode.InputBoxOptions[] = [];
  const told: string[] = [];
  const io: PromptIo = {
    ask: async (options) => {
      asked.push(options);
      return reply;
    },
    tell: (message) => {
      told.push(message);
    },
  };
  return { io, asked, told };
}

async function save(value: string | undefined, target: vscode.ConfigurationTarget) {
  await vscode.workspace.getConfiguration(nameOfExtension).update(setting, value, target);
}

function userValue(): unknown {
  return vscode.workspace.getConfiguration(nameOfExtension).inspect(setting)?.globalValue;
}

describe('Test a user color prompt while the workspace holds a color', () => {
  afterEach(async () => {
    await save(undefined, vscode.ConfigurationTarget.Workspace);
    await save(undefined, vscode.ConfigurationTarget.Global);
  });

  it('Given the workspace holds a color, When that color is typed for the user, Then the user settings hold it and it is announced', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    const box = answering('#aa0000');
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(userValue(), '#aa0000');
    assert.deepStrictEqual(box.told, ['Color is updated by, #aa0000!']);
  });

  it('Given the user settings hold a color the workspace overrides, When the color of the user settings is typed for the user, Then nothing is written or announced', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    await save('#00bb00', vscode.ConfigurationTarget.Global);
    const box = answering('#00bb00');
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(userValue(), '#00bb00');
    assert.deepStrictEqual(box.told, []);
  });

  it('Given the workspace holds a color, When the box of a user prompt is left empty, Then nothing is written or announced', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    const box = answering('');
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(userValue(), undefined);
    assert.deepStrictEqual(box.told, []);
  });

  it('Given the workspace and the user settings hold different colors, When the box of a user prompt opens, Then it shows the color saved for the user', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    await save('#00bb00', vscode.ConfigurationTarget.Global);
    const box = answering(undefined);
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(box.asked[0].placeHolder, '#00bb00');
  });

  it('Given only the workspace holds a color, When the box of a user prompt opens, Then it shows no color, as the user settings hold none', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    const box = answering(undefined);
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(box.asked[0].placeHolder, '');
  });

  it('Given the workspace and the user settings hold different colors, When the box of a workspace prompt opens, Then it shows the color of the workspace', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    await save('#00bb00', vscode.ConfigurationTarget.Global);
    const box = answering(undefined);
    await promptForColor(setting, 'error lines', 'workspace', box.io);
    assert.strictEqual(box.asked[0].placeHolder, '#aa0000');
  });

  it('Given only the user settings hold a color, When the box of a workspace prompt opens, Then it shows that color, which is the one in force in the workspace', async () => {
    await save('#00bb00', vscode.ConfigurationTarget.Global);
    const box = answering(undefined);
    await promptForColor(setting, 'error lines', 'workspace', box.io);
    assert.strictEqual(box.asked[0].placeHolder, '#00bb00');
  });

  it('Given the workspace holds an empty color and the user settings hold a color, When the box of a workspace prompt opens, Then it shows no color because the theme color is in force in the workspace', async () => {
    await save('', vscode.ConfigurationTarget.Workspace);
    await save('#00bb00', vscode.ConfigurationTarget.Global);
    const box = answering(undefined);
    await promptForColor(setting, 'error lines', 'workspace', box.io);
    assert.strictEqual(box.asked[0].placeHolder, '');
  });
});
