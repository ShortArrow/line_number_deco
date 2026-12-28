import { runFiles } from './index';

/** The tests that need the window opened on a virtual folder. */
export function run(): Promise<void> {
	return runFiles('virtual/**/*.test.js');
}
