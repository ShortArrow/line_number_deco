import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { runTests } from '@vscode/test-electron';

async function main() {
	try {
		// The folder containing the Extension Manifest package.json
		// Passed to `--extensionDevelopmentPath`
		const extensionDevelopmentPath = path.resolve(__dirname, '../../');

		// The path to test runner
		// Passed to --extensionTestsPath
		const extensionTestsPath = path.resolve(__dirname, './suite/index');

		// Download VS Code, unzip it and run the integration test
		await runTests({ extensionDevelopmentPath, extensionTestsPath }).catch((error) => console.error('first window failed', error));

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
	} catch (err) {
		console.error('Failed to run tests', err);
		process.exit(1);
	}
}

main();
