import * as assert from 'assert';
import { describe, it } from 'mocha';
import * as vscode from 'vscode';

// package.json declares virtual workspaces supported: the extension reads no
// file itself, only the editors VS Code shows. This window is opened on a
// folder of a file system that exists in memory alone, as a remote repository
// browsed without a clone does, and the test serves that folder.

/** The scheme of the folder this window is opened on; runTest.ts names the same one. */
const scheme = 'line-number-deco-test';

/** How long a drawing that should happen may take: far above the 16 ms throttle. */
const WAIT_MS = 5000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A read-only folder holding one file of three lines. */
class OneFileInMemory implements vscode.FileSystemProvider {
  private readonly changed = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  readonly onDidChangeFile = this.changed.event;
  private readonly content = Buffer.from('a\nb\nc');

  watch(): vscode.Disposable {
    return new vscode.Disposable(() => undefined);
  }

  stat(uri: vscode.Uri): vscode.FileStat {
    if (uri.path === '/') {
      return { type: vscode.FileType.Directory, ctime: 0, mtime: 0, size: 0 };
    }
    if (uri.path === '/lines.txt') {
      return { type: vscode.FileType.File, ctime: 0, mtime: 0, size: this.content.length };
    }
    throw vscode.FileSystemError.FileNotFound(uri);
  }

  readDirectory(): [string, vscode.FileType][] {
    return [['lines.txt', vscode.FileType.File]];
  }

  readFile(uri: vscode.Uri): Uint8Array {
    if (uri.path === '/lines.txt') {
      return this.content;
    }
    throw vscode.FileSystemError.FileNotFound(uri);
  }

  createDirectory(): void {
    throw vscode.FileSystemError.NoPermissions();
  }

  writeFile(): void {
    throw vscode.FileSystemError.NoPermissions();
  }

  delete(): void {
    throw vscode.FileSystemError.NoPermissions();
  }

  rename(): void {
    throw vscode.FileSystemError.NoPermissions();
  }
}

describe('Test a window opened on a virtual folder', () => {
  it('Given the window is on a virtual folder, When a file of the folder is opened, Then its lines are numbered', async () => {
    const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.scheme);
    assert.deepStrictEqual(folders, [scheme], 'this test needs a window opened on the virtual folder alone');
    const extension = vscode.extensions.getExtension('ShortArrow.line-number-deco');
    assert.ok(extension, 'VS Code does not offer the extension in a virtual workspace');
    await extension.activate();
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { onDidPaint } = require('../../extension') as typeof import('../../extension');
    const labels: (string | undefined)[][] = [];
    const subscription = onDidPaint((paint) => {
      if (paint.editor.document.uri.scheme === scheme) {
        labels.push(paint.decorations.map((decoration) => decoration.renderOptions?.before?.contentText));
      }
    });
    const provider = vscode.workspace.registerFileSystemProvider(scheme, new OneFileInMemory(), { isReadonly: true });
    try {
      const document = await vscode.workspace.openTextDocument(vscode.Uri.parse(`${scheme}:/lines.txt`));
      await vscode.window.showTextDocument(document);
      const deadline = Date.now() + WAIT_MS;
      while (Date.now() < deadline && labels.length === 0) {
        await sleep(50);
      }
      assert.deepStrictEqual(labels[labels.length - 1], ['1', '1', '2'], 'the file of the virtual folder is not numbered');
    } finally {
      subscription.dispose();
      provider.dispose();
    }
  });
});
