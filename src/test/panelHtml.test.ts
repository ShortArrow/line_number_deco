import * as assert from 'assert';
import { describe, it } from 'mocha';
import { panelCss, panelScript } from '../generated/webviewAssets';
import { themeColorVariable, PanelRow, PanelSelect, PanelToggle, renderPanelHtml } from '../panelHtml';

/** A triple holding one workspace value, the shape most rows are given here. */
function inWorkspace<T>(value: T) {
  return { defaultValue: undefined, userValue: undefined, workspaceValue: value };
}

/** A triple holding one user value and nothing in the workspace. */
function inUser<T>(value: T) {
  return { defaultValue: undefined, userValue: value, workspaceValue: undefined };
}

/** A setting written nowhere at all. */
function unset<T>() {
  return {
    defaultValue: undefined as T | undefined,
    userValue: undefined as T | undefined,
    workspaceValue: undefined as T | undefined,
  };
}

const rows: PanelRow[] = [
  { key: 'centerColorOfRainbow', label: 'Rainbow center', values: inWorkspace('#8888ff') },
  { key: 'foreground', label: 'Inactive line number', values: unset<string>(), themeColor: 'LineNumberDeco.foreground' },
];

const sel: PanelSelect[] = [
  {
    key: 'editor.lineNumbers',
    section: 'editor',
    label: 'Built-in line numbers',
    values: inWorkspace('relative'),
    options: ['on', 'off', 'relative', 'interval'],
  },
];

/**
 * The document down to the script tag: where the sections are laid out.
 *
 * Section order is a property of the markup, and the bundled script mentions
 * the same data attributes in its selectors. A scan for the last occurrence of
 * one has to stop before the script, or it measures the bundler's output
 * instead of the panel's layout.
 */
function markupOf(html: string): string {
  const script = html.indexOf('<script nonce=');
  assert.ok(script >= 0, 'no nonced script block');
  return html.slice(0, script);
}

const toggles: PanelToggle[] = [
  { key: 'enableRelativeLine', label: 'Relative line numbers', values: inWorkspace(true) },
  { key: 'enableRainbow', label: 'Rainbow', values: inWorkspace(false) },
  { key: 'enableRepeatingDigits', label: 'Repeating digits', values: inWorkspace(false) },
  { key: 'enableSequentialDigits', label: 'Sequential digits', values: inWorkspace(false) },
];

