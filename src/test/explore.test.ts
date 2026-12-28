import { after, before, describe, it } from 'mocha';
import * as vscode from 'vscode';
import { onDidPaint, Paint } from '../extension';
import { promptForColor } from '../ui';

// Exploration only, never for main: prints what happens today.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (what: string, value: unknown) => console.log(`EXPLORE ${what}: ${JSON.stringify(value)}`);

let paints: Paint[] = [];
let subscription: vscode.Disposable | undefined;

const seen = () =>
  paints.map((p) => `${p.editor.document.uri.scheme}:${p.decorations.map((d) => `${d.range.start.line}=${d.renderOptions?.before?.contentText}`).join(',')}`);

async function watch(what: string, trigger: () => Thenable<unknown> | void) {
  await sleep(300);
  paints = [];
  try {
    await trigger();
  } catch (error) {
    say(`${what} threw`, String(error));
  }
  await sleep(2500);
  say(`${what} visible`, vscode.window.visibleTextEditors.map((e) => `${e.document.uri.scheme} lines=${e.document.lineCount}`));
  say(`${what} paints`, [...new Set(seen())]);
}

describe('EXPLORE', () => {
  before(async () => {
    await vscode.extensions.getExtension('ShortArrow.line-number-deco')!.activate();
    subscription = onDidPaint((paint) => paints.push(paint));
  });
  after(async () => {
    subscription?.dispose();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  it('output panel', async () => {
    const channel = vscode.window.createOutputChannel('lnd-explore');
    channel.appendLine('one\ntwo\nthree');
    await watch('output', () => channel.show());
    channel.dispose();
  });

  it('diff', async () => {
    const left = await vscode.workspace.openTextDocument({ content: 'a\nb\nc' });
    const right = await vscode.workspace.openTextDocument({ content: 'a\nB\nc\nd' });
    await watch('diff', () => vscode.commands.executeCommand('vscode.diff', left.uri, right.uri));
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  it('notebook', async () => {
    await watch('notebook', async () => {
      const data = new vscode.NotebookData([new vscode.NotebookCellData(vscode.NotebookCellKind.Code, 'a\nb\nc', 'python')]);
      const notebook = await vscode.workspace.openNotebookDocument('jupyter-notebook', data);
      await vscode.window.showNotebookDocument(notebook);
    });
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  it('word wrap', async () => {
    const config = vscode.workspace.getConfiguration('editor');
    await config.update('wordWrap', 'on', vscode.ConfigurationTarget.Global);
    const document = await vscode.workspace.openTextDocument({ content: ['a', 'x '.repeat(3000), 'c'].join('\n') });
    await watch('wrap', () => vscode.window.showTextDocument(document));
    const editor = vscode.window.activeTextEditor!;
    editor.selection = new vscode.Selection(1, 0, 1, 0);
    await vscode.commands.executeCommand('cursorMove', { to: 'down', by: 'wrappedLine', value: 1 });
    say('wrap cursor after one wrapped line down', [editor.selection.active.line, editor.selection.active.character]);
    say('wrap visible ranges', editor.visibleRanges.map((r) => [r.start.line, r.end.line]));
    await config.update('wordWrap', undefined, vscode.ConfigurationTarget.Global);
  });

  it('failed writes', async () => {
    say('folders', vscode.workspace.workspaceFolders ?? null);
    const told: string[] = [];
    try {
      await promptForColor('errorForeground', 'error lines', 'workspace', { ask: async () => '#123456', tell: (m) => told.push(m) });
      say('prompt workspace', 'resolved');
    } catch (error) {
      say('prompt workspace rejected', String(error));
    }
    say('prompt told', told);
    try {
      await vscode.commands.executeCommand('line-number-deco.enableRainbow');
      say('switch workspace', 'resolved');
    } catch (error) {
      say('switch workspace rejected', String(error));
    }
  });
});
