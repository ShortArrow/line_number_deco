import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { nameOfExtension } from '../config';
import { notAColorMessage } from '../cssColor';
import { PromptIo, promptForColor } from '../ui';

// What a color command writes and says for each kind of answer: a color, text
// that is no color, and nothing at all.

function userValueOf(setting: string): unknown {
  return vscode.workspace.getConfiguration(nameOfExtension).inspect(setting)?.globalValue;
}

describe('Test what a color prompt writes and says for each answer', () => {
  afterEach(async () => {
    for (const setting of ['errorForeground', 'centerColorOfRainbow']) {
      await vscode.workspace
        .getConfiguration(nameOfExtension)
        .update(setting, undefined, vscode.ConfigurationTarget.Global);
    }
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

  for (const answer of ['banana', '#12']) {
    it(`Given the box is open, When ${JSON.stringify(answer)} is entered, Then nothing is saved and the user is told it is not a color`, async () => {
      const told: string[] = [];
      const io: PromptIo = { ask: async () => answer, tell: (message) => told.push(message) };
      await promptForColor('errorForeground', 'error lines', 'user', io);
      assert.strictEqual(userValueOf('errorForeground'), undefined);
      assert.deepStrictEqual(told, [notAColorMessage(answer, false)]);
    });
  }

  it('Given the box is open, When a color is entered with spaces around it, Then the color is saved and announced without the spaces', async () => {
    const told: string[] = [];
    const io: PromptIo = { ask: async () => ' #00bb00 ', tell: (message) => told.push(message) };
    await promptForColor('errorForeground', 'error lines', 'user', io);
    assert.strictEqual(userValueOf('errorForeground'), '#00bb00');
    assert.deepStrictEqual(told, ['Color is updated by, #00bb00!']);
  });

  it('Given the box is open, When a css color name is entered, Then it is saved and announced', async () => {
    const told: string[] = [];
    const io: PromptIo = { ask: async () => 'red', tell: (message) => told.push(message) };
    await promptForColor('errorForeground', 'error lines', 'user', io);
    assert.strictEqual(userValueOf('errorForeground'), 'red');
    assert.deepStrictEqual(told, ['Color is updated by, red!']);
  });

  it('Given the box of the rainbow center is open, When a css color name is entered, Then nothing is saved and the user is told what the center takes', async () => {
    const told: string[] = [];
    const io: PromptIo = { ask: async () => 'red', tell: (message) => told.push(message) };
    await promptForColor('centerColorOfRainbow', 'the rainbow center', 'user', io);
    assert.strictEqual(userValueOf('centerColorOfRainbow'), undefined);
    assert.deepStrictEqual(told, [notAColorMessage('red', true)]);
  });

  it('Given the box is open, When text is typed into it, Then the box itself refuses text that is no color and lets a color or an empty box through', async () => {
    const asked: vscode.InputBoxOptions[] = [];
    const io: PromptIo = {
      ask: async (options) => {
        asked.push(options);
        return undefined;
      },
      tell: () => undefined,
    };
    await promptForColor('errorForeground', 'error lines', 'user', io);
    const validate = asked[0].validateInput;
    assert.ok(validate, 'the box checks nothing while it is typed in');
    assert.strictEqual(await validate('banana'), notAColorMessage('banana', false));
    assert.strictEqual(await validate('red'), undefined);
    assert.strictEqual(await validate(''), undefined);
  });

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
