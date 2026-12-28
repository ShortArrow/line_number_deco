import * as assert from 'assert';
import * as path from 'path';
import { describe, it } from 'mocha';
import * as vscode from 'vscode';

// package.json declares untrusted workspaces supported: the extension runs
// nothing a folder holds, and its settings only choose colors and switches.
// This window is opened on a folder nobody trusted, so it is in Restricted
// Mode; runTest.ts starts it and puts lines.txt in the folder.

/** How long a drawing that should happen may take: far above the 16 ms throttle. */
const WAIT_MS = 5000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Test a window in Restricted Mode', () => {
  it('Given a folder is opened in Restricted Mode, When a file of the folder is opened, Then its lines are numbered', async () => {
    const folder = vscode.workspace.workspaceFolders?.[0];
    assert.ok(folder, 'this test needs a window with a folder open');
    assert.strictEqual(vscode.workspace.isTrusted, false, 'this test needs a window whose folder is not trusted');
    const extension = vscode.extensions.getExtension('ShortArrow.line-number-deco');
    assert.ok(extension, 'VS Code does not offer the extension in Restricted Mode');
    await extension.activate();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { onDidPaint } = require('../../extension') as typeof import('../../extension');
    const file = vscode.Uri.file(path.join(folder.uri.fsPath, 'lines.txt'));
    const labels: (string | undefined)[][] = [];
    const subscription = onDidPaint((paint) => {
      if (paint.editor.document.uri.toString() === file.toString()) {
        labels.push(paint.decorations.map((decoration) => decoration.renderOptions?.before?.contentText));
      }
    });
    try {
      await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(file));
      const deadline = Date.now() + WAIT_MS;
      while (Date.now() < deadline && labels.length === 0) {
        await sleep(50);
      }
      assert.deepStrictEqual(labels[labels.length - 1], ['1', '1', '2'], 'the file of the untrusted folder is not numbered');
    } finally {
      subscription.dispose();
    }
  });
});
