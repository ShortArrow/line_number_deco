import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { getEnableRainbow, nameOfExtension } from '../config';
import { clearAllPreviews, setPreviewToggle } from '../preview';

/** The user-scope switch commands, each named by the setting it writes. */
const userSwitches: { setting: string; enable: string; disable: string }[] = [
  { setting: 'enableRelativeLine', enable: 'enableRelativeLineNumbersForUser', disable: 'disableRelativeLineNumbersForUser' },
  { setting: 'enableRainbow', enable: 'enableRainbowForUser', disable: 'disableRainbowForUser' },
  { setting: 'enableRepeatingDigits', enable: 'enableRepeatingDigitsForUser', disable: 'disableRepeatingDigitsForUser' },
  { setting: 'enableSequentialDigits', enable: 'enableSequentialDigitsForUser', disable: 'disableSequentialDigitsForUser' },
  { setting: 'enableMultiplesOfFive', enable: 'enableMultiplesOfFiveForUser', disable: 'disableMultiplesOfFiveForUser' },
  { setting: 'enableDiagnostics', enable: 'enableDiagnosticsForUser', disable: 'disableDiagnosticsForUser' },
];

function userValueOf(setting: string): unknown {
  return vscode.workspace.getConfiguration(nameOfExtension).inspect(setting)?.globalValue;
}

describe('Test setting commands', () => {
  afterEach(async () => {
    clearAllPreviews();
    for (const { setting } of userSwitches) {
      await vscode.workspace
        .getConfiguration(nameOfExtension)
        .update(setting, undefined, vscode.ConfigurationTarget.Global);
    }
  });

  for (const { setting, enable, disable } of userSwitches) {
    it(`Must have written ${setting} to user settings by the time ${enable} and ${disable} finish`, async () => {
      await vscode.commands.executeCommand(`line-number-deco.${enable}`);
      assert.strictEqual(userValueOf(setting), true, `${enable} finished before ${setting} was true`);
      await vscode.commands.executeCommand(`line-number-deco.${disable}`);
      assert.strictEqual(userValueOf(setting), false, `${disable} finished before ${setting} was false`);
    });
  }

  it('SW4 Enable rainbow again when it is already on: Given no folder is open, And the user settings hold true for "LineNumberDeco.enableRainbow", When I run "LineNumberDeco: Enable rainbow for user", Then the command finishes without error, And the user settings hold true for "LineNumberDeco.enableRainbow"', async () => {
    assert.strictEqual(vscode.workspace.workspaceFolders, undefined, 'this test needs a window with no folder open');
    await vscode.workspace.getConfiguration(nameOfExtension).update('enableRainbow', true, vscode.ConfigurationTarget.Global);
    await assert.doesNotReject(
      Promise.resolve(vscode.commands.executeCommand('line-number-deco.enableRainbowForUser')),
      'the command was refused'
    );
    assert.strictEqual(userValueOf('enableRainbow'), true, 'the user settings no longer hold true');
  });

  it('SW7 Disable rainbow while the settings panel stages it on: Given the panel stages on for the rainbow, When I run "LineNumberDeco: Disable rainbow for user", Then the user settings hold false for "LineNumberDeco.enableRainbow", And the editors keep the staged rainbow until it is reset', async () => {
    setPreviewToggle('enableRainbow', true);
    await vscode.commands.executeCommand('line-number-deco.disableRainbowForUser');
    assert.strictEqual(userValueOf('enableRainbow'), false, 'the command did not save the switch');
    assert.strictEqual(getEnableRainbow(), true, 'the command took the staged rainbow away from the editors');
    clearAllPreviews();
    assert.strictEqual(getEnableRainbow(), false, 'the saved switch did not take over after the reset');
  });

  // The first test window opens no folder, so the workspace cannot be written.
  // A command that swallowed the failure would leave the user believing the
  // switch was saved, and one that fell back to the user settings would change
  // every other workspace.
  it('Given no folder is open, When a switch command for the workspace runs, Then it fails and the user settings are untouched', async () => {
    assert.strictEqual(vscode.workspace.workspaceFolders, undefined, 'this test needs a window with no folder open');
    await assert.rejects(
      Promise.resolve(vscode.commands.executeCommand('line-number-deco.enableRainbow')),
      /Unable to write to Workspace Settings because no workspace is opened/,
      'the command did not hand the refused write to VS Code'
    );
    assert.strictEqual(userValueOf('enableRainbow'), undefined, 'the switch was written to the user settings instead');
  });
});