describe('Test render the color panel html', () => {
  it('Must carry the row key on a color input', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(/<input type="color"[^>]*data-key="centerColorOfRainbow"/.test(html));
  });

  it('Must use the nonce for the script and in the policy', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('<script nonce="n0nce"'));
    assert.ok(html.includes("script-src 'nonce-n0nce'"));
  });

  it('Must deny every default source in the policy', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes("default-src 'none'"));
  });

  it('Must show the saved color of a row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('#8888ff'));
  });

  it('Must escape a saved color that looks like markup', () => {
    const html = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inWorkspace('<img onerror=x>') }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(!html.includes('<img'));
  });

  it('Must disable the Workspace radio and check User when no folder is open', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', false);
    const workspace = html.match(/<input[^>]*name="scope"[^>]*value="workspace"[^>]*>/)?.[0] ?? '';
    const user = html.match(/<input[^>]*name="scope"[^>]*value="user"[^>]*>/)?.[0] ?? '';
    assert.ok(/\sdisabled\b/.test(workspace), `the Workspace radio is not disabled: ${workspace}`);
    assert.ok(!/\schecked\b/.test(workspace), `the Workspace radio is still checked: ${workspace}`);
    assert.ok(/\schecked\b/.test(user), `the User radio is not checked: ${user}`);
    assert.ok(
      /<label[^>]*title="Open a folder to edit Workspace settings"[^>]*>\s*<input[^>]*value="workspace"/.test(html),
      'the disabled Workspace radio does not say why'
    );
  });

  it('Must check an enabled Workspace radio when a folder is open', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    const workspace = html.match(/<input[^>]*name="scope"[^>]*value="workspace"[^>]*>/)?.[0] ?? '';
    assert.ok(/\schecked\b/.test(workspace), `the Workspace radio is not checked: ${workspace}`);
    assert.ok(!/\sdisabled\b/.test(workspace), `the Workspace radio is disabled: ${workspace}`);
  });

  it('Must offer both scopes and an apply button per row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('value="workspace"'));
    assert.ok(html.includes('value="user"'));
    assert.ok(html.includes('data-apply="centerColorOfRainbow"'));
    assert.ok(html.includes('data-apply="foreground"'));
  });

  it('Must leave an off toggle unchecked', () => {
    const html = renderPanelHtml(
      [{ key: 'enableRainbow', label: 'Rainbow', values: inWorkspace(false) }],
      [],
      rows,
      'n0nce',
      'vscode-resource:', true
    );
    const input = /<input type="checkbox"[^>]*data-toggle="enableRainbow"[^>]*>/.exec(html);
    assert.ok(input, 'no checkbox for enableRainbow');
    assert.ok(!(input as RegExpExecArray)[0].includes('checked'));
  });

  it('Must check a toggle that is on', () => {
    const html = renderPanelHtml(
      [{ key: 'enableRainbow', label: 'Rainbow', values: inWorkspace(true) }],
      [],
      rows,
      'n0nce',
      'vscode-resource:', true
    );
    const input = /<input type="checkbox"[^>]*data-toggle="enableRainbow"[^>]*>/.exec(html);
    assert.ok(input, 'no checkbox for enableRainbow');
    assert.ok((input as RegExpExecArray)[0].includes('checked'));
  });

  it('Must draw every toggle above the color rows', () => {
    const html = markupOf(renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true));
    const firstColor = html.indexOf('data-key=');
    for (const toggle of toggles) {
      const at = html.indexOf(`data-toggle="${toggle.key}"`);
      assert.ok(at >= 0, `resolved panel html has no toggle for ${toggle.key}`);
      assert.ok(at < firstColor, `the toggle for ${toggle.key} is not above the colors`);
    }
  });

  it('Must escape a toggle label that looks like markup', () => {
    const html = renderPanelHtml(
      [{ key: 'enableRainbow', label: '<b>x</b>', values: inWorkspace(false) }],
      [],
      rows,
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(!html.includes('<b>'));
  });

  it('Must offer an apply button per toggle row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('data-apply-toggle="enableRainbow"'));
  });

  it('Must offer the same reset control as a color row on every toggle row', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    const colorReset = /<button[^>]*data-reset="centerColorOfRainbow"[^>]*>[\s\S]*?<\/button>/.exec(html);
    assert.ok(colorReset, 'no reset control on the color row');
    for (const { key } of toggles) {
      const row = rowMarkup(html, key);
      const reset = new RegExp(`<button[^>]*data-reset="${key}"[^>]*>[\\s\\S]*?</button>`).exec(row);
      assert.ok(reset, `no reset control for ${key}`);
      assert.strictEqual(
        (reset as RegExpExecArray)[0].replace(`data-reset="${key}"`, ''),
        (colorReset as RegExpExecArray)[0].replace('data-reset="centerColorOfRainbow"', ''),
        `the reset control for ${key} differs from the color row's`
      );
    }
  });

  it('Must place a select of this extension under Decorations and one of the editor under Editor', () => {
    const ours: PanelSelect = {
      key: 'LineNumberDeco.rainbowMinimumContrast',
      section: 'decorations',
      label: 'Rainbow minimum contrast',
      values: unset<string>(),
      options: ['off', '3', '4.5', '7'],
    };
    const html = markupOf(renderPanelHtml(toggles, [ours, ...sel], rows, 'n0nce', 'vscode-resource:', true));
    const decorations = html.indexOf('<h2>Decorations</h2>');
    const editor = html.indexOf('<h2>Editor</h2>');
    const at = (key: string) => html.indexOf(`data-row="${key}"`);
    assert.ok(decorations < at('LineNumberDeco.rainbowMinimumContrast') && at('LineNumberDeco.rainbowMinimumContrast') < editor, 'the rainbow select is not under Decorations');
    assert.ok(editor < at('editor.lineNumbers'), 'the editor select is not under Editor');
  });

  it('Must offer exactly one apply all control', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    const occurrences = html.split('data-apply-all=').length - 1;
    assert.strictEqual(occurrences, 1);
  });

  it('Must draw the apply all control below the color rows', () => {
    const html = markupOf(renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true));
    const lastApply = html.lastIndexOf('data-apply=');
    const applyAll = html.indexOf('data-apply-all=');
    assert.ok(lastApply >= 0, 'no color row apply button');
    assert.ok(applyAll > lastApply, 'the apply all control is not below the colors');
  });

  it('Must leave the color picking to the native input, with no picker of its own', () => {
    const html = markupOf(renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true));
    for (const mark of ['data-slider-for', 'data-plane-for', 'data-mode-tab', 'class="swatch"']) {
      assert.ok(!html.includes(mark), `the markup still carries ${mark}`);
    }
  });

  it('Must offer a native input, a hex field, Apply and Reset for every color row', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    for (const { key } of rows) {
      const row = rowMarkup(html, key);
      assert.ok(
        new RegExp(`<input type="color"[^>]*data-key="${key}"`).test(row),
        `no native color input for ${key}`
      );
      assert.ok(row.includes(`data-hex-for="${key}"`), `no hex field for ${key}`);
      assert.ok(row.includes(`data-apply="${key}"`), `no apply for ${key}`);
      assert.ok(row.includes(`data-reset="${key}"`), `no reset for ${key}`);
    }
  });

  it('Must embed the bundled script and stylesheet verbatim', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(panelScript.length > 0, 'the bundled script is empty');
    assert.ok(panelCss.length > 0, 'the bundled stylesheet is empty');
    assert.ok(html.includes(panelScript), 'the bundled script is not in the document');
    assert.ok(html.includes(panelCss), 'the bundled stylesheet is not in the document');
    const script = html.indexOf('<script nonce="n0nce"');
    const bundle = html.indexOf(panelScript);
    assert.ok(script >= 0, 'no nonced script block');
    assert.ok(bundle > script, 'the bundle is not inside the nonced script');
    assert.ok(html.indexOf('</script>', bundle) > bundle, 'the bundle escapes the script');
  });

  it('Must offer a hex text field carrying the saved color of a row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    const field = /<input[^>]*data-hex-for="centerColorOfRainbow"[^>]*>/.exec(html);
    assert.ok(field, 'no hex field for centerColorOfRainbow');
    assert.ok(
      (field as RegExpExecArray)[0].includes('value="#8888ff"'),
      'the hex field does not carry the saved color'
    );
  });

  it('Must offer a reset control drawn as an inline svg per color row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    const reset = /data-reset="centerColorOfRainbow"[\s\S]*?<\/button>/.exec(html);
    assert.ok(reset, 'no reset control for centerColorOfRainbow');
    assert.ok(
      (reset as RegExpExecArray)[0].includes('<svg'),
      'the reset control carries no inline svg glyph'
    );
  });

  it('Must offer exactly one reset all control beside apply all', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('data-reset-all='), 'no reset all control');
    assert.ok(html.includes('data-apply-all='), 'no apply all control');
    assert.strictEqual(html.split('data-reset-all=').length - 1, 1);
  });

  it('Must escape a saved color that looks like markup in the hex field', () => {
    const html = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inWorkspace('"><svg onload=x>') }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(!html.includes('<svg onload'), 'the saved color escaped the hex field');
  });

  it('Must offer one option element per select value', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    for (const value of ['on', 'off', 'relative', 'interval']) {
      const option = new RegExp(
        '<[a-z]+[^>]*data-select-for="editor.lineNumbers"[^>]*data-value="' + value + '"'
      );
      assert.ok(option.test(html), `no option for ${value}`);
    }
  });

  it('Must mark exactly the current option of a select', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    const relative = new RegExp(
      '<[a-z]+[^>]*data-select-for="editor.lineNumbers"[^>]*data-value="relative"[^>]*>'
    ).exec(html);
    const on = new RegExp(
      '<[a-z]+[^>]*data-select-for="editor.lineNumbers"[^>]*data-value="on"[^>]*>'
    ).exec(html);
    assert.ok(relative, 'no relative option');
    assert.ok(on, 'no on option');
    assert.ok(
      (relative as RegExpExecArray)[0].includes('data-current="true"'),
      'the current option is not marked'
    );
    assert.ok(
      !(on as RegExpExecArray)[0].includes('data-current="true"'),
      'an option that is not current is marked'
    );
  });

  it('Must draw the select rows between the toggles and the color rows', () => {
    const html = markupOf(renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true));
    const lastToggle = html.lastIndexOf('data-toggle=');
    const firstSelect = html.indexOf('data-select-for=');
    const firstColor = html.indexOf('data-key=');
    assert.ok(lastToggle >= 0, 'no toggle');
    assert.ok(firstSelect > lastToggle, 'the selects are not below the toggles');
    assert.ok(firstSelect < firstColor, 'the selects are not above the color rows');
  });

  it('Must offer an apply and a reset control per select row', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('data-apply="editor.lineNumbers"'), 'no apply for the select row');
    assert.ok(html.includes('data-reset="editor.lineNumbers"'), 'no reset for the select row');
  });

  // The script is minified into the document, so these read it by pattern
  // rather than by literal: whitespace and quote style are the bundler's,
  // while the identifiers are deliberately left unmangled.
  it('Must restore a persisted scope before asking for state', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    const restore = html.search(/getState/);
    const ready = html.search(/['"]ready['"]/);
    assert.ok(restore >= 0, 'the script never reads the persisted scope');
    assert.ok(ready >= 0, 'the script never announces itself as ready');
    assert.ok(restore < ready, 'the scope is restored after the state was asked for');
  });

  it('Must persist the scope the radio was moved to', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(
      html.search(/setState\(\{\s*scope:/) >= 0,
      'the script persists something other than the selected scope'
    );
  });

  it('Must register the message listener before announcing readiness', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    const listener = html.search(/addEventListener\(['"]message/);
    const ready = html.search(/post(?:Message)?\(\{\s*type:\s*['"]ready['"]/);
    assert.ok(listener >= 0, 'the script listens for no state message');
    assert.ok(ready >= 0, 'the script never posts a ready message');
    assert.ok(listener < ready, 'the ready post can outrun the listener');
  });

  it('Must escape a select value that looks like markup', () => {
    const html = renderPanelHtml(
      toggles,
      [
        {
          key: 'editor.lineNumbers',
          section: 'editor',
          label: 'Built-in line numbers',
          values: inWorkspace('"><img'),
          options: ['on', 'off', 'relative', 'interval'],
        },
      ],
      rows,
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(!html.includes('<img'), 'the select value escaped its attribute');
  });
});

/** The opening tag of one row, where its scope marks are written. */
function rowTag(document: string, key: string): string {
  const html = markupOf(document);
  const tag = new RegExp('<div class="[^"]*"[^>]*data-row="' + key + '"[^>]*>').exec(html);
  assert.ok(tag, `no row for ${key}`);
  return (tag as RegExpExecArray)[0];
}

/** Everything one row renders, from its opening tag to the next row or section. */
function rowMarkup(document: string, key: string): string {
  const html = markupOf(document);
  const at = html.indexOf(`data-row="${key}"`);
  assert.ok(at >= 0, `no row for ${key}`);
  const next = html.indexOf('data-row="', at + 1);
  return html.slice(at, next === -1 ? html.indexOf('<div class="footer"', at) : next);
}

describe('Test the panel shows which scope a value comes from', () => {
  it('W1 Must name the workspace as the source of a workspace value', () => {
    const html = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inWorkspace('#123456') }],
      'n0nce',
      'vscode-resource:', true
    );
    const tag = rowTag(html, 'foreground');
    assert.ok(tag.includes('data-source="workspace"'), `the row does not name its source: ${tag}`);
    assert.ok(!/\bclass="[^"]*\binherited\b/.test(tag), `a workspace value is dimmed: ${tag}`);
  });

  it('W2 Must mark a user value as inherited in the workspace view', () => {
    const html = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inUser('#abcdef') }],
      'n0nce',
      'vscode-resource:', true
    );
    const tag = rowTag(html, 'foreground');
    assert.ok(tag.includes('data-source="user"'), `the row does not name the user scope: ${tag}`);
    assert.ok(
      /\bclass="[^"]*\binherited\b/.test(tag),
      `an inherited value is not marked inherited: ${tag}`
    );
  });

  it('W2b Must explain a dimmed row on hover and leave an undimmed row without a title', () => {
    const html = renderPanelHtml(
      [{ key: 'enableRainbow', label: 'Rainbow', values: inWorkspace(true) }],
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inUser('#abcdef') }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(
      rowTag(html, 'foreground').includes(
        'title="Not set in Workspace settings; showing the value from User settings."'
      ),
      `the dimmed row does not say why: ${rowTag(html, 'foreground')}`
    );
    assert.ok(!rowTag(html, 'enableRainbow').includes('title='), 'an undimmed row carries a title');
  });

  it('W3 Must name the source in words beside the label', () => {
    const inherited = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inUser('#abcdef') }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(
      rowMarkup(inherited, 'foreground').includes('from user'),
      'the inherited row does not say where its value comes from'
    );
    const nothing = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: unset<string>() }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(
      rowMarkup(nothing, 'foreground').includes('not set'),
      'a row holding no value anywhere does not say so'
    );
  });

  it('W4 Must name the source of a toggle row and of a select row too', () => {
    const html = renderPanelHtml(
      [{ key: 'enableRainbow', label: 'Rainbow', values: inUser(true) }],
      sel,
      rows,
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(
      rowTag(html, 'enableRainbow').includes('data-source="user"'),
      'the toggle row does not name its source'
    );
    assert.ok(
      rowTag(html, 'editor.lineNumbers').includes('data-source="workspace"'),
      'the select row does not name its source'
    );
  });
});

