import * as crypto from "crypto";
import * as vscode from "vscode";
import { nameOfExtension } from "./config";
import {
  PanelRow,
  PanelSelect,
  PanelToggle,
  renderPanelHtml,
} from "./panelHtml";
import { ScopeValues } from "./panelState";
import { serially } from "./serially";
import {
  clearAllPreviews,
  clearPreview,
  clearPreviewIfStaged,
  getPendingPreview,
  getPendingPreviews,
  setPreviewColor,
  setPreviewToggle,
} from "./preview";
import { writeSetting } from "./ui";

const viewId = "lineNumberDeco.settings";

const labels: { key: string; label: string; themeColor?: string }[] = [
  { key: "centerColorOfRainbow", label: "Rainbow center" },
  { key: "foregroundColorOfRepeatingDigits", label: "Repeating digits", themeColor: "LineNumberDeco.repeatingDigitsForeground" },
  { key: "foregroundColorOfSequentialDigits", label: "Sequential digits", themeColor: "LineNumberDeco.sequentialDigitsForeground" },
  { key: "foregroundColorOfMultiplesOfFive", label: "Multiples of five", themeColor: "LineNumberDeco.multiplesOfFiveForeground" },
  { key: "activeForeground", label: "Active line number", themeColor: "LineNumberDeco.activeForeground" },
  { key: "foreground", label: "Inactive line number", themeColor: "LineNumberDeco.foreground" },
  { key: "errorForeground", label: "Error lines", themeColor: "editorError.foreground" },
  { key: "warningForeground", label: "Warning lines", themeColor: "editorWarning.foreground" },
];

// No fallback beside the label: inspect() reports the package.json default
// itself, so a second copy here could only drift from it.
const toggles: { key: string; label: string }[] = [
  { key: "enableRelativeLine", label: "Relative line numbers" },
  { key: "enableRainbow", label: "Rainbow" },
  { key: "enableRepeatingDigits", label: "Repeating digits" },
  { key: "enableSequentialDigits", label: "Sequential digits" },
  { key: "enableMultiplesOfFive", label: "Multiples of five" },
  { key: "enableDiagnostics", label: "Diagnostics" },
  { key: "pulseDiagnostics", label: "Pulse diagnostics" },
];

/**
 * The enumerated settings the panel offers, each named by its section and key
 * within it, since one of them belongs to the editor rather than this extension.
 * A select the editor draws itself repaints nothing when staged or saved.
 */
const selects: { section: string; name: string; label: string; options: string[]; drawsItself: boolean }[] = [
  { section: nameOfExtension, name: "rainbowMinimumContrast", label: "Rainbow minimum contrast", options: ["off", "3", "4.5", "7"], drawsItself: false },
  { section: "editor", name: "lineNumbers", label: "Built-in line numbers", options: ["on", "off", "relative", "interval"], drawsItself: true },
];

/** The full configuration key of a select, the one its row and messages carry. */
function selectKeyOf(select: { section: string; name: string }): string {
  return `${select.section}.${select.name}`;
}

function selectOf(key: string) {
  return selects.find((select) => selectKeyOf(select) === key);
}

/**
 * What one setting holds in each scope it can be written to.
 *
 * The panel needs all three rather than the effective value, because the radio
 * decides which one a row shows: a user value hidden behind a workspace value
 * still has to be visible when the user scope is selected.
 *
 * @param section the configuration section the key belongs to
 * @param name the key within that section
 */
function scopeValuesOf<T>(section: string, name: string): ScopeValues<T> {
  const inspected = vscode.workspace.getConfiguration(section).inspect<T>(name);
  return {
    defaultValue: inspected?.defaultValue,
    userValue: inspected?.globalValue,
    workspaceValue: inspected?.workspaceValue,
  };
}

/**
 * The same scopes, with every value that is not text left out, as if that
 * scope did not hold the setting.
 *
 * `settings.json` is a text file, and VS Code hands the extension whatever a
 * user wrote there: a color written as `0` arrives as a number, which a color
 * row cannot show.
 */
