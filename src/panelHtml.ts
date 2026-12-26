import { panelCss, panelScript } from "./generated/webviewAssets";
import { pickerColor } from "./hexColor";
import { ScopeName, ScopedDisplay, ScopeValues, displayForScope, inheritedTitle, noFolderTitle } from "./panelState";
import { savedSwatchFill, savedSwatchLabel } from "./savedSwatch";

/**
 * One color setting as the panel shows it: what each scope holds, beside a
 * picker.
 *
 * The whole triple travels rather than one value, because which of the three
 * a row displays is the radio's to decide, and the radio can flip without the
 * extension being asked again.
 */
export interface PanelRow {
  key: string;
  label: string;
  values: ScopeValues<string>;
  /** The theme color an empty setting falls back to, when there is one. */
  themeColor?: string;
}

/**
 * The css variable VS Code sets in a webview for one theme color: the id with
 * its dots turned into dashes, behind `--vscode-`.
 */
export function themeColorVariable(id: string): string {
  return `--vscode-${id.split(".").join("-")}`;
}

/**
 * One enumerated setting as the panel shows it: what each scope holds beside
 * the whole set it may take.
 */
export interface PanelSelect {
  key: string;
  /** The heading it sits under: Decorations for this extension's, Editor for VS Code's own. */
  section: "decorations" | "editor";
  label: string;
  values: ScopeValues<string>;
  options: string[];
}

/** One boolean mode as the panel shows it: a switch and what each scope holds. */
export interface PanelToggle {
  key: string;
  label: string;
  values: ScopeValues<boolean>;
}

/** The scope the rows are first rendered for; the first state message redraws them for the checked radio. */
const initialScope: ScopeName = "workspace";

/** The words a row uses to name where its value is written. */
const sourceLabels: { [source: string]: string } = {
  workspace: "from workspace",
  user: "from user",
  default: "from default",
  none: "not set",
};

/**
 * The marks a row carries so the reader and the script agree on what it shows.
 *
 * The source is an attribute rather than a class because the script rewrites it
 * on every radio flip, and a row whose value is written somewhere other than
 * the selected scope is dimmed: it is showing what it would inherit, not what
 * that scope holds, and its title says so in a sentence.
 */
