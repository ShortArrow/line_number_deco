import * as assert from 'assert';
import { describe, it } from 'mocha';
import { colorTyped, isCssColor, notAColorMessage } from '../cssColor';

describe('Test what a color command takes as a color', () => {
  for (const text of ['#fff', '#FFF8', '#ff8800', '#ff880080', 'red', 'RebeccaPurple', 'transparent', 'rgb(255, 136, 0)', 'hsl(30 100% 50% / 0.5)', 'oklch(70% 0.2 60)']) {
    it(`Must take ${JSON.stringify(text)} as a css color`, () => {
      assert.strictEqual(isCssColor(text), true);
    });
  }

  for (const text of ['banana', '#12', '#12345', '#gggggg', 'ff8800', 'rgb', 'rgb()', 'red blue', '']) {
    it(`Must not take ${JSON.stringify(text)} as a css color`, () => {
      assert.strictEqual(isCssColor(text), false);
    });
  }

  it('Given spaces around a color, When it is typed, Then the color without the spaces is meant', () => {
    assert.strictEqual(colorTyped(' #00bb00 ', false), '#00bb00');
  });

  for (const answer of ['banana', '#12', '   ']) {
    it(`Given ${JSON.stringify(answer)}, When it is typed, Then no color is meant`, () => {
      assert.strictEqual(colorTyped(answer, false), undefined);
    });
  }

  for (const answer of ['red', '#fff', 'rgb(0, 0, 255)']) {
    it(`Given ${JSON.stringify(answer)}, When it is typed for the rainbow center, Then no color is meant, as the center takes #rrggbb or #rrggbbaa only`, () => {
      assert.strictEqual(colorTyped(answer, true), undefined);
      assert.strictEqual(colorTyped(answer, false), answer);
    });
  }

  for (const answer of ['#0000ff', '#0000ff80']) {
    it(`Given ${JSON.stringify(answer)}, When it is typed for the rainbow center, Then that color is meant`, () => {
      assert.strictEqual(colorTyped(answer, true), answer);
    });
  }

  it('Must name the text and what is taken in its place', () => {
    assert.strictEqual(
      notAColorMessage(' banana ', false),
      '"banana" is not a color. Enter a hex color such as #ff8800, a css color name such as red, or a css color function such as rgb(255, 136, 0).'
    );
    assert.strictEqual(notAColorMessage('red', true), '"red" is not a color. Enter #rrggbb or #rrggbbaa.');
  });
});