function textOnly(values: ScopeValues<unknown>): ScopeValues<string> {
  const text = (value: unknown) => (typeof value === "string" ? value : undefined);
  return {
    defaultValue: text(values.defaultValue),
    userValue: text(values.userValue),
    workspaceValue: text(values.workspaceValue),
  };
}

/** The same scopes, with every value that is not a boolean left out, by the rule of {@link textOnly}. */
function switchOnly(values: ScopeValues<unknown>): ScopeValues<boolean> {
  const state = (value: unknown) => (typeof value === "boolean" ? value : undefined);
  return {
    defaultValue: state(values.defaultValue),
    userValue: state(values.userValue),
    workspaceValue: state(values.workspaceValue),
  };
}

/** Whether a folder is open, without which there are no Workspace settings to write. */
function hasWorkspace(): boolean {
  return (vscode.workspace.workspaceFolders ?? []).length > 0;
}

/** The saved state of every mode, in each scope that may hold one. */
function currentToggles(): PanelToggle[] {
  return toggles.map(({ key, label }) => ({
    key,
    label,
    values: switchOnly(scopeValuesOf<unknown>(nameOfExtension, key)),
  }));
}

/** The saved state of every select, read from the section each one belongs to. */
function currentSelects(): PanelSelect[] {
  return selects.map((select) => ({
    key: selectKeyOf(select),
    section: select.drawsItself ? "editor" : "decorations",
    label: select.label,
    values: scopeValuesOf<string>(select.section, select.name),
    options: [...select.options],
  }));
}

/**
 * The saved colors, read straight from the configuration.
 *
 * Previews deliberately do not show up here: these are the values Apply would
 * replace, so they have to stay what is actually stored.
 */
function currentRows(): PanelRow[] {
  return labels.map(({ key, label, themeColor }) => ({
    key,
    label,
    values: textOnly(scopeValuesOf<unknown>(nameOfExtension, key)),
    themeColor,
  }));
}

type PanelMessage =
  | { type: "preview"; key: string; value: string }
  | { type: "apply"; key: string; scope: string }
  | { type: "previewToggle"; key: string; value: boolean }
  | { type: "applyToggle"; key: string; scope: string }
  | { type: "applyAll"; scope: string }
  | { type: "resetRow"; key: string }
  | { type: "resetAll" }
  | { type: "ready" };

function isKnownKey(key: string) {
  return labels.some((entry) => entry.key === key);
}

function isKnownToggle(key: string) {
  return toggles.some((entry) => entry.key === key);
}

function isKnownSelect(key: string) {
  return selectOf(key) !== undefined;
}

function isKnownSelectValue(key: string, value: string) {
  return selectOf(key)?.options.includes(value) ?? false;
}

function isDrawnByEditor(key: string) {
  return selectOf(key)?.drawsItself ?? false;
}

/**
 * The effects {@link handlePanelMessage} is allowed to have.
 *
 * Injecting them is what separates deciding from doing: the panel's provider
 * supplies the real configuration writes, a test supplies recorders.
 */
export interface PanelMessageDeps {
  isColorKey(key: string): boolean;
  isToggleKey(key: string): boolean;
  isSelectKey(key: string): boolean;
  isValidSelectValue(key: string, value: string): boolean;
  /** Whether VS Code draws what this key sets, so changing it repaints nothing of ours. */
  drawsItself(key: string): boolean;
  save(key: string, value: string | boolean, scope: string): Promise<void>;
  refresh(): void;
  postState(): void;
  /** Tell the reader something went wrong, without waiting for them to dismiss it. */
  showError(message: string): void;
  /** The keys whose save is in flight, shared by every message of one panel. */
  saving: Set<string>;
}

/**
 * Act on one message from the settings webview.
 *
 * Unknown keys and malformed messages are dropped without any effect at all,
 * so a webview that has drifted from the extension cannot write a setting the
 * panel does not offer.
 *
 * Apply writes the value staged in the extension, which is the one source of
 * truth for unapplied values, and writes nothing for a key that is not staged.
 * The handler stays correct while another one is waiting on a save, whatever
 * order the saves settle in: see {@link saveStaged}.
 *
 * @param message whatever the webview posted, which is not to be trusted
 * @param deps the key vocabulary and the effects to perform
 */
