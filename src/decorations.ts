import { shiftHue, withMinimumContrast } from "./colors";
import { isHexColor } from "./hexColor";

/**
 * A color the editor can paint a line number with.
 *
 * Production passes a vscode.ThemeColor straight through this slot; the tests
 * pass a plain object. Nothing here inspects a non-string color, so the module
 * never needs to know which of the two it is holding — which is what keeps it
 * free of any vscode import.
 */
export type LineColor = string | { themeColor?: unknown; id?: unknown };

/** One line's decoration, decided but not yet handed to the editor. */
export interface LineDecorationSpec {
  lineIndex: number;
  label: string;
  color: LineColor;
  /** How opaque to draw the number, or undefined for fully; set only on a pulsing diagnostic line. */
  opacity?: number;
}

/**
 * Everything the computation reads besides the lines and their diagnostic
 * marks: the settings, the cursor's line, the background of the theme's kind
 * and the moment of the pulse.
 */
export interface DecorationSettings {
  enableRelativeLine: boolean;
  activeLineNumber: number;
  activeColor: LineColor;
  inactiveColor: LineColor;
  enableRainbow: boolean;
  centerColorOfRainbow: string;
  /** What the rainbow must stay readable against and how strongly, or undefined to paint the hue steps as they are. */
  rainbowContrast: { background: string; ratio: number } | undefined;
  enableRepeatingDigits: boolean;
  repeatingDigitsColor: LineColor;
  enableSequentialDigits: boolean;
  sequentialDigitsColor: LineColor;
  enableMultiplesOfFive: boolean;
  multiplesOfFiveColor: LineColor;
  enableDiagnostics: boolean;
  errorColor: LineColor;
  warningColor: LineColor;
  /** The opacity error and warning lines are drawn at this moment of their pulse, or undefined while nothing pulses. */
  diagnosticOpacity: number | undefined;
}

/** The worst diagnostic a line carries, among the two severities that color it. */
export type DiagnosticMark = "error" | "warning";

/**
 * Which lines carry an error and which only a warning.
 *
 * Severity is vscode's numbering (0 Error, 1 Warning, 2 Information, 3 Hint)
 * passed as a plain number, which is what keeps this module free of vscode.
 * Information and Hint are dropped rather than marked, because nothing colors
 * them; an error on a line already marked as a warning takes the line.
 *
 * @param entries one per diagnostic, at the line its range starts on
 */
export function markDiagnosticLines(
  entries: readonly { line: number; severity: number }[]
): Map<number, DiagnosticMark> {
  const marks = new Map<number, DiagnosticMark>();
  for (const { line, severity } of entries) {
    if (severity === 0) {
      marks.set(line, "error");
      continue;
    }
    if (severity === 1 && marks.get(line) !== "error") {
      marks.set(line, "warning");
    }
  }
  return marks;
}

/**
 * check repeating digits
 * @param lineNumber line number
 * @returns boolean if repeating digits, return true
 */
export function isRepeatingDigits(lineNumber: string) {
  return lineNumber.match(/^(\d)\1+$/) !== null;
}

/**
 * check sequential digits (poker straights: 123, 543, 10)
 * @param lineNumber line number
 * @returns true when every adjacent digit steps by +1 or -1 in one direction
 */
export function isSequentialDigits(lineNumber: string): boolean {
  if (lineNumber.length < 2) {
    return false;
  }
  const step = Number(lineNumber[1]) - Number(lineNumber[0]);
  if (step !== 1 && step !== -1) {
    return false;
  }
  for (let i = 1; i < lineNumber.length; i++) {
    if (Number(lineNumber[i]) - Number(lineNumber[i - 1]) !== step) {
      return false;
    }
  }
  return true;
}

/**
 * check a multiple of five (5, 10, 15), which the current line never is
 * @param distance lines between a line and the active one
 * @returns true when the distance is a positive multiple of five
 */
export function isMultipleOfFive(distance: number): boolean {
  return distance > 0 && distance % 5 === 0;
}

/**
 * The contrast ratio a rainbow option names, or undefined for off.
 *
 * 3 is what WCAG asks of large text, 4.5 of body text (1.4.3) and 7 of AAA
 * (1.4.6). An option the setting does not offer falls back to 4.5, its default.
 */
export function minimumContrastOf(option: string): number | undefined {
  switch (String(option)) {
    case "off":
      return undefined;
    case "3":
      return 3;
    case "7":
      return 7;
    default:
      return 4.5;
  }
}

