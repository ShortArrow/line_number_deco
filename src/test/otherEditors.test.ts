import * as assert from 'assert';
import { after, afterEach, before, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { onDidPaint, Paint } from '../extension';

// The editors that show something other than a file. No document says whether
// they are numbered, so each test records what happens today: the extension
// numbers every text editor VS Code reports as visible, whatever it shows.
// docs/user-actions.md holds the rows; when this is changed on purpose, the
// tests and their rows change with it.

/** How long a drawing that should happen may take: far above the 16 ms throttle. */
const WAIT_MS = 5000;
/** Longer than the per-editor throttle, so the drawings of the setup have landed. */
const SETTLE_MS = 200;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let paints: Paint[] = [];
let subscription: vscode.Disposable | undefined;

/** The lines numbered in the last drawing of each editor the filter keeps, once the trigger has run. */
async function linesNumberedIn(shows: (document: vscode.TextDocument) => boolean, trigger: () => Thenable<unknown>): Promise<number[][]> {
  await sleep(SETTLE_MS);
  paints = [];
  await trigger();
  const own = () => paints.filter((paint) => shows(paint.editor.document));
  const deadline = Date.now() + WAIT_MS;
  while (Date.now() < deadline && own().length === 0) {
    await sleep(50);
  }
  await sleep(SETTLE_MS);
  const last = new Map<vscode.TextDocument, number[]>();
  for (const paint of own()) {
    last.set(paint.editor.document, paint.decorations.map((decoration) => decoration.range.start.line));
  }
  return [...last.values()];
}

describe('Test the editors that show something other than a file', () => {
  before(async () => {
    await vscode.extensions.getExtension('ShortArrow.line-number-deco')!.activate();
    subscription = onDidPaint((paint) => paints.push(paint));
  });

  afterEach(async () => {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    await vscode.commands.executeCommand('workbench.action.closePanel');
  });

  after(() => {
    subscription?.dispose();
  });

  it('Today the Output panel is numbered line by line, like a file', async () => {
    const channel = vscode.window.createOutputChannel('LineNumberDeco test output');
    try {
      channel.appendLine('one\ntwo\nthree');
      const numbered = await linesNumberedIn((document) => document.uri.scheme === 'output', async () => channel.show());
      assert.deepStrictEqual(numbered, [[0, 1, 2, 3]], 'the lines of the Output panel are not numbered as they were');
    } finally {
      channel.dispose();
    }
  });

  it('Today both sides of a diff are numbered, each by its own lines', async () => {
    const left = await vscode.workspace.openTextDocument({ content: 'a\nb\nc' });
    const right = await vscode.workspace.openTextDocument({ content: 'a\nB\nc\nd' });
    const numbered = await linesNumberedIn(
      (document) => document === left || document === right,
      () => vscode.commands.executeCommand('vscode.diff', left.uri, right.uri)
    );
    assert.deepStrictEqual(
      numbered.sort((a, b) => a.length - b.length),
      [[0, 1, 2], [0, 1, 2, 3]],
      'the two sides of the diff are not numbered as they were'
    );
  });

  it('Today a notebook cell is numbered, by the lines of the cell', async () => {
    const numbered = await linesNumberedIn(
      (document) => document.uri.scheme === 'vscode-notebook-cell',
      async () => {
        const cell = new vscode.NotebookCellData(vscode.NotebookCellKind.Code, 'a\nb\nc', 'python');
        const notebook = await vscode.workspace.openNotebookDocument('jupyter-notebook', new vscode.NotebookData([cell]));
        await vscode.window.showNotebookDocument(notebook);
      }
    );
    assert.deepStrictEqual(numbered, [[0, 1, 2]], 'the lines of the notebook cell are not numbered as they were');
  });
});