describe('Test theme colors behind empty color rows', () => {
  it('Must name the css variable VS Code gives a webview for a theme color', () => {
    assert.strictEqual(
      themeColorVariable('LineNumberDeco.repeatingDigitsForeground'),
      '--vscode-LineNumberDeco-repeatingDigitsForeground'
    );
    assert.strictEqual(themeColorVariable('editorError.foreground'), '--vscode-editorError-foreground');
  });

  it('Must put exactly one saved-color swatch before the native input of every color row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    for (const row of rows) {
      const markup = rowMarkup(html, row.key);
      const swatches = markup.match(/data-saved-for="[^"]*"/g) || [];
      assert.deepStrictEqual(swatches, [`data-saved-for="${row.key}"`], `swatches of ${row.key}`);
      assert.ok(
        markup.indexOf('data-saved-for=') < markup.indexOf('<input type="color"'),
        `the swatch of ${row.key} is not left of its native input`
      );
    }
  });

  it('Must group Apply and Reset of every color row so they wrap as a pair', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    for (const row of rows) {
      assert.ok(
        new RegExp(
          `<span class="actions">\\s*<button[^>]*data-apply="${row.key}">Apply</button>\\s*<button[^>]*data-reset="${row.key}"`
        ).test(rowMarkup(html, row.key)),
        `Apply and Reset of ${row.key} are not grouped`
      );
    }
  });

  it('Must fill the saved-color swatch from the saved value or the theme color', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(
      /data-saved-for="centerColorOfRainbow"[^>]*style="background: #8888ff"/.test(html),
      'the rainbow swatch does not show its saved color'
    );
    assert.ok(
      /data-saved-for="foreground"[^>]*aria-label="Saved: theme color"[^>]*style="background: var\(--vscode-LineNumberDeco-foreground\)"/.test(
        html
      ),
      'the empty row swatch does not show its theme color'
    );
  });

  it('Must tell the native input which theme color fills an empty row', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(
      html.includes('data-key="foreground" data-theme-var="--vscode-LineNumberDeco-foreground"'),
      'the inactive row does not name its theme color variable'
    );
    assert.ok(
      /data-key="centerColorOfRainbow" value=/.test(html),
      'the rainbow row has no theme color and must not name one'
    );
  });
});

