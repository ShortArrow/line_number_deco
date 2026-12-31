import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import * as cp from 'child_process';
import { downloadAndUnzipVSCode, runTests } from '@vscode/test-electron';

/** How long the window in Restricted Mode may run before it is stopped as stuck. */
const restrictedModeLimitMs = 5 * 60 * 1000;

/**
 * Run tests in a window opened on a folder nobody trusted, which puts it in
 * Restricted Mode. runTests cannot open one: it always passes
 * --disable-workspace-trust. So VS Code is started here, with the arguments
 * runTests passes but that one, and with user settings that leave the folder
 * untrusted without asking, since the prompt would wait for a click nobody makes.
 * @param extensionDevelopmentPath the folder of the extension under test
 * @param extensionTestsPath the test runner the window loads
 * @param folder the folder the window opens
 */
async function runTestsInRestrictedMode(extensionDevelopmentPath: string, extensionTestsPath: string, folder: string): Promise<void> {
	const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'lnd-user-'));
	fs.mkdirSync(path.join(userData, 'User'));
	fs.writeFileSync(path.join(userData, 'User', 'settings.json'), JSON.stringify({ 'security.workspace.trust.startupPrompt': 'never' }));
	const executable = await downloadAndUnzipVSCode();
	const code = await new Promise<number | null>((resolve, reject) => {
		const child = cp.spawn(executable, [
			folder,
			'--user-data-dir', userData,
			'--extensions-dir', fs.mkdtempSync(path.join(os.tmpdir(), 'lnd-extensions-')),
			'--no-sandbox',
			'--disable-gpu-sandbox',
			'--disable-updates',
			'--skip-welcome',
			'--skip-release-notes',
			'--extensionTestsPath=' + extensionTestsPath,
			'--extensionDevelopmentPath=' + extensionDevelopmentPath,
		]);
		child.stdout.on('data', (data) => process.stdout.write(data));
		child.stderr.on('data', (data) => process.stderr.write(data));
		// Should a later VS Code ask about trust all the same, nobody answers.
		const limit = setTimeout(() => child.kill(), restrictedModeLimitMs);
		child.on('error', reject);
		child.on('exit', (exitCode) => {
			clearTimeout(limit);
			resolve(exitCode);
		});
	});
	if (code !== 0) {
		throw new Error(`The tests in Restricted Mode ended with code ${code}`);
	}
}

async function main() {
	try {
		// The folder containing the Extension Manifest package.json
		// Passed to `--extensionDevelopmentPath`
		const extensionDevelopmentPath = path.resolve(__dirname, '../../');

		// The path to test runner
		// Passed to --extensionTestsPath
		const extensionTestsPath = path.resolve(__dirname, './suite/index');

		// Download VS Code, unzip it and run the integration test
		let firstFailed = false;
		try {
			await runTests({ extensionDevelopmentPath, extensionTestsPath });
		} catch (err) {
			firstFailed = true;
			console.error('First window failed', err);
		}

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
		});

		// A third window on a virtual folder: one whose files exist in no
		// local directory. The test in that window serves the folder; the
		// scheme here is the one it registers.
		await runTests({
			extensionDevelopmentPath,
			extensionTestsPath: path.resolve(__dirname, './suite/virtualIndex'),
			launchArgs: ['--folder-uri', 'line-number-deco-test:/', '--disable-workspace-trust'],
		});

		// A fourth window, in Restricted Mode, on a folder holding one file.
		const untrusted = fs.mkdtempSync(path.join(os.tmpdir(), 'line-number-deco-untrusted-'));
		fs.writeFileSync(path.join(untrusted, 'lines.txt'), 'a\nb\nc');
		await runTestsInRestrictedMode(extensionDevelopmentPath, path.resolve(__dirname, './suite/restrictedIndex'), untrusted);
		if (firstFailed) {
			throw new Error('the first window failed');
		}
	} catch (err) {
		console.error('Failed to run tests', err);
		process.exit(1);
	}
}

main();
