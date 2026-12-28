import { runFiles } from './index';

/** Exploration only: the tests of a window in Restricted Mode or on a virtual folder. */
export function run(): Promise<void> {
	return runFiles('special/**/*.test.js');
}