describe('Test the markup a browser and a screen reader are told about', () => {
  const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);

  it('Must open the document in standards mode', () => {
    assert.ok(html.startsWith('<!DOCTYPE html>'), html.slice(0, 20));
  });

  it('Must keep the spell checker off every hex field', () => {
    const fields = markupOf(html).match(/<input type="text" class="hex"[^>]*>/g) ?? [];
    assert.strictEqual(fields.length, rows.length);
    for (const field of fields) {
      assert.ok(/\sspellcheck="false"/.test(field), field);
    }
  });

  it('Must hide every drawn glyph from a screen reader and from the tab order', () => {
    const glyphs = markupOf(html).match(/<svg\b[^>]*>/g) ?? [];
    assert.ok(glyphs.length > 0, 'no glyph is drawn');
    for (const glyph of glyphs) {
      assert.ok(/\saria-hidden="true"/.test(glyph) && /\sfocusable="false"/.test(glyph), glyph);
    }
  });
});

describe('Test the panel weighs its buttons like VS Code', () => {
  const html = markupOf(renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true));
  const buttons = html.match(/<button\b[^>]*>/g) ?? [];

  /** The opening tags of the buttons carrying one data attribute. */
  function tagsWith(attribute: string) {
    const tags = buttons.filter((tag) => new RegExp(`\\s${attribute}=`).test(tag));
    assert.ok(tags.length > 0, `no button carries ${attribute}`);
    return tags;
  }

  it('Must keep Apply all as the only primary button', () => {
    const primaries = buttons.filter((tag) => !/\bclass="[^"]*\b(secondary|icon|segment)\b/.test(tag));
    assert.deepStrictEqual(primaries, tagsWith('data-apply-all'));
  });

  it('Must group Apply and Reset of a select row so they wrap as a pair', () => {
    const select = sel[0].key;
    assert.ok(
      new RegExp(
        `<span class="actions">\\s*<button[^>]*data-apply="${select}">Apply</button>\\s*<button[^>]*data-reset="${select}"`
      ).test(html),
      `Apply and Reset of ${select} are not grouped`
    );
  });

  it('Must draw every row Apply and Reset all as secondary buttons', () => {
    for (const tag of [...tagsWith('data-apply'), ...tagsWith('data-apply-toggle'), ...tagsWith('data-reset-all')]) {
      assert.ok(/\bclass="[^"]*\bsecondary\b/.test(tag), `not secondary: ${tag}`);
    }
  });
});

