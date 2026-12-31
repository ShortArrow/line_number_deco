import * as assert from 'assert';
import { after, before, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { onDidPaint, Paint } from '../extension';
import { PULSE_PERIOD_MS } from '../pulse';

// Cases of docs/user-actions.md that no other test asserted as the row words
// them: the colors of a fresh install, the column growing from one digit to
// two, a held cursor key, and an editor nobody touches.

/** How long a redraw that should happen may take: far above the 16 ms throttle. */
const WAIT_MS = 5000;
/** Longer than the per-editor throttle, so the redraws of the setup have landed. */
const SETTLE_MS = 200;
/** How long to watch for a redraw that must not happen, thirty times the throttle. */
const QUIET_MS = 500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let paints: Paint[] = [];
let subscription: vscode.Disposable | undefined;

async function openEditor(lines: number): Promise<vscode.TextEditor> {
  const document = await vscode.workspace.openTextDocument({ content: Array(lines).fill('x').join('\n') });
  return vscode.window.showTextDocument(document);
}

/** The last drawing of a document among the recorded ones, once one has come and the drawing has settled. */
async function settledPaintOf(document: vscode.TextDocument): Promise<Paint> {
  const own = () => paints.filter((paint) => paint.editor.document === document);
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline && own().length === 0) {
    await sleep(50);
  }
  await sleep(SETTLE_MS);
  assert.ok(own().length > 0, 'the editor was not redrawn');
  return own()[own().length - 1];
}

/** The last drawing of a document once it has been drawn after the trigger and the drawing has settled. */
async function lastPaintAfter(document: vscode.TextDocument, trigger: () => Thenable<unknown> | void): Promise<Paint> {
  await sleep(SETTLE_MS);
  paints = [];
  await trigger();
  return settledPaintOf(document);
}

/**
 * The settled drawing of a file that did not exist before.
 *
 * Drawings count from before the file is created: VS Code may put an unsaved
 * file on screen by itself, ahead of the request to show it, and the request
 * then changes nothing and brings no further drawing.
 */
async function paintOfNewFile(content: string): Promise<Paint> {
  await sleep(SETTLE_MS);
  paints = [];
  const document = await vscode.workspace.openTextDocument({ content });
  await vscode.window.showTextDocument(document);
  return settledPaintOf(document);
}

const widthsOf = (paint: Paint) => [...new Set(paint.decorations.map((d) => d.renderOptions?.before?.width))];
const labelAt = (paint: Paint, line: number) =>
  paint.decorations.find((d) => d.range.start.line === line)?.renderOptions?.before?.contentText;

describe('Test cases of the table of user actions', () => {
  before(() => {
    subscription = onDidPaint((paint) => paints.push(paint));
  });

  after(() => {
    subscription?.dispose();
  });

  it('Must draw a file in the two theme colors of line numbers while no setting is written', async () => {
    const paint = await paintOfNewFile('a\nb\nc');
    const colors = paint.decorations.map((d) => (d.renderOptions?.before?.color as vscode.ThemeColor).id);
    assert.deepStrictEqual(colors, ['LineNumberDeco.activeForeground', 'LineNumberDeco.foreground', 'LineNumberDeco.foreground']);
  });

  it('Must widen the column from one digit to two when a tenth line is typed', async () => {
    const editor = await openEditor(9);
    const nine = await lastPaintAfter(editor.document, () => editor.edit((edit) => edit.insert(new vscode.Position(0, 0), 'y')));
    assert.deepStrictEqual(widthsOf(nine), ['1em']);
    const ten = await lastPaintAfter(editor.document, () => editor.edit((edit) => edit.insert(new vscode.Position(8, 1), '\nx')));
    assert.strictEqual(editor.document.lineCount, 10);
    assert.deepStrictEqual(widthsOf(ten), ['1.5em']);
  });

  it('Must end a burst of cursor moves with the numbers counted from the last cursor line', async () => {
    const editor = await openEditor(30);
    const paint = await lastPaintAfter(editor.document, () => {
      for (let line = 1; line <= 20; line++) {
        editor.selection = new vscode.Selection(line, 0, line, 0);
      }
    });
    assert.deepStrictEqual([labelAt(paint, 19), labelAt(paint, 20), labelAt(paint, 21)], ['1', '21', '1']);
  });

  it('Must redraw nothing while nobody touches the editor', async () => {
    await openEditor(5);
    await sleep(SETTLE_MS);
    paints = [];
    await sleep(QUIET_MS);
    assert.deepStrictEqual(paints, []);
  });

  it('Must take 1.6 seconds per breath', () => {
    assert.strictEqual(PULSE_PERIOD_MS, 1600);
  });
});
