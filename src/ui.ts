import * as vscode from "vscode";
import { getConfig, nameOfExtension, Setting, settingDefaults } from "./config";

/** Where a command writes: the user's settings or the open workspace's. */
export type Scope = "user" | "workspace";

/** The settings a command asks a color code for. */
export type ColorSetting =
  | "centerColorOfRainbow"
  | "activeForeground"
  | "foreground"
  | "foregroundColorOfRepeatingDigits"
  | "foregroundColorOfSequentialDigits"
  | "foregroundColorOfMultiplesOfFive"
  | "errorForeground"
  | "warningForeground";

/**
 * Write a key of this extension's section to a scope.
 *
 * The workspace is written with no target named, which VS Code resolves to the
 * Workspace settings for a setting that is not resource specific, as none of
 * this extension's is.
 *
 * @param key the setting's name within the extension's section
 * @param value the value to write, or undefined to remove the setting from the scope
 * @param scope where to write it
 */
export async function writeSetting(key: string, value: unknown, scope: Scope) {
  await vscode.workspace
    .getConfiguration(nameOfExtension)
    .update(key, value, scope === "user" ? vscode.ConfigurationTarget.Global : undefined);
}

/**
 * Write one of this extension's settings to a scope, resolving once the write
 * has landed, so a failed write is the caller's error.
 */
export async function updateSetting<K extends Setting>(
  key: K,
  value: (typeof settingDefaults)[K],
  scope: Scope
) {
  await writeSetting(key, value, scope);
}

/** How a color prompt talks to the reader: VS Code's input box and notifications, or a test's stand-ins. */
export interface PromptIo {
  ask(options: vscode.InputBoxOptions): Thenable<string | undefined>;
  tell(message: string): void;
}

const vsCodeIo: PromptIo = {
  ask: (options) => vscode.window.showInputBox(options),
  tell: (message) => {
    void vscode.window.showInformationMessage(message);
  },
};

/**
 * The color a scope gives before anything is typed: for the workspace the
 * value in force there, for the user what the user settings hold, since a
 * color of the workspace says nothing about them. An empty or missing value
 * is the default.
 */
function colorGivenBy(key: ColorSetting, scope: Scope): string {
  if (scope === "workspace") {
    return getConfig(key) || settingDefaults[key];
  }
  const saved = vscode.workspace.getConfiguration(nameOfExtension).inspect<string>(key)?.globalValue;
  return saved || settingDefaults[key];
}

/**
 * Ask for a color code and write it to a scope.
 *
 * The box shows the value in force, or the default when nothing or an empty
 * value is saved.
 * Dismissing it, entering nothing, or entering the color the scope already
 * gives neither writes nor announces anything; a written color is announced
 * once it has landed.
 *
 * @param key the color setting to write
 * @param subject what the color paints, as the prompt names it
 * @param scope where the color is written
 * @param io how the prompt asks and tells, which a test answers in place of a reader
 */
export async function promptForColor(
  key: ColorSetting,
  subject: string,
  scope: Scope,
  io: PromptIo = vsCodeIo
) {
  const preValue = getConfig(key) || settingDefaults[key];
  const options: vscode.InputBoxOptions = {
    prompt: `Please input color code at ${subject}`,
    placeHolder: preValue,
  };
  const result = await io.ask(options);
  if (result === undefined || result === colorGivenBy(key, scope)) {
    return;
  }
  await updateSetting(key, result, scope);
  io.tell(`Color is updated by, ${result}!`);
}
