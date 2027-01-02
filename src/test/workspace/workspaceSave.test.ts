import * as assert from 'assert';
import { afterEach, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { getEnableRainbow, getInactiveLineNumberColor, nameOfExtension } from '../../config';
import { handlePanelMessage, PanelMessageDeps, savePanelSetting } from '../../panel';
import { clearAllPreviews } from '../../preview';

// These tests run in a window of their own, opened on an empty folder: only
// there does VS Code accept a write to Workspace settings. Each one checks
// both scopes, so a write that landed in the user's settings instead fails it.

/** The workspace switch commands, each named by the setting it writes. */
const switches: { setting: string; enable: string; disable: string }[] = [
  { setting: 'enableRelativeLine', enable: 'enableRelativeLineNumbers', disable: 'disableRelativeLineNumbers' },
  { setting: 'enableRainbow', enable: 'enableRainbow', disable: 'disableRainbow' },
  { setting: 'enableRepeatingDigits', enable: 'enableRepeatingDigits', disable: 'disableRepeatingDigits' },
  { setting: 'enableSequentialDigits', enable: 'enableSequentialDigits', disable: 'disableSequentialDigits' },
  { setting: 'enableMultiplesOfFive', enable: 'enableMultiplesOfFive', disable: 'disableMultiplesOfFive' },
  { setting: 'enableDiagnostics', enable: 'enableDiagnostics', disable: 'disableDiagnostics' },
];

/** The workspace color commands, each named by the setting it writes. */
const colors: { setting: string; command: string }[] = [
  { setting: 'centerColorOfRainbow', command: 'updateColorAtCenterOfRainbow' },
  { setting: 'activeForeground', command: 'updateColorAtActiveRowNumber' },
  { setting: 'foreground', command: 'updateColorAtInactiveRowNumber' },
  { setting: 'foregroundColorOfRepeatingDigits', command: 'updateColorAtRepeatingDigits' },
  { setting: 'foregroundColorOfSequentialDigits', command: 'updateColorAtSequentialDigits' },
  { setting: 'foregroundColorOfMultiplesOfFive', command: 'updateColorAtMultiplesOfFive' },
  { setting: 'errorForeground', command: 'updateColorAtErrorLines' },
  { setting: 'warningForeground', command: 'updateColorAtWarningLines' },
];

/** What the panel's rows save: the key a row carries, the setting behind it, and a value to write. */
const panelRows: { key: string; section: string; name: string; value: string | boolean }[] = [
  { key: 'foreground', section: nameOfExtension, name: 'foreground', value: '#123456' },
  { key: 'enableRainbow', section: nameOfExtension, name: 'enableRainbow', value: true },
  { key: 'pulseDiagnostics', section: nameOfExtension, name: 'pulseDiagnostics', value: true },
  { key: `${nameOfExtension}.rainbowMinimumContrast`, section: nameOfExtension, name: 'rainbowMinimumContrast', value: '7' },
  { key: 'editor.lineNumbers', section: 'editor', name: 'lineNumbers', value: 'relative' },
];

/** What one setting holds in the workspace's settings and in the user's. */
function savedIn(section: string, name: string): { workspace: unknown; user: unknown } {
  const inspected = vscode.workspace.getConfiguration(section).inspect(name);
  return { workspace: inspected?.workspaceValue, user: inspected?.globalValue };
}

async function clear(section: string, name: string) {
  const configuration = vscode.workspace.getConfiguration(section);
  await configuration.update(name, undefined, vscode.ConfigurationTarget.Workspace);
  await configuration.update(name, undefined, vscode.ConfigurationTarget.Global);
}

const showInputBox = vscode.window.showInputBox;

/** Make the input box answer with a fixed reply, as the color command tests do. */
function answerInputBox(reply: string) {
  (vscode.window as { showInputBox: unknown }).showInputBox = async () => reply;
}

describe('Test saving to workspace settings', () => {
  afterEach(async () => {
    (vscode.window as { showInputBox: unknown }).showInputBox = showInputBox;
    for (const { setting } of [...switches, ...colors]) {
      await clear(nameOfExtension, setting);
    }
    for (const { section, name } of panelRows) {
      await clear(section, name);
    }
  });

  it('Must run in a window with a folder open, or nothing below can write to the workspace', () => {
    assert.strictEqual((vscode.workspace.workspaceFolders ?? []).length, 1);
  });

  for (const { setting, enable, disable } of switches) {
    it(`${enable} and ${disable} must write ${setting} to the workspace, not to user settings`, async () => {
      await vscode.commands.executeCommand(`line-number-deco.${enable}`);
      assert.deepStrictEqual(savedIn(nameOfExtension, setting), { workspace: true, user: undefined });
      await vscode.commands.executeCommand(`line-number-deco.${disable}`);
      assert.deepStrictEqual(savedIn(nameOfExtension, setting), { workspace: false, user: undefined });
    });
  }

  it('SW5 Enable rainbow for user while the workspace turns it off: Given the workspace settings hold false for "LineNumberDeco.enableRainbow", When I run "LineNumberDeco: Enable rainbow for user", Then the user settings hold true, And the workspace settings still hold false, And the editors stay without the rainbow', async () => {
    await vscode.commands.executeCommand('line-number-deco.disableRainbow');
    await vscode.commands.executeCommand('line-number-deco.enableRainbowForUser');
    assert.deepStrictEqual(savedIn(nameOfExtension, 'enableRainbow'), { workspace: false, user: true });
    assert.strictEqual(getEnableRainbow(), false, 'the user settings won over the workspace');
  });

  for (const { setting, command } of colors) {
    it(`${command} must write ${setting} to the workspace, not to user settings`, async () => {
      answerInputBox('#00bb00');
      await vscode.commands.executeCommand(`line-number-deco.${command}`);
      assert.deepStrictEqual(savedIn(nameOfExtension, setting), { workspace: '#00bb00', user: undefined });
    });
  }

  for (const { key, section, name, value } of panelRows) {
    it(`The panel must save ${key} to the workspace when the scope is workspace`, async () => {
      await savePanelSetting(key, value, 'workspace');
      assert.deepStrictEqual(savedIn(section, name), { workspace: value, user: undefined });
    });

    it(`The panel must save ${key} to user settings when the scope is user, with a folder open`, async () => {
      await savePanelSetting(key, value, 'user');
      assert.deepStrictEqual(savedIn(section, name), { workspace: undefined, user: value });
    });
  }

  it('Given the user and the workspace each hold a color for a row, When the row is saved empty for the workspace, Then the workspace holds nothing for it and the editors get the color of the user', async () => {
    await savePanelSetting('foreground', '#00bb00', 'user');
    await savePanelSetting('foreground', '#123456', 'workspace');
    await savePanelSetting('foreground', '', 'workspace');
    assert.deepStrictEqual(savedIn(nameOfExtension, 'foreground'), { workspace: undefined, user: '#00bb00' });
    assert.strictEqual(getInactiveLineNumberColor(), '#00bb00');
  });

  it('Given only the user holds a color for a row, When the panel stages the empty color and applies it to the workspace, Then the workspace holds nothing for it and the editors get the color of the user', async () => {
    await savePanelSetting('foreground', '#00bb00', 'user');
    const errors: string[] = [];
    const deps: PanelMessageDeps = {
      isColorKey: (key) => key === 'foreground',
      isToggleKey: () => false,
      isSelectKey: () => false,
      isValidSelectValue: () => false,
      drawsItself: () => false,
      save: savePanelSetting,
      refresh: () => undefined,
      postState: () => undefined,
      showError: (message) => errors.push(message),
      saving: new Set<string>(),
    };
    clearAllPreviews();
    await handlePanelMessage({ type: 'preview', key: 'foreground', value: '' }, deps);
    await handlePanelMessage({ type: 'apply', key: 'foreground', scope: 'workspace' }, deps);
    clearAllPreviews();
    assert.deepStrictEqual(errors, []);
    assert.deepStrictEqual(savedIn(nameOfExtension, 'foreground'), { workspace: undefined, user: '#00bb00' });
    assert.strictEqual(getInactiveLineNumberColor(), '#00bb00');
  });

  it('Given the user holds a color for a row, When the row is saved empty for the user, Then the user settings hold the empty color and the editors get the theme color', async () => {
    await savePanelSetting('foreground', '#00bb00', 'user');
    await savePanelSetting('foreground', '', 'user');
    assert.deepStrictEqual(savedIn(nameOfExtension, 'foreground'), { workspace: undefined, user: '' });
    assert.deepStrictEqual(getInactiveLineNumberColor(), new vscode.ThemeColor('LineNumberDeco.foreground'));
  });
});