describe('Test every slot of the panel markup is escaped', () => {
  /** A text that breaks out of an attribute and of an element alike. */
  const hostile = `a&b'c"d<e>f`;
  const escaped = 'a&amp;b&#39;c&quot;d&lt;e&gt;f';

  it('Must escape all five special characters of a saved color', () => {
    const html = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: inWorkspace(hostile) }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(rowMarkup(html, 'foreground').includes(`data-hex-for="foreground" value="${escaped}"`));
  });

  it('Must escape the label of a color row and of a select row, and the name of the select group', () => {
    const html = renderPanelHtml(
      toggles,
      [{ ...sel[0], label: hostile }],
      [{ key: 'foreground', label: hostile, values: unset<string>() }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(!markupOf(html).includes(hostile), 'a label reached the markup unescaped');
    assert.ok(rowMarkup(html, 'foreground').includes(`<div class="label">${escaped}<span`));
    assert.ok(rowMarkup(html, 'editor.lineNumbers').includes(`<div class="label">${escaped}<span`));
    assert.ok(rowMarkup(html, 'editor.lineNumbers').includes(`role="group" aria-label="${escaped}"`));
  });

  it('Must escape an option of a select in its attribute and in its text', () => {
    const html = markupOf(
      renderPanelHtml(toggles, [{ ...sel[0], options: [hostile] }], rows, 'n0nce', 'vscode-resource:', true)
    );
    assert.ok(html.includes(`data-value="${escaped}">${escaped}</button>`));
  });

  it('Must escape the key of a toggle, of a select and of a color row', () => {
    const html = markupOf(
      renderPanelHtml(
        [{ key: `t${hostile}`, label: 'Rainbow', values: inWorkspace(true) }],
        [{ ...sel[0], key: `s${hostile}` }],
        [{ key: `c${hostile}`, label: 'Inactive line number', values: unset<string>() }],
        'n0nce',
        'vscode-resource:', true
      )
    );
    assert.ok(!html.includes(hostile), 'a key reached the markup unescaped');
    for (const mark of ['data-row="t', 'data-toggle="t', 'data-apply-toggle="t', 'data-reset="t']) {
      assert.ok(html.includes(`${mark}${escaped}"`), `the toggle key is missing from ${mark}`);
    }
    for (const mark of ['data-row="s', 'data-select-for="s', 'data-apply="s', 'data-reset="s']) {
      assert.ok(html.includes(`${mark}${escaped}"`), `the select key is missing from ${mark}`);
    }
    for (const mark of ['data-row="c', 'data-saved-for="c', 'data-key="c', 'data-hex-for="c', 'data-apply="c', 'data-reset="c']) {
      assert.ok(html.includes(`${mark}${escaped}"`), `the color key is missing from ${mark}`);
    }
  });

  it('Must escape the nonce and the source the policy allows styles from', () => {
    const html = renderPanelHtml(toggles, [], rows, hostile, `x${hostile}`, true);
    assert.ok(html.includes(`style-src x${escaped} 'unsafe-inline'; script-src 'nonce-${escaped}';"`));
    assert.ok(html.includes(`<script nonce="${escaped}">`));
    assert.ok(!markupOf(html).includes(hostile), 'the nonce or the source reached the markup unescaped');
  });

  it('Must escape the css variable of a theme color', () => {
    const html = renderPanelHtml(
      toggles,
      [],
      [{ key: 'foreground', label: 'Inactive line number', values: unset<string>(), themeColor: hostile }],
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(html.includes(`data-theme-var="--vscode-${escaped}"`));
  });
});

describe('Test what the panel markup hands each control', () => {
  it('Must allow styles from the source it was given and from nowhere else', () => {
    const html = renderPanelHtml(toggles, [], rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(
      html.includes(
        `content="default-src 'none'; style-src vscode-resource: 'unsafe-inline'; script-src 'nonce-n0nce';"`
      )
    );
  });

  it('Must give the native input the color without its alpha, and black for a value it cannot hold', () => {
    const valueOf = (saved: string) => {
      const html = renderPanelHtml(
        toggles,
        [],
        [{ key: 'foreground', label: 'Inactive line number', values: inWorkspace(saved) }],
        'n0nce',
        'vscode-resource:', true
      );
      return /<input type="color"[^>]*\svalue="([^"]*)"/.exec(rowMarkup(html, 'foreground'))?.[1];
    };
    assert.strictEqual(valueOf('#12345680'), '#123456');
    assert.strictEqual(valueOf('red'), '#000000');
  });

  it('Must say in words where the value of a toggle row and of a select row comes from', () => {
    const html = renderPanelHtml(
      [{ key: 'enableRainbow', label: 'Rainbow', values: inUser(true) }],
      sel,
      rows,
      'n0nce',
      'vscode-resource:', true
    );
    assert.ok(
      rowMarkup(html, 'enableRainbow').includes('Rainbow<span class="source" data-source-tag="true">from user</span>')
    );
    assert.ok(
      rowMarkup(html, 'editor.lineNumbers').includes(
        'Built-in line numbers<span class="source" data-source-tag="true">from workspace</span>'
      )
    );
  });

  it('Must name the select group and every reset control for a screen reader', () => {
    const html = markupOf(renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true));
    assert.ok(html.includes('<div class="segmented" role="group" aria-label="Built-in line numbers">'));
    const resets = html.match(/<button\b[^>]*\sdata-reset="[^"]*"[^>]*>/g) ?? [];
    assert.strictEqual(resets.length, toggles.length + sel.length + rows.length);
    for (const reset of resets) {
      assert.ok(/\stitle="Reset"/.test(reset) && /\saria-label="Reset"/.test(reset), reset);
    }
  });

  it('Must declare the language and the character set of the document', () => {
    const html = renderPanelHtml(toggles, sel, rows, 'n0nce', 'vscode-resource:', true);
    assert.ok(html.includes('<html lang="en">'));
    assert.ok(html.includes('<meta charset="UTF-8" />'));
  });
});