/**
 * The editor background each theme kind is assumed to have, since an extension
 * can read the kind but not the color itself. Dark is Dark Modern's, the default
 * dark theme, a step lighter than Dark+'s #1e1e1e and so the stricter of the two.
 *
 * The kind is vscode.ColorThemeKind passed as a plain number (1 Light, 2 Dark,
 * 3 HighContrast, 4 HighContrastLight), which keeps this module free of vscode.
 */
export function rainbowBackgroundOf(kind: number): string {
  switch (kind) {
    case 2:
      return "#1f1f1f";
    case 3:
      return "#000000";
    default:
      return "#ffffff";
  }
}

/** The center the rainbow is painted from when the setting holds nothing that reads as a color. */
export const defaultCenterColorOfRainbow = "#0000ff";

/**
 * One rainbow step, held to the minimum contrast when one is set.
 *
 * The center is whatever the settings file or a staged value holds, so it is
 * read as a color only when it is #rrggbb or #rrggbbaa; anything else paints
 * the rainbow of the default center instead of a color no editor can draw.
 */
function rainbowColor(distance: number, settings: DecorationSettings): string {
  const center = isHexColor(settings.centerColorOfRainbow) ? settings.centerColorOfRainbow : defaultCenterColorOfRainbow;
  const color = shiftHue(center, distance);
  const contrast = settings.rainbowContrast;
  return contrast === undefined ? color : withMinimumContrast(color, contrast.background, contrast.ratio);
}

/**
 * The color one line's number is painted, by the first rule that claims it.
 *
 * A diagnostic outranks everything including the current line: a line the
 * editor is already flagging is worth more than knowing where the cursor is,
 * and the cursor is visible anyway.
 *
 * @param label the text the line will show, which the digit rules read
 * @param distance lines between this one and the active one
 * @param isCurrentLine whether this is the line the cursor is on
 * @param mark the worst diagnostic on this line, when there is one
 * @param settings the configured colors and modes
 */
function colorOfLine(
  label: string,
  distance: number,
  isCurrentLine: boolean,
  mark: DiagnosticMark | undefined,
  settings: DecorationSettings
): LineColor {
  if (settings.enableDiagnostics && mark === "error") {
    return settings.errorColor;
  }
  if (settings.enableDiagnostics && mark === "warning") {
    return settings.warningColor;
  }
  if (isCurrentLine) {
    return settings.activeColor;
  }
  if (settings.enableRepeatingDigits && isRepeatingDigits(label)) {
    return settings.repeatingDigitsColor;
  }
  if (settings.enableSequentialDigits && isSequentialDigits(label)) {
    return settings.sequentialDigitsColor;
  }
  if (settings.enableMultiplesOfFive && isMultipleOfFive(distance)) {
    return settings.multiplesOfFiveColor;
  }
  if (settings.enableRainbow) {
    return rainbowColor(distance, settings);
  }
  return settings.inactiveColor;
}

/**
 * The label and color of every line to decorate.
 *
 * The disabled case returns nothing rather than being gated at the call site,
 * so the decision of what a line shows lives in one place that no editor is
 * needed to test.
 *
 * @param lineIndexes zero-based lines to decorate, in the order to emit them
 * @param settings the configured colors and modes
 * @param diagnosticSeverities the worst diagnostic per line, from
 *   {@link markDiagnosticLines}; empty when nothing is flagged
 */
export function buildLineDecorationSpecs(
  lineIndexes: readonly number[],
  settings: DecorationSettings,
  diagnosticSeverities: ReadonlyMap<number, DiagnosticMark> = new Map()
): LineDecorationSpec[] {
  if (!settings.enableRelativeLine) {
    return [];
  }
  const specs: LineDecorationSpec[] = [];
  for (const lineIndex of lineIndexes) {
    const isCurrentLine = lineIndex === settings.activeLineNumber;
    const distance = Math.abs(lineIndex - settings.activeLineNumber);
    const label = isCurrentLine
      ? String(settings.activeLineNumber + 1)
      : String(distance);
    const mark = diagnosticSeverities.get(lineIndex);
    const color = colorOfLine(label, distance, isCurrentLine, mark, settings);
    const pulses = settings.enableDiagnostics && mark !== undefined && settings.diagnosticOpacity !== undefined;
    specs.push(pulses ? { lineIndex, label, color, opacity: settings.diagnosticOpacity } : { lineIndex, label, color });
  }
  return specs;
}
