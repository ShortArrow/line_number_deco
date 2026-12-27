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
  const value: unknown = config.get(key, settingDefaults[key]);
  return (typeof value === typeof settingDefaults[key] ? value : settingDefaults[key]) as (typeof settingDefaults)[K];
}

/**
 * A color as the editors draw it: the one the panel is staging, else the saved
 * one, else the theme's.
 * @param key the color setting
 * @param themeColor the theme color an empty setting leaves in force
 */
function colorOrThemeColor(key: SettingOf<string>, themeColor: string) {
  const preview = getPreviewColor(key);
  if (preview !== undefined) {
    return preview;
  }
  const config = getConfig(key);
  return config !== "" ? config : new vscode.ThemeColor(themeColor);
}

/** A switch as the editors draw it: the state the panel is staging, else the saved one. */
function stagedOrSaved(key: SettingOf<boolean>) {
  return getPreviewToggle(key) ?? getConfig(key);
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