export async function handlePanelMessage(
  message: unknown,
  deps: PanelMessageDeps
): Promise<void> {
  if (!message || typeof message !== "object") {
    return;
  }
  const panelMessage = message as PanelMessage;
  const isPanelKey = (key: string) =>
    deps.isColorKey(key) || deps.isToggleKey(key) || deps.isSelectKey(key);
  if (panelMessage.type === "ready") {
    // A hidden webview drops what is posted to it and its iframe is destroyed
    // when the view is hidden, so a re-shown panel has to ask rather than wait.
    deps.postState();
    return;
  }
  const isPanelScope = (scope: unknown) => scope === "user" || scope === "workspace";
  if (panelMessage.type === "applyAll") {
    if (!isPanelScope(panelMessage.scope)) {
      return;
    }
    const keys = getPendingPreviews()
      .map((entry) => entry.key)
      .filter(isPanelKey);
    await saveStaged(keys, panelMessage.scope, deps);
    return;
  }
  if (panelMessage.type === "resetAll") {
    // Toggles go too: a pending switch is a preview like any other, and
    // "reset all" that left one standing would not have reset the panel.
    clearAllPreviews();
    deps.refresh();
    deps.postState();
    return;
  }
  if (panelMessage.type === "resetRow") {
    if (!isPanelKey(panelMessage.key)) {
      return;
    }
    clearPreview(panelMessage.key);
    deps.refresh();
    deps.postState();
    return;
  }
  if (panelMessage.type === "apply" || panelMessage.type === "applyToggle") {
    if (!isPanelKey(panelMessage.key) || !isPanelScope(panelMessage.scope)) {
      return;
    }
    await saveStaged([panelMessage.key], panelMessage.scope, deps);
    return;
  }
  if (panelMessage.type === "previewToggle") {
    if (!deps.isToggleKey(panelMessage.key)) {
      return;
    }
    setPreviewToggle(panelMessage.key, panelMessage.value === true);
    deps.refresh();
    return;
  }
  if (panelMessage.type !== "preview") {
    return;
  }
  if (deps.isSelectKey(panelMessage.key)) {
    // A select VS Code draws itself can only be staged until a real write
    // changes it; one of ours previews like a color.
    if (!deps.isValidSelectValue(panelMessage.key, panelMessage.value)) {
      return;
    }
    setPreviewColor(panelMessage.key, panelMessage.value);
    if (!deps.drawsItself(panelMessage.key)) {
      deps.refresh();
    }
    deps.postState();
    return;
  }
  if (!deps.isColorKey(panelMessage.key) || typeof panelMessage.value !== "string") {
    return;
  }
  setPreviewColor(panelMessage.key, panelMessage.value);
  deps.refresh();
}

/**
 * Write the staged value of each key to one scope, each on its own.
 *
 * The values are read when the click is handled, and a key leaves the store
 * only once its own write has succeeded and only if it still holds the value
 * written; a value staged during the write is newer and stays staged. A key
 * already being saved is skipped and stays staged, so two writes of one key
 * are never in flight together and cannot land out of order. A failed write
 * leaves its key staged and is reported by name, without stopping the others.
 *
 * @param keys the keys to write, of which only the staged ones are written
 * @param scope where the scope radio points
 * @param deps the effects to perform
 */
async function saveStaged(
  keys: string[],
  scope: string,
  deps: PanelMessageDeps
): Promise<void> {
  const writes = keys.flatMap((key) => {
    const value = getPendingPreview(key);
    return value === undefined || deps.saving.has(key) ? [] : [{ key, value }];
  });
  writes.forEach(({ key }) => deps.saving.add(key));
  const outcomes = await Promise.all(
    writes.map(async ({ key, value }) => {
      try {
        await deps.save(key, value, scope);
        clearPreviewIfStaged(key, value);
        return undefined;
      } catch (error) {
        return { key, reason: error instanceof Error ? error.message : String(error) };
      } finally {
        deps.saving.delete(key);
      }
    })
  );
  const failed = outcomes.flatMap((outcome) => (outcome ? [outcome] : []));
  if (failed.length > 0) {
    deps.showError(
      `LineNumberDeco could not save ${failed.map((failure) => failure.key).join(", ")} ` +
        `to ${scope} settings: ${failed[0].reason}`
    );
  }
  if (writes.some(({ key }) => !deps.drawsItself(key))) {
    deps.refresh();
  }
  deps.postState();
}

