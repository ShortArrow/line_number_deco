import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { nameOfExtension } from '../config';
import { PromptIo, promptForColor } from '../ui';

// What a color command does today with an answer that is not a color, which
// docs/user-actions.md marks as differing from what a user expects. When this
// behaviour is changed on purpose, the test and its row change with it.

function userValueOf(setting: string): unknown {
  return vscode.workspace.getConfiguration(nameOfExtension).inspect(setting)?.globalValue;
}

describe('Test what a color prompt writes and says for each answer', () => {
  afterEach(async () => {
    await vscode.workspace
      .getConfiguration(nameOfExtension)
      .update('errorForeground', undefined, vscode.ConfigurationTarget.Global);
  });

  it('Must say nothing when the box is dismissed', async () => {
    const told: string[] = [];
    await promptForColor('errorForeground', 'error lines', 'user', { ask: async () => undefined, tell: (message) => told.push(message) });
    assert.deepStrictEqual(told, []);
  });

  it('Must keep a saved color when nothing is entered', async () => {
    await vscode.workspace
      .getConfiguration(nameOfExtension)
      .update('errorForeground', '#aa0000', vscode.ConfigurationTarget.Global);
    await promptForColor('errorForeground', 'error lines', 'user', { ask: async () => '', tell: () => undefined });
    assert.strictEqual(userValueOf('errorForeground'), '#aa0000');
  });

  for (const answer of ['banana', '#12', ' #00bb00 ']) {
    it(`Today ${JSON.stringify(answer)} is saved as typed and announced as an updated color`, async () => {
      const told: string[] = [];
      const io: PromptIo = { ask: async () => answer, tell: (message) => told.push(message) };
      await promptForColor('errorForeground', 'error lines', 'user', io);
      assert.strictEqual(userValueOf('errorForeground'), answer);
      assert.deepStrictEqual(told, [`Color is updated by, ${answer}!`]);
    });
  }

  // The first test window opens no folder, so the write to the workspace is
  // one that fails. The message must not have been sent by then.
  it('Given the write of a typed color fails, When the prompt ends, Then it fails too and nothing says the color was updated', async () => {
    assert.strictEqual(vscode.workspace.workspaceFolders, undefined, 'this test needs a window with no folder open');
    const told: string[] = [];
    const io: PromptIo = { ask: async () => '#123456', tell: (message) => told.push(message) };
    await assert.rejects(
      promptForColor('errorForeground', 'error lines', 'workspace', io),
      /Unable to write to Workspace Settings/,
      'the prompt did not hand the refused write to its caller'
    );
    assert.deepStrictEqual(told, [], 'a color that was not saved was announced as updated');
    assert.strictEqual(userValueOf('errorForeground'), undefined, 'the color was written to the user settings instead');
  });
});
