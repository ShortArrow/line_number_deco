import { runFiles } from './index';

/** The tests that need the window in Restricted Mode. */
export function run(): Promise<void> {
	return runFiles('restricted/**/*.test.js');
}