/**
 * Whether a handled message is answered with a state message: every message
 * is, except a preview whose handler asked for none.
 * @param message the message that was handled
 * @param handlerAskedForState whether its handler asked for a state message
 */
export function isAnswered(message: unknown, handlerAskedForState: boolean): boolean {
  return handlerAskedForState || !isQuietPreview(message);
}

/** How far the extension has got in one webview instance's numbered messages. */
interface Acknowledgement {
  instance: string;
  seq: number;
}

/** The instance id and number a webview message carries, when it carries both. */
export function acknowledgementOf(message: unknown): Acknowledgement | undefined {
  if (!message || typeof message !== "object") {
    return undefined;
  }
  const { instance, seq } = message as { instance?: unknown; seq?: unknown };
  return typeof instance === "string" && typeof seq === "number"
    ? { instance, seq }
    : undefined;
}

/**
 * Whether a message is a preview, which the webview already shows and which
 * arrives once per frame while a picker is dragged, so it is not answered
 * with a state message unless its handler asks for one. A color or a switch
 * preview never does; a select preview does.
 */
export function isQuietPreview(message: unknown): boolean {
  const type = (message as { type?: unknown } | undefined)?.type;
  return type === "preview" || type === "previewToggle";
}

let resolvedHtml: string | undefined;
let resolvedView: vscode.WebviewView | undefined;

/**
 * Save one setting where the scope radio points.
 *
 * A select row is written to the section it names, which for the editor's
 * own setting is not this extension's: routing it through the extension's
 * own section would silently create a key nothing reads.
 *
 * A color row saved empty for the workspace removes the workspace's value, so
 * the row follows the user's settings again: an empty value there would hide
 * the color of the user behind the theme color, and the panel shows a row
 * without a workspace value as following the user. Saved empty for the user,
 * the row holds the empty color, which leaves the theme color in force.
 *
 * @param key the key a row carries: a setting of this extension, or a select's full key
 * @param value the value to write
 * @param scope "user" for the user's settings, anything else for the workspace's
 */
export async function savePanelSetting(key: string, value: string | boolean, scope: string) {
  const target =
    scope === "user"
      ? vscode.ConfigurationTarget.Global
      : vscode.ConfigurationTarget.Workspace;
  const select = selectOf(key);
  if (select) {
    await vscode.workspace
      .getConfiguration(select.section)
      .update(select.name, value, target);
    return;
  }
  if (scope === "user") {
    await writeSetting(key, value, "user");
    return;
  }
  await writeSetting(key, value === "" ? undefined : value, "workspace");
}

/**
 * The html set at the most recent resolveWebviewView, or undefined when the
 * view has never resolved. A test hook: the integration suite focuses the
 * view and asserts the panel really rendered inside VS Code.
 */
export function getResolvedPanelHtml(): string | undefined {
  return resolvedHtml;
}

/**
 * The rows, switches and select a state message would carry right now.
 *
 * A test hook: the integration suite writes a setting in one scope and asks
 * what the panel would say about it, without a webview to post the message to.
 */
export function buildPanelStateForTest(): {
  toggles: PanelToggle[];
  selects: PanelSelect[];
  rows: PanelRow[];
} {
  return {
    toggles: currentToggles(),
    selects: currentSelects(),
    rows: currentRows(),
  };
}

/** Whether the settings view exists and is currently showing. */
export function isSettingsPanelVisible(): boolean {
  return resolvedView?.visible === true;
}

/** Reveal the settings panel, opening its activity bar container. */
export async function showSettingsPanel(): Promise<void> {
  await vscode.commands.executeCommand(`${viewId}.focus`);
}

/**
 * Close the sidebar, but only while the settings panel is the view it holds:
 * hiding what is already hidden must never take somebody else's view with it.
 */
export async function hideSettingsPanel(): Promise<void> {
  if (!isSettingsPanelVisible()) {
    return;
  }
  await vscode.commands.executeCommand("workbench.action.closeSidebar");
}

