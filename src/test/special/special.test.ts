import { describe, it } from 'mocha';
import * as vscode from 'vscode';

// Exploration only, never for main: a window in Restricted Mode, and a window on a virtual folder.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const say = (what: string, value: unknown) => console.log(`EXPLORE ${process.env.LND_EXPLORE} ${what}: ${JSON.stringify(value)}`);

class Memory implements vscode.FileSystemProvider {
  private readonly changed = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  readonly onDidChangeFile = this.changed.event;
  watch(): vscode.Disposable {
    return new vscode.Disposable(() => undefined);
  }
  stat(uri: vscode.Uri): vscode.FileStat {
    if (uri.path === '/') {
      return { type: vscode.FileType.Directory, ctime: 0, mtime: 0, size: 0 };
    }
    if (uri.path === '/lines.txt') {
      return { type: vscode.FileType.File, ctime: 0, mtime: 0, size: 5 };
    }
    throw vscode.FileSystemError.FileNotFound(uri);
  }
  readDirectory(): [string, vscode.FileType][] {
    return [['lines.txt', vscode.FileType.File]];
  }
  createDirectory(): void {}
  readFile(uri: vscode.Uri): Uint8Array {
    if (uri.path === '/lines.txt') {
      return Buffer.from('a\nb\nc');
    }
    throw vscode.FileSystemError.FileNotFound(uri);
  }
  writeFile(): void {}
  delete(): void {}
  rename(): void {}
}

describe('EXPLORE special window', () => {
  it('draws', async () => {
    say('trusted', vscode.workspace.isTrusted);
    say('folders', (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.toString()));
    const extension = vscode.extensions.getExtension('ShortArrow.line-number-deco');
    say('extension found', !!extension);
    say('active before', extension?.isActive);
    await sleep(3000);
    say('active after 3 s', extension?.isActive);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { onDidPaint } = require('../../extension') as typeof import('../../extension');
    const paints: string[] = [];
    const subscription = onDidPaint((p) => paints.push(`${p.editor.document.uri.scheme}:${p.decorations.map((d) => d.renderOptions?.before?.contentText).join(',')}`));
    let registration: vscode.Disposable | undefined;
    try {
      registration = vscode.workspace.registerFileSystemProvider('lndmem', new Memory(), { isReadonly: true });
    } catch (error) {
      say('register threw', String(error));
    }
    try {
      const uri = process.env.LND_EXPLORE === 'virtual' ? vscode.Uri.parse('lndmem:/lines.txt') : undefined;
      const document = uri ? await vscode.workspace.openTextDocument(uri) : await vscode.workspace.openTextDocument({ content: 'a\nb\nc' });
      await vscode.window.showTextDocument(document);
    } catch (error) {
      say('open threw', String(error));
    }
    await sleep(2500);
    say('paints', [...new Set(paints)]);
    subscription.dispose();
    registration?.dispose();
  });
});
