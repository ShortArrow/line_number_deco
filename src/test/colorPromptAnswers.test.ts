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
});
