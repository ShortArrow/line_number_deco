import * as vscode from "vscode";
import { defaultCenterColorOfRainbow } from "./decorations";
import { getPreviewColor, getPreviewToggle } from "./preview";

export const nameOfExtension = "LineNumberDeco";

/**
 * What each setting falls back to when the manifest does not supply it. The
 * manifest test holds these to the defaults the manifest declares.
 */
export const settingDefaults = {
  enableRelativeLine: true,
  centerColorOfRainbow: defaultCenterColorOfRainbow,
  foregroundColorOfRepeatingDigits: "",
  foregroundColorOfSequentialDigits: "",
  foregroundColorOfMultiplesOfFive: "",
  enableRainbow: false,
  rainbowMinimumContrast: "4.5",
  enableRepeatingDigits: false,
  enableSequentialDigits: false,
  enableMultiplesOfFive: false,
  activeForeground: "",
  foreground: "",
  enableDiagnostics: false,
  errorForeground: "",
  warningForeground: "",
  pulseDiagnostics: false,
};

export type Setting = keyof typeof settingDefaults;

/** The settings whose value is of one type. */
type SettingOf<T> = {
  [K in Setting]: (typeof settingDefaults)[K] extends T ? K : never;
}[Setting];

export function getConfig<K extends Setting>(key: K) {
  const config = vscode.workspace.getConfiguration(nameOfExtension);
  return config.get(key, settingDefaults[key]);
}

/**
 * A color as the editors draw it: the one the panel is staging, else the saved
 * one, else the theme's.
 * @param key the color setting
 * @param themeColor the theme color an empty setting leaves in force
 */
function colorOrThemeColor(key: SettingOf<string>, themeColor: string) {
  const color = getPreviewColor(key) ?? getConfig(key);
  return color !== "" ? color : new vscode.ThemeColor(themeColor);
}

/**
 * A switch as the settings hold it.
 *
 * `settings.json` is a text file, so a place can hold something that is not a
 * boolean, such as the text `"false"`. Such a place counts as not holding the
 * switch, and the next place below it decides.
 */
export function savedSwitch(key: SettingOf<boolean>): boolean {
  const config = vscode.workspace.getConfiguration(nameOfExtension);
  const effective: unknown = config.inspect(key)?.globalValue ?? config.get(key);
  if (typeof effective === "boolean") {
    return effective;
  }
  const inspected = config.inspect<unknown>(key);
  const places = [
    inspected?.workspaceFolderValue,
    inspected?.workspaceValue,
    inspected?.globalValue,
    inspected?.defaultValue,
  ];
  const held = places.find((value) => typeof value === "boolean");
  return typeof held === "boolean" ? held : settingDefaults[key];
}

/** A switch as the editors draw it: the state the panel is staging, else the saved one. */
function stagedOrSaved(key: SettingOf<boolean>) {
  return getPreviewToggle(key) ?? savedSwitch(key);
}

export function getInactiveLineNumberColor() {
  return colorOrThemeColor("foreground", "LineNumberDeco.foreground");
}

export function getActiveLineNumberColor() {
  return colorOrThemeColor("activeForeground", "LineNumberDeco.activeForeground");
}

export function getColorAtCenterOfRainbow() {
  return (
    getPreviewColor("centerColorOfRainbow") ??
    getConfig("centerColorOfRainbow")
  );
}

export function getEnableRainbow() {
  return stagedOrSaved("enableRainbow");
}

/**
 * The rainbow's minimum contrast option. The panel stages it as a select, under
 * the full key its row carries.
 */
export function getRainbowMinimumContrast() {
  return (
    getPreviewColor(`${nameOfExtension}.rainbowMinimumContrast`) ??
    getConfig("rainbowMinimumContrast")
  );
}

export function getEnableRepeatingDigits() {
  return stagedOrSaved("enableRepeatingDigits");
}

export function getRepeatingDigitsLineNumberColor() {
  return colorOrThemeColor("foregroundColorOfRepeatingDigits", "LineNumberDeco.repeatingDigitsForeground");
}

export function getEnableSequentialDigits() {
  return stagedOrSaved("enableSequentialDigits");
}

export function getSequentialDigitsLineNumberColor() {
  return colorOrThemeColor("foregroundColorOfSequentialDigits", "LineNumberDeco.sequentialDigitsForeground");
}

export function getEnableMultiplesOfFive() {
  return stagedOrSaved("enableMultiplesOfFive");
}

export function getMultiplesOfFiveLineNumberColor() {
  return colorOrThemeColor("foregroundColorOfMultiplesOfFive", "LineNumberDeco.multiplesOfFiveForeground");
}

export function getEnableDiagnostics() {
  return stagedOrSaved("enableDiagnostics");
}

export function getPulseDiagnostics() {
  return stagedOrSaved("pulseDiagnostics");
}

/** VS Code's own `workbench.reduceMotion`: "on", "off" or "auto". */
export function getReduceMotion(): string {
  return vscode.workspace.getConfiguration("workbench").get("reduceMotion", "auto");
}

export function getErrorLineNumberColor() {
  return colorOrThemeColor("errorForeground", "editorError.foreground");
}

export function getWarningLineNumberColor() {
  return colorOrThemeColor("warningForeground", "editorWarning.foreground");
}

export function getEnableRelativeLine() {
  return stagedOrSaved("enableRelativeLine");
}
