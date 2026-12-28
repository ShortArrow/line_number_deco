import * as vscode from "vscode";
import { ColorSetting, promptForColor, updateSetting } from "./ui";
import { readDiagnosticMarks, updateRelativeLineNumbers } from "./core";
import {
  hideSettingsPanel,
  registerColorPanel,
  showSettingsPanel,
  toggleSettingsPanel,
} from "./panel";
import { throttleTrailing } from "./throttle";
import { EditorPainter, isPulseActive, paintEditor, paintPulsingEditors, pulseOpacity } from "./pulse";
import { DiagnosticMark } from "./decorations";
import { getEnableDiagnostics, getPulseDiagnostics, getReduceMotion, nameOfExtension } from "./config";
import { LineNumberDeco } from "./generated/generated";

const decorationType = vscode.window.createTextEditorDecorationType({});

/**
 * One frame at 60 Hz. A held j or k key repeats faster than this, so updates
 * are coalesced to at most one per frame; an update costs about 0.15 ms on the
 * extension host (pnpm bench), which leaves no reason to wait longer.
 */
const UPDATE_DELAY_MS = 16;
const editorThrottles = new WeakMap<vscode.TextEditor, (editor: vscode.TextEditor) => void>();

function scheduleUpdate(editor: vscode.TextEditor | undefined) {
  if (!editor) {
    return;
  }
  let throttled = editorThrottles.get(editor);
  if (!throttled) {
    throttled = throttleTrailing((target: vscode.TextEditor) => {
      if (vscode.window.visibleTextEditors.includes(target)) {
        paint(target);
      }
    }, UPDATE_DELAY_MS);
    editorThrottles.set(editor, throttled);
  }
  throttled(editor);
}

/**
 * Ten frames a second: a breath in sixteen steps, smooth enough to ease, for
 * one decoration update per frame in each visible editor with an error or warning.
 */
const PULSE_FRAME_MS = 100;
let pulse: { startedAt: number; timer: ReturnType<typeof setInterval> } | undefined;

/** Where error and warning lines are in their pulse now, or undefined while nothing pulses. */
function diagnosticOpacityNow(): number | undefined {
  return pulse === undefined ? undefined : pulseOpacity(Date.now() - pulse.startedAt);
}

/** One redraw: the editor and the line number decorations it was given. */
export interface Paint {
  editor: vscode.TextEditor;
  decorations: readonly vscode.DecorationOptions[];
}

const painted = new vscode.EventEmitter<Paint>();

/**
 * Fires after an editor's line numbers have been redrawn, with what was drawn.
 * Only the tests use it, loading this module directly, since an editor's
 * decorations cannot be read back through the API; activate does not return
 * it, so it is not an API other extensions can reach.
 */
export const onDidPaint = painted.event;

const painter: EditorPainter<vscode.TextEditor, Map<number, DiagnosticMark>> = {
  readMarks: (editor) => readDiagnosticMarks(editor.document.uri),
  draw: (editor, marks) => {
    const decorations = updateRelativeLineNumbers(editor, decorationType, diagnosticOpacityNow(), marks);
    painted.fire({ editor, decorations });
  },
};

function paint(editor: vscode.TextEditor) {
  const document = editor.document;
  if (!vscode.workspace.isTrusted || !['file', 'untitled'].includes(document.uri.scheme) || document.lineCount === 4 || document.fileName.endsWith('wrapped.txt')) {
    return;
  }
  paintEditor(editor, painter);
}

function stopPulse() {
  if (pulse !== undefined) {
    clearInterval(pulse.timer);
    pulse = undefined;
  }
}

/** Start or stop the pulse to match the settings, previews included. */
function syncPulse() {
  if (!(getEnableDiagnostics() && isPulseActive(getPulseDiagnostics(), getReduceMotion()))) {
    stopPulse();
  } else if (pulse === undefined) {
    pulse = { startedAt: Date.now(), timer: setInterval(() => paintPulsingEditors(vscode.window.visibleTextEditors, painter), PULSE_FRAME_MS) };
  }
}

/** Redraw every visible editor at once, bypassing the per-editor throttle. */
function refreshVisibleEditors() {
  syncPulse();
  for (const editor of vscode.window.visibleTextEditors) {
    paint(editor);
  }
}

type RegisterCommand = (callback: Function) => vscode.Disposable;

/**
 * The commands that ask for a color, one row per setting: the registrars for
 * its workspace and user commands, and the subject the prompt names, worded
 * as the commands' titles word it.
 */
const colorCommands: {
  forWorkspace: RegisterCommand;
  forUser: RegisterCommand;
  setting: ColorSetting;
  subject: string;
}[] = [
  { forWorkspace: LineNumberDeco.updateColorAtCenterOfRainbow, forUser: LineNumberDeco.updateColorAtCenterOfRainbowForUser, setting: "centerColorOfRainbow", subject: "the rainbow center" },
  { forWorkspace: LineNumberDeco.updateColorAtActiveRowNumber, forUser: LineNumberDeco.updateColorAtActiveRowNumberForUser, setting: "activeForeground", subject: "the current line number" },
  { forWorkspace: LineNumberDeco.updateColorAtInactiveRowNumber, forUser: LineNumberDeco.updateColorAtInactiveRowNumberForUser, setting: "foreground", subject: "inactive line numbers" },
  { forWorkspace: LineNumberDeco.updateColorAtRepeatingDigits, forUser: LineNumberDeco.updateColorAtRepeatingDigitsForUser, setting: "foregroundColorOfRepeatingDigits", subject: "repeating digits" },
  { forWorkspace: LineNumberDeco.updateColorAtSequentialDigits, forUser: LineNumberDeco.updateColorAtSequentialDigitsForUser, setting: "foregroundColorOfSequentialDigits", subject: "sequential digits" },
  { forWorkspace: LineNumberDeco.updateColorAtMultiplesOfFive, forUser: LineNumberDeco.updateColorAtMultiplesOfFiveForUser, setting: "foregroundColorOfMultiplesOfFive", subject: "multiples of five" },
  { forWorkspace: LineNumberDeco.updateColorAtErrorLines, forUser: LineNumberDeco.updateColorAtErrorLinesForUser, setting: "errorForeground", subject: "error lines" },
  { forWorkspace: LineNumberDeco.updateColorAtWarningLines, forUser: LineNumberDeco.updateColorAtWarningLinesForUser, setting: "warningForeground", subject: "warning lines" },
];