/** Show the settings panel when it is hidden, hide it when it is showing. */
export async function toggleSettingsPanel(): Promise<void> {
  if (isSettingsPanelVisible()) {
    await hideSettingsPanel();
    return;
  }
  await showSettingsPanel();
}

class ColorPanelProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private readonly saving = new Set<string>();
  private acknowledged: Acknowledgement | undefined;
  /**
   * Hand each webview message to its handler only once the previous one has
   * finished, so handlers never interleave even while a save is in flight.
   */
  private readonly receive = serially<unknown>(
    (message) => this.handle(message),
    (error) => console.error("LineNumberDeco panel message failed", error)
  );

  constructor(private readonly refresh: () => void) {}

  resolveWebviewView(webviewView: vscode.WebviewView) {
    this.view = webviewView;
    resolvedView = webviewView;
    webviewView.webview.options = { enableScripts: true };
    const nonce = crypto.randomBytes(16).toString("base64");
    webviewView.webview.html = renderPanelHtml(
      currentToggles(),
      currentSelects(),
      currentRows(),
      nonce,
      webviewView.webview.cspSource,
      hasWorkspace()
    );
    resolvedHtml = webviewView.webview.html;
    webviewView.webview.onDidReceiveMessage((message: unknown) => {
      void this.receive(message);
    });
    webviewView.onDidDispose(() => {
      this.view = undefined;
      resolvedView = undefined;
      clearAllPreviews();
      this.refresh();
    });
  }

  /**
   * Tell the webview what is saved and what is still only proposed.
   *
   * The pending map travels with the saved values because the script displays
   * one over the other: a state message posted while a row is staged used to
   * carry the saved value alone, and the row snapped back to it.
   *
   * Each setting travels as what all three scopes hold rather than as the one
   * value in force, so the radio can change what the rows show without asking
   * the extension again.
   *
   * The acknowledgement names the last webview message whose handler has
   * finished, so the webview can tell which of its own edits this state
   * already reflects.
   */
  postState() {
    this.view?.webview.postMessage({
      type: "state",
      ack: this.acknowledged,
      hasWorkspace: hasWorkspace(),
      toggles: currentToggles(),
      selects: currentSelects(),
      rows: currentRows(),
      pending: Object.fromEntries(
        getPendingPreviews().map((entry) => [entry.key, entry.value])
      ),
    });
  }


  /**
   * Handle one message, then answer it with a state message carrying its
   * acknowledgement; a state the handler asks for is posted at that point too,
   * so it carries the acknowledgement of the message that caused it.
   */
  private async handle(message: unknown) {
    let handlerAskedForState = false;
    await handlePanelMessage(message, {
      isColorKey: isKnownKey,
      isToggleKey: isKnownToggle,
      isSelectKey: isKnownSelect,
      isValidSelectValue: isKnownSelectValue,
      drawsItself: isDrawnByEditor,
      save: savePanelSetting,
      refresh: () => this.refresh(),
      postState: () => {
        handlerAskedForState = true;
      },
      showError: (text) => {
        void vscode.window.showErrorMessage(text);
      },
      saving: this.saving,
    });
    this.acknowledged = acknowledgementOf(message) ?? this.acknowledged;
    if (isAnswered(message, handlerAskedForState)) {
      this.postState();
    }
  }
}

/**
 * Register the activity bar color panel.
 *
 * @param context extension context the provider registration is tied to
 * @param refresh redraws the decorations of every visible editor, so a preview
 *   or a saved color is visible without waiting for an edit
 */
export function registerColorPanel(
  context: vscode.ExtensionContext,
  refresh: () => void
): vscode.Disposable {
  const provider = new ColorPanelProvider(refresh);
  const disposables = [
    vscode.window.registerWebviewViewProvider(viewId, provider),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (
        event.affectsConfiguration(nameOfExtension) ||
        selects.some((select) => event.affectsConfiguration(selectKeyOf(select)))
      ) {
        provider.postState();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => provider.postState()),
  ];
  context.subscriptions.push(...disposables);
  return vscode.Disposable.from(...disposables);
}
