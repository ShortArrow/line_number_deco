import * as assert from 'assert';
import { describe, it } from 'mocha';
import { colorTyped, isCssColor, notAColorMessage } from '../cssColor';

describe('Test what a color command takes as a color', () => {
  for (const text of ['#fff', '#FFF8', '#ff8800', '#ff880080', 'red', 'RebeccaPurple', 'transparent', 'rgb(255, 136, 0)', 'hsl(30 100% 50% / 0.5)', 'oklch(70% 0.2 60)']) {
    it(`Must take ${JSON.stringify(text)} as a css color`, () => {
      assert.strictEqual(isCssColor(text), true);
    });
  }

  for (const text of [
    'var(--vscode-editorLineNumber-foreground)',
    'var(--mine, #ff8800)',
    'Canvas',
    'linktext',
    'ButtonFace',
    'inherit',
    'unset',
    'rgb(100% 50% 0%)',
    'rgb(255 136 0 / 50%)',
    'hsl(30deg, 100%, 50%)',
    'hsl(0.5turn 100% 50%)',
    'hwb(none 20% 10%)',
    'lab(50% -20 30.5)',
    'rgb(var(--r), 0, 0)',
    'rgb(calc(100 + 20) 0 0)',
    'rgb(from red r g b)',
    'color(display-p3 1 0.5 0)',
    'color-mix(in srgb, red 40%, #00f)',
    'color-mix(in oklch longer hue, var(--a), rgb(0 0 255))',
    'light-dark(#fff, black)',
    'color(from red srgb r g b)',
    'color(from var(--a) display-p3 r calc(g * 0.5) b / 50%)',
    'rgb(from red r calc(g + 10) 0 / alpha)',
    'hsl(from #f80 h s 50%)',
    'lch(50% 30 120deg)',
    'oklch(from red l c 0.5turn)',
  ]) {
    it(`Must take ${JSON.stringify(text)} as a css color, as css does`, () => {
      assert.strictEqual(isCssColor(text), true);
    });
  }

  for (const text of [
    'rgb(banana)',
    'rgb(1, 2, banana)',
    'hsl(red, 100%, 50%)',
    'rgb(1 2 3',
    'rgb(1 2 3))',
    'color(banana)',
    'color(display-p3 a b c)',
    'color-mix(in srgb, banana, red)',
    'color-mix(red, blue)',
    'light-dark(banana, red)',
    'light-dark(red)',
    'var(banana)',
    'var()',
    'banana(1 2 3)',
    'rgb(from red banana apple pear)',
    'rgb(from red h s l)',
    'color(from red srgb banana g b)',
    'color(from red r g b)',
    'rgb(1deg 2 3)',
    'hsl(30 1deg 50%)',
    'lch(1deg 30 120)',
    'color(srgb 1deg 0 0)',
  ]) {
    it(`Must not take ${JSON.stringify(text)} as a css color: its shape is a function, its content is not a color`, () => {
      assert.strictEqual(isCssColor(text), false);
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
      '"banana" is not a color. Enter a css color: a hex color such as #ff8800, a name such as red, a function such as rgb(255, 136, 0), or a variable such as var(--name).'
    );
    assert.strictEqual(notAColorMessage('red', true), '"red" is not a color. Enter #rrggbb or #rrggbbaa.');
  });
});
