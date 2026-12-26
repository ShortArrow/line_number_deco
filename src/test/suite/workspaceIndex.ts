import { runFiles } from './index';

/** The tests that need a folder open: they write to Workspace settings. */
export function run(): Promise<void> {
	return runFiles('workspace/**/*.test.js');
}
