import * as assert from 'assert';
import { describe, it } from 'mocha';
import { colorToStage, isHexColor, pickerColor } from '../hexColor';

describe('Test the hex field accepts what the native picker produces', () => {
  for (const value of ['#a1b2c3', '#A1B2C3', '#a1b2c3d4', '#000000', '#00000000']) {
    it(`Must accept ${value}`, () => {
      assert.strictEqual(isHexColor(value), true);
    });
  }

  for (const value of ['#abc', 'a1b2c3', '#a1b2c3d', '', '#a1b2c3d4e5', '#g1b2c3']) {
    it(`Must reject ${JSON.stringify(value)}`, () => {
      assert.strictEqual(isHexColor(value), false);
    });
  }
});

describe('Test the value a native color input can hold', () => {
  it('Must pass an opaque hex through unchanged', () => {
    assert.strictEqual(pickerColor('#A1b2C3'), '#A1b2C3');
  });

  it('Must show an alpha hex without its alpha', () => {
    assert.strictEqual(pickerColor('#a1b2c3d4'), '#a1b2c3');
  });

  it('Must fall back to black for an empty value or a css name', () => {
    assert.strictEqual(pickerColor(''), '#000000');
    assert.strictEqual(pickerColor('red'), '#000000');
  });
});

describe('Test the value a hex field stages for its row', () => {
  for (const value of ['red', '#ff00', '#', '# a1b2c3']) {
    it(`Must stage nothing for ${JSON.stringify(value)}`, () => {
      assert.strictEqual(colorToStage(value), undefined);
    });
  }

  for (const value of ['#A1B2C3', '#a1b2c3d4']) {
    it(`Must stage ${value} as typed`, () => {
      assert.strictEqual(colorToStage(value), value);
    });
  }

  it('Must stage a hex typed with spaces around it without the spaces', () => {
    assert.strictEqual(colorToStage('  #a1b2c3\t'), '#a1b2c3');
  });

  for (const value of ['', '   ']) {
    it(`Must stage the empty color, which leaves the theme color in force, for ${JSON.stringify(value)}`, () => {
      assert.strictEqual(colorToStage(value), '');
    });
  }
});
