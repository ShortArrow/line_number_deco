import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { nameOfExtension } from '../config';

const rainbow = 'enableRainbow';

function userValueOf(setting: string): unknown {
  return vscode.workspace.getConfiguration(nameOfExtension).inspect(setting)?.globalValue;
}

/** Makes the user settings hold a value for a setting, or nothing when the value is undefined. */
async function holdForUser(setting: string, value: boolean | undefined): Promise<void> {
  await vscode.workspace.getConfiguration(nameOfExtension).update(setting, value, vscode.ConfigurationTarget.Global);
}

/** Runs a command as the command palette does, and gives the words of its refusal, or null when it finished. */
function refusalOf(command: string): Promise<string | null> {
  return Promise.resolve(vscode.commands.executeCommand(`line-number-deco.${command}`)).then(
    () => null,
    (error: unknown) => (error instanceof Error ? error.message : String(error))
  );
}

function noFolderIsOpen(): void {
  assert.strictEqual(vscode.workspace.workspaceFolders, undefined, 'this window has a folder open');
}

// The titles are rows SW2, SW3 and SW4 of docs/user-actions.md worded as
// scenarios; each test does what its title says, step by step.
describe('Test the switch commands for the user as scenarios', () => {
  afterEach(() => holdForUser(rainbow, undefined));

  it('SW2 Enable rainbow for the user: Given no folder is open, And the user settings hold false for "LineNumberDeco.enableRainbow", When I run "LineNumberDeco: Enable rainbow for user", Then the user settings hold true for "LineNumberDeco.enableRainbow"', async () => {
    noFolderIsOpen();
    await holdForUser(rainbow, false);
    const refusal = await refusalOf('enableRainbowForUser');
    assert.strictEqual(refusal, null, 'the command was refused');
    assert.strictEqual(userValueOf(rainbow), true, 'the user settings do not hold true');
  });

  it('SW2 Disable rainbow for the user: Given no folder is open, And the user settings hold true for "LineNumberDeco.enableRainbow", When I run "LineNumberDeco: Disable rainbow for user", Then the user settings hold false for "LineNumberDeco.enableRainbow"', async () => {
    noFolderIsOpen();
    await holdForUser(rainbow, true);
    const refusal = await refusalOf('disableRainbowForUser');
    assert.strictEqual(refusal, null, 'the command was refused');
    assert.strictEqual(userValueOf(rainbow), false, 'the user settings do not hold false');
  });

  it('SW4 Enable rainbow again when it is already on: Given no folder is open, And the user settings hold true for "LineNumberDeco.enableRainbow", When I run "LineNumberDeco: Enable rainbow for user", Then the command finishes without error, And the user settings hold true for "LineNumberDeco.enableRainbow"', async () => {
    noFolderIsOpen();
    await holdForUser(rainbow, true);
    const refusal = await refusalOf('enableRainbowForUser');
    assert.strictEqual(refusal, null, 'the command was refused');
    assert.strictEqual(userValueOf(rainbow), true, 'the user settings no longer hold true');
  });

  it('SW3 Refuse to enable rainbow for the workspace when no folder is open: Given no folder is open, And the user settings hold nothing for "LineNumberDeco.enableRainbow", When I run "LineNumberDeco: Enable rainbow for workspace", Then the command is refused, And the refusal says the workspace settings cannot be written because no folder is open, And the user settings hold nothing for "LineNumberDeco.enableRainbow"', async () => {
    noFolderIsOpen();
    await holdForUser(rainbow, undefined);
    const refusal = await refusalOf('enableRainbow');
    assert.notStrictEqual(refusal, null, 'the command finished without being refused');
    assert.match(refusal ?? '', /^Unable to write to Workspace Settings because no workspace is opened\b/, 'the refusal does not say the workspace cannot be written');
    assert.strictEqual(userValueOf(rainbow), undefined, 'the switch was written to the user settings instead');
  });
});
