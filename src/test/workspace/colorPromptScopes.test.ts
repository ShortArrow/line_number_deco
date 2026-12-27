import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { nameOfExtension } from '../../config';
import { PromptIo, promptForColor } from '../../ui';

// What a "for user" color command does today while the workspace holds a
// color of its own, which docs/user-actions.md marks as differing from what a
// user expects. These run in the window opened on a folder, the only one with
// workspace settings. When one of these behaviours is changed on purpose, its
// test and its row change with it.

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

  it('Today the color the workspace holds, typed for the user, is neither written to the user settings nor announced', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    const box = answering('#aa0000');
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(userValue(), undefined);
    assert.deepStrictEqual(box.told, []);
  });

  it('Today the box of a user color prompt shows the color of the workspace, not the one saved for the user', async () => {
    await save('#aa0000', vscode.ConfigurationTarget.Workspace);
    await save('#00bb00', vscode.ConfigurationTarget.Global);
    const box = answering(undefined);
    await promptForColor(setting, 'error lines', 'user', box.io);
    assert.strictEqual(box.asked[0].placeHolder, '#aa0000');
  });
});
