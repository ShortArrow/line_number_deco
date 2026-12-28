import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import * as cp from 'child_process';
import { downloadAndUnzipVSCode, runTests } from '@vscode/test-electron';

async function main() {
	try {
		// The folder containing the Extension Manifest package.json
		// Passed to `--extensionDevelopmentPath`
		const extensionDevelopmentPath = path.resolve(__dirname, '../../');

		// The path to test runner
		// Passed to --extensionTestsPath
		const extensionTestsPath = path.resolve(__dirname, './suite/index');

		// Download VS Code, unzip it and run the integration test
		await runTests({ extensionDevelopmentPath, extensionTestsPath }).catch((error) => console.error('EXPLORE first window failed', error));

		// A second window with a folder open, for the tests that write to
		// Workspace settings: the first window opens none, and a write to the
		// workspace is refused there. The folder is new each run, so nothing a
		// test saved is left for the next; trust is not asked for, since the
		// prompt would wait for a click nobody makes.
		const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'line-number-deco-workspace-'));
		await runTests({
			extensionDevelopmentPath,
			extensionTestsPath: path.resolve(__dirname, './suite/workspaceIndex'),
			launchArgs: [folder, '--disable-workspace-trust'],
		}).catch((error) => console.error('EXPLORE folder window failed', error));

		const special = path.resolve(__dirname, './suite/specialIndex');
		const restrictedData = fs.mkdtempSync(path.join(os.tmpdir(), 'lnd-r-'));
		fs.mkdirSync(path.join(restrictedData, 'User'), { recursive: true });
		fs.writeFileSync(path.join(restrictedData, 'User', 'settings.json'), JSON.stringify({ 'security.workspace.trust.startupPrompt': 'never' }));
		const restrictedFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'lnd-rf-'));
		const executable = await downloadAndUnzipVSCode();
		await new Promise<void>((resolve) => {
			const child = cp.spawn(executable, [
				restrictedFolder, '--user-data-dir', restrictedData, '--extensions-dir', fs.mkdtempSync(path.join(os.tmpdir(), 'lnd-re-')),
				'--no-sandbox', '--disable-gpu-sandbox', '--disable-updates', '--skip-welcome', '--skip-release-notes',
				'--extensionTestsPath=' + special, '--extensionDevelopmentPath=' + extensionDevelopmentPath,
			], { env: { ...process.env, LND_EXPLORE: 'restricted' } });
			child.stdout.on('data', (d) => process.stdout.write(d));
			child.stderr.on('data', (d) => process.stderr.write(d));
			const timer = setTimeout(() => { console.error('EXPLORE restricted window timed out'); child.kill(); }, 120000);
			child.on('exit', (code) => { clearTimeout(timer); console.error('EXPLORE restricted window exit', code); resolve(); });
		});

		await runTests({
			extensionDevelopmentPath,
			extensionTestsPath: special,
			extensionTestsEnv: { LND_EXPLORE: 'virtual' },
			launchArgs: ['--folder-uri', 'lndmem:/', '--disable-workspace-trust'],
		}).catch((error) => console.error('EXPLORE virtual window failed', error));
	} catch (err) {
		console.error('Failed to run tests', err);
		process.exit(1);
	}
}

main();
