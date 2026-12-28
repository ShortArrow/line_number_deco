import * as path from 'path';
import * as Mocha from 'mocha';
import { globSync } from 'glob';

/**
 * Run the test files under out/test that a pattern matches.
 * @param pattern a glob relative to out/test
 * @param ignore globs of files the pattern matches that this run leaves out
 */
export function runFiles(pattern: string, ignore?: string[]): Promise<void> {
	// Create the mocha test
	// Several tests poll the running editor for up to 5 s (a view resolving,
	// a setting reaching disk); mocha's 2 s default killed them first on the
	// slower macOS runners. The limit has to stay above every such budget.
	const mocha = new Mocha({
		ui: 'tdd',
		color: true,
		timeout: 20000
	});

	const testsRoot = path.resolve(__dirname, '..');

	return new Promise((c, e) => {
		const files = globSync(pattern, { cwd: testsRoot, ignore });

		// Add files to the test suite
		files.forEach(f => mocha.addFile(path.resolve(testsRoot, f)));

		try {
			// Run the mocha test
			mocha.run(failures => {
				if (failures > 0) {
					e(new Error(`${failures} tests failed.`));
				} else {
					c();
				}
			});
		} catch (err) {
			console.error(err);
			e(err);
		}
	});
}

/** Every test except those that need a folder open, trusted, virtual or untrusted, which run in their own windows. */
export function run(): Promise<void> {
	return runFiles('**/**.test.js', ['workspace/**', 'virtual/**', 'restricted/**']);
}