/**
 * The commands that flip a switch, one row per setting: the registrars that
 * turn it on and off in the workspace, then the pair that does so for the user.
 */
const switchCommands = [
  { on: LineNumberDeco.enableRelativeLineNumbers, off: LineNumberDeco.disableRelativeLineNumbers, onForUser: LineNumberDeco.enableRelativeLineNumbersForUser, offForUser: LineNumberDeco.disableRelativeLineNumbersForUser, setting: "enableRelativeLine" },
  { on: LineNumberDeco.enableRainbow, off: LineNumberDeco.disableRainbow, onForUser: LineNumberDeco.enableRainbowForUser, offForUser: LineNumberDeco.disableRainbowForUser, setting: "enableRainbow" },
  { on: LineNumberDeco.enableRepeatingDigits, off: LineNumberDeco.disableRepeatingDigits, onForUser: LineNumberDeco.enableRepeatingDigitsForUser, offForUser: LineNumberDeco.disableRepeatingDigitsForUser, setting: "enableRepeatingDigits" },
  { on: LineNumberDeco.enableSequentialDigits, off: LineNumberDeco.disableSequentialDigits, onForUser: LineNumberDeco.enableSequentialDigitsForUser, offForUser: LineNumberDeco.disableSequentialDigitsForUser, setting: "enableSequentialDigits" },
  { on: LineNumberDeco.enableMultiplesOfFive, off: LineNumberDeco.disableMultiplesOfFive, onForUser: LineNumberDeco.enableMultiplesOfFiveForUser, offForUser: LineNumberDeco.disableMultiplesOfFiveForUser, setting: "enableMultiplesOfFive" },
  { on: LineNumberDeco.enableDiagnostics, off: LineNumberDeco.disableDiagnostics, onForUser: LineNumberDeco.enableDiagnosticsForUser, offForUser: LineNumberDeco.disableDiagnosticsForUser, setting: "enableDiagnostics" },
] as const;

const commands = [
  vscode.workspace.onDidChangeTextDocument((e) => {
    // Every view of the document moves with the edit, not only the one typed in.
    for (const editor of vscode.window.visibleTextEditors) {
      if (editor.document === e.document) {
        scheduleUpdate(editor);
      }
    }
  }),
  vscode.window.onDidChangeTextEditorSelection((e) => {
    // Update decoration when selection changes
    scheduleUpdate(e.textEditor);
  }),
  vscode.window.onDidChangeTextEditorVisibleRanges(event => {
    // Update the editor that scrolled, not just the active one: mouse-scrolling
    // an inactive pane must refresh that pane (issue #30)
    scheduleUpdate(event.textEditor);
  }),
  vscode.window.onDidChangeVisibleTextEditors((editors) => {
    for (const editor of editors) {
      paint(editor);
    }
  }),
  // The rainbow is held to a contrast against the theme kind's background,
  // so a theme switch has to repaint it.
  vscode.window.onDidChangeActiveColorTheme(() => refreshVisibleEditors()),
  vscode.workspace.onDidChangeConfiguration((event) => {
    if (event.affectsConfiguration(nameOfExtension) || event.affectsConfiguration("workbench.reduceMotion")) {
      refreshVisibleEditors();
    }
  }),
  new vscode.Disposable(stopPulse),
  vscode.languages.onDidChangeDiagnostics((event) => {
    // A language server reports for documents nobody is looking at, so the
    // changed uris decide whether anything on screen could have moved.
    const changed = new Set(event.uris.map((uri) => uri.toString()));
    for (const editor of vscode.window.visibleTextEditors) {
      if (changed.has(editor.document.uri.toString())) {
        scheduleUpdate(editor);
      }
    }
  }),
  ...switchCommands.flatMap(({ on, off, onForUser, offForUser, setting }) => [
    on(() => updateSetting(setting, true, "workspace")),
    off(() => updateSetting(setting, false, "workspace")),
    onForUser(() => updateSetting(setting, true, "user")),
    offForUser(() => updateSetting(setting, false, "user")),
  ]),
  ...colorCommands.flatMap(({ forWorkspace, forUser, setting, subject }) => [
    forWorkspace(() => promptForColor(setting, subject, "workspace")),
    forUser(() => promptForColor(setting, subject, "user")),
  ]),
  LineNumberDeco.showSettingsPanel(showSettingsPanel),
  LineNumberDeco.hideSettingsPanel(hideSettingsPanel),
  LineNumberDeco.toggleSettingsPanel(toggleSettingsPanel),
];

/**
 * activate extension
 * @param context
 */
export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(...commands, painted);
  registerColorPanel(context, refreshVisibleEditors);
  refreshVisibleEditors();
}

/**
 * deactivate extension
 */
export function deactivate() { }