function scopeMarks<T extends string | boolean>(
  display: ScopedDisplay<T>,
  scope: ScopeName
): { classes: string; attribute: string; tag: string } {
  const inherited = display.source !== scope;
  const title = inheritedTitle(scope, display.source);
  return {
    classes: inherited ? " inherited" : "",
    attribute: ` data-source="${display.source}"` + (title ? ` title="${escapeHtml(title)}"` : ""),
    tag: `<span class="source" data-source-tag="true">${sourceLabels[display.source]}</span>`,
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderToggle(toggle: PanelToggle) {
  const key = escapeHtml(toggle.key);
  const display = displayForScope(initialScope, toggle.key, toggle.values, {});
  const marks = scopeMarks(display, initialScope);
  return `      <div class="row toggle-row${marks.classes}" data-row="${key}"${marks.attribute}>
        <label class="toggle">
          <span class="label">${escapeHtml(toggle.label)}${marks.tag}</span>
          <span class="switch">
            <input type="checkbox" data-toggle="${key}"${display.value === true ? " checked" : ""} />
            <span class="slider"></span>
          </span>
        </label>
        <span class="actions">
          <button class="secondary" data-apply-toggle="${key}">Apply</button>
          ${resetButton(key)}
        </span>
      </div>`;
}

/**
 * The discard arrow, drawn rather than loaded.
 *
 * A codicon would mean a font file and a second source rule in the policy, so
 * the one glyph the panel needs is a path: a ring open at the top left with an
 * arrowhead turning back counter-clockwise onto it.
 */
const discardGlyph =
  '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' +
  '<path fill="currentColor" d="M8 3a5 5 0 1 1-4.546 2.914l1.09.502A3.8 3.8 0 1 0 8 4.2V3z"/>' +
  '<path fill="currentColor" d="M8.75 1.4v3.2L5.6 3z"/>' +
  "</svg>";

/**
 * The control that discards one row's unapplied change, the same on every row.
 *
 * @param key the row's configuration key, already escaped
 */
function resetButton(key: string) {
  return `<button class="icon" title="Reset" aria-label="Reset" data-reset="${key}">${discardGlyph}</button>`;
}

/**
 * One enumerated setting as a segmented control.
 *
 * The row carries the same Apply and Reset controls as a color row, so it
 * commits and discards through the paths every other row already uses. Which
 * option is in force is an attribute rather than a class, so the script and the
 * tests read the same mark.
 */
function renderSelect(select: PanelSelect) {
  const key = escapeHtml(select.key);
  const display = displayForScope(initialScope, select.key, select.values, {});
  const marks = scopeMarks(display, initialScope);
  const options = select.options
    .map((option) => {
      const value = escapeHtml(option);
      const current = option === display.value ? ' data-current="true"' : "";
      return `            <button class="segment" data-select-for="${key}" data-value="${value}"${current}>${value}</button>`;
    })
    .join("\n");
  return `      <div class="row select-row${marks.classes}" data-row="${key}"${marks.attribute}>
        <div class="label">${escapeHtml(select.label)}${marks.tag}</div>
        <div class="controls">
          <div class="segmented" role="group" aria-label="${escapeHtml(select.label)}">
${options}
          </div>
          <span class="actions">
            <button class="secondary" data-apply="${key}">Apply</button>
            ${resetButton(key)}
          </span>
        </div>
      </div>`;
}

/**
 * The display-only swatch of what one color row has saved.
 *
 * The frame carries the border and a checkerboard, so a transparent or alpha
 * value reads as such; the inner span carries the fill, which the script
 * rewrites on every state message.
 *
 * @param key the row's configuration key, already escaped
 * @param saved the value the selected scope holds, or `""`
 * @param themeVariable the css variable of the row's theme fallback
 */
function savedSwatch(key: string, saved: string, themeVariable?: string) {
  const label = escapeHtml(savedSwatchLabel(saved, themeVariable));
  const fill = escapeHtml(savedSwatchFill(saved, themeVariable));
  return `<span class="saved-frame"><span class="saved" data-saved-for="${key}" role="img" aria-label="${label}" title="${label}" style="background: ${fill}"></span></span>`;
}

/**
 * One color setting: the saved swatch, the native color input, a hex field,
 * Apply and Reset, the last two wrapping as a pair in a narrow sidebar.
 *
 * The native input is the swatch and the picker at once; Chromium's own picker
 * opens from it and fires input events while dragging, so previews stay live.
 * A setting written nowhere shows an empty hex field, and the input shows the
 * theme color in force, read by the script from the variable it names.
 */
function renderRow(row: PanelRow) {
  const key = escapeHtml(row.key);
  const display = displayForScope(initialScope, row.key, row.values, {});
  const marks = scopeMarks(display, initialScope);
  const shown = display.value ?? "";
  const variable = row.themeColor ? themeColorVariable(row.themeColor) : undefined;
  const themeVar = variable ? ` data-theme-var="${escapeHtml(variable)}"` : "";
  return `      <div class="row${marks.classes}" data-row="${key}"${marks.attribute}>
        <div class="label">${escapeHtml(row.label)}${marks.tag}</div>
        <div class="controls">
          ${savedSwatch(key, shown, variable)}
          <input type="color" data-key="${key}"${themeVar} value="${escapeHtml(pickerColor(shown))}" />
          <input type="text" class="hex" spellcheck="false" data-hex-for="${key}" value="${escapeHtml(shown)}" />
          <span class="actions">
            <button class="secondary" data-apply="${key}">Apply</button>
            ${resetButton(key)}
          </span>
        </div>
      </div>`;
}


/**
 * The scope radio. With no folder open there are no Workspace settings to
 * write, so that radio is disabled, its label says why, and User is checked.
 */
function renderScopeRadios(hasWorkspace: boolean): string {
  if (hasWorkspace) {
    return `      <label><input type="radio" name="scope" value="workspace" checked /> Workspace</label>
      <label><input type="radio" name="scope" value="user" /> User</label>`;
  }
  return `      <label class="disabled" title="${noFolderTitle}"><input type="radio" name="scope" value="workspace" disabled /> Workspace</label>
      <label><input type="radio" name="scope" value="user" checked /> User</label>`;
}

/**
 * Build the whole panel document.
 *
 * Every interpolated value is escaped, the policy allows nothing but the script
 * carrying this nonce, and each toggle and row keeps its configuration key in a
 * data attribute so the messages back to the extension need no other lookup
 * table. The switches come first: they decide whether a color is drawn at all.
 *
 * Flipping a switch or dragging a picker only previews; a row marks itself
 * pending until a state message says its value was saved. The footer's Apply all
 * commits every pending row at once, and its Reset all discards them. A state message names what is saved and
 * what is staged separately, and every control shows the staged value over the
 * saved one, so a resync arriving mid-edit cannot undo a choice.
 *
 * The radio at the top picks the scope a row displays as well as the one Apply
 * writes to. Each row is given what all three scopes hold, so flipping it is
 * local; a row showing a value written elsewhere is dimmed and names its
 * source, because otherwise a user-level value would stay invisible behind
 * whatever the workspace holds.
 *
 * A select of this extension follows the switches under Decorations and
 * previews like them. One of the editor sits under its own Editor heading, and
 * choosing it only stages it, because VS Code draws those numbers itself.
 *
 * The script and the stylesheet are bundled at build time from src/webview, so
 * nothing is read off disk here and the hex rule the field runs is the very
 * one the unit tests cover.
 */
export function renderPanelHtml(
  toggles: PanelToggle[],
  selects: PanelSelect[],
  rows: PanelRow[],
  nonce: string,
  cspSource: string,
  hasWorkspace: boolean
): string {
  const safeNonce = escapeHtml(nonce);
  const safeCspSource = escapeHtml(cspSource);
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${safeCspSource} 'unsafe-inline'; script-src 'nonce-${safeNonce}';" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <style>
${panelCss}
    </style>
  </head>
  <body>
    <div class="scope">
${renderScopeRadios(hasWorkspace)}
    </div>
    <div class="section">
      <h2>Decorations</h2>
${toggles.map(renderToggle).join("\n")}
${selects.filter((select) => select.section === "decorations").map(renderSelect).join("\n")}
    </div>
    <div class="section">
      <h2>Editor</h2>
${selects.filter((select) => select.section === "editor").map(renderSelect).join("\n")}
    </div>
    <div class="section">
      <h2>Colors</h2>
${rows.map(renderRow).join("\n")}
    </div>
    <div class="footer">
      <button data-apply-all="1">Apply all</button>
      <button class="secondary" data-reset-all="1">Reset all</button>
    </div>
    <script nonce="${safeNonce}">
${panelScript}
    </script>
  </body>
</html>`;
}
