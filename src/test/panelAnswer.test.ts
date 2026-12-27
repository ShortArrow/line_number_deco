import * as assert from 'assert';
import { describe, it } from 'mocha';
import { isAnswered } from '../panel';

describe('Test which panel messages are answered with a state message', () => {
  for (const type of ['apply', 'applyToggle', 'applyAll', 'resetRow', 'resetAll', 'ready']) {
    it(`Must answer ${type}, whether or not its handler asked for a state`, () => {
      assert.strictEqual(isAnswered({ type, key: 'foreground', scope: 'user' }, false), true);
      assert.strictEqual(isAnswered({ type, key: 'foreground', scope: 'user' }, true), true);
    });
  }

  for (const type of ['preview', 'previewToggle']) {
    it(`Must leave ${type} unanswered while its handler asks for no state`, () => {
      assert.strictEqual(isAnswered({ type, key: 'foreground', value: '#123456' }, false), false);
    });

    it(`Must answer ${type} once its handler asks for a state, as a select preview's does`, () => {
      assert.strictEqual(isAnswered({ type, key: 'editor.lineNumbers', value: 'relative' }, true), true);
    });
  }

  it('Must answer a message that is not an object', () => {
    assert.strictEqual(isAnswered(undefined, false), true);
    assert.strictEqual(isAnswered('preview', false), true);
  });
});
