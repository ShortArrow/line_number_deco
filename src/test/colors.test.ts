import * as assert from 'assert';
import { describe,it } from 'mocha';
import { colorCodeFromHsl, contrastRatio, hslFromRgb, relativeLuminance, rgbFromColorCode, shiftHue, withMinimumContrast } from '../colors';

describe('Test make color code from hsl value', () => {
    const testCases = [
        { input: { h: 0, s: 1, l: 0.5 }, expected: "#ff0000" },
        { input: { h: 60, s: 1, l: 0.5 }, expected: "#ffff00" },
        { input: { h: 120, s: 1, l: 0.5 }, expected: "#00ff00" },
        { input: { h: 180, s: 1, l: 0.5 }, expected: "#00ffff" },
        { input: { h: 240, s: 1, l: 0.5 }, expected: "#0000ff" },
        { input: { h: 300, s: 1, l: 0.5 }, expected: "#ff00ff" },
        { input: { h: 360, s: 1, l: 0.5 }, expected: "#ff0000" },
        { input: { h: 0, s: 0, l: 1 }, expected: "#ffffff" },
        { input: { h: 0, s: 0, l: 0 }, expected: "#000000" },
        { input: { h: 0, s: 0, l: 0.5 }, expected: "#808080" },
		{ input: { h: 1, s: 1, l: 1 }, expected: "#ffffff" },
    ];
    testCases.forEach(({ input, expected }) => {
		it(`Must become ${JSON.stringify(input)} to ${expected}`, () => {
			assert.strictEqual(colorCodeFromHsl(input.h,input.s,input.l), expected);
		});
    });	
});

describe('Test make color code from hsl value with shift', () => {
  [
    { input: {color: '#ff0000', row: -4},actual: '#8000ff'},
    { input: {color: '#ff0000', row: -3},actual: '#df00ff'},
    { input: {color: '#ff0000', row: -2},actual: '#ff00bf'},
    { input: {color: '#ff0000', row: -1},actual: '#ff0060'},
    { input: {color: '#ff0000', row: 0},actual: '#ff0000'},
    { input: {color: '#ff0000', row: 1},actual: '#ff6000'},
    { input: {color: '#ff0000', row: 2},actual: '#ffbf00'},
    { input: {color: '#ff0000', row: 3},actual: '#dfff00'},
    { input: {color: '#ff0000', row: 4},actual: '#80ff00'},
    { input: {color: '#ff0000', row: 5},actual: '#20ff00'},
    { input: {color: '#ff0000', row: 6},actual: '#00ff40'},
    { input: {color: '#ff0000', row: 7},actual: '#00ff9f'},
    { input: {color: '#ff0000', row: 8},actual: '#00ffff'},
    { input: {color: '#ff0000', row: 9},actual: '#009fff'},
    { input: {color: '#ff0000', row: 10},actual: '#0040ff'},
    { input: {color: '#ff0000', row: 11},actual: '#2000ff'},
  ].forEach(({ input, actual }) => {
    it(`Must become ${JSON.stringify(input)} to ${actual}`, () => {
        assert.equal(shiftHue(input.color, input.row), actual);
    });
  });
});
   
describe('Test read a color code as red, green and blue', () => {
  it('Must read each pair of hex digits as one channel', () => {
    assert.deepStrictEqual(rgbFromColorCode('#123456'), [0x12, 0x34, 0x56]);
  });

  it('Must leave the alpha pair of an eight digit code out', () => {
    assert.deepStrictEqual(rgbFromColorCode('#12345678'), [0x12, 0x34, 0x56]);
  });
});

describe('Test read hue, saturation and lightness from red, green and blue', () => {
  [
    { rgb: [255, 0, 0], hsl: [0, 1, 0.5] },
    { rgb: [255, 4, 0], hsl: [240 / 255, 1, 0.5] },
    { rgb: [255, 255, 0], hsl: [60, 1, 0.5] },
    { rgb: [0, 255, 0], hsl: [120, 1, 0.5] },
    { rgb: [0, 255, 255], hsl: [180, 1, 0.5] },
    { rgb: [0, 0, 255], hsl: [240, 1, 0.5] },
    { rgb: [255, 0, 255], hsl: [300, 1, 0.5] },
    { rgb: [102, 153, 51], hsl: [90, 0.5, 0.4] },
    { rgb: [51, 102, 153], hsl: [210, 0.5, 0.4] },
    { rgb: [153, 51, 102], hsl: [330, 0.5, 0.4] },
    { rgb: [204, 153, 153], hsl: [0, 1 / 3, 0.7] },
  ].forEach(({ rgb, hsl }) => {
    it(`Must read ${JSON.stringify(rgb)} as ${JSON.stringify(hsl)}`, () => {
      const actual = hslFromRgb(rgb[0], rgb[1], rgb[2]);
      actual.forEach((value, index) => {
        assert.ok(Math.abs(value - hsl[index]) < 1e-9, `${JSON.stringify(actual)}`);
      });
    });
  });
});

describe('Test shift the hue from other colors and past a full turn', () => {
  [
    { input: { color: '#00ff00', row: 4 }, expected: '#0080ff' },
    { input: { color: '#336699', row: 4 }, expected: '#993399' },
    { input: { color: '#0000ff', row: 8 }, expected: '#ffff00' },
    { input: { color: '#ff0000', row: 16 }, expected: '#ff0000' },
    { input: { color: '#ff0000', row: -16 }, expected: '#ff0000' },
    { input: { color: '#00ff00', row: 20 }, expected: '#0080ff' },
  ].forEach(({ input, expected }) => {
    it(`Must become ${JSON.stringify(input)} to ${expected}`, () => {
      assert.strictEqual(shiftHue(input.color, input.row), expected);
    });
  });
});

describe('Test measure luminance and contrast', () => {
  [
    { color: '#000000', luminance: 0 },
    { color: '#ffffff', luminance: 1 },
    { color: '#ff0000', luminance: 0.2126 },
    { color: '#00ff00', luminance: 0.7152 },
    { color: '#0000ff', luminance: 0.0722 },
    { color: '#0a0a0a', luminance: 10 / 255 / 12.92 },
    { color: '#808080', luminance: Math.pow((128 / 255 + 0.055) / 1.055, 2.4) },
  ].forEach(({ color, luminance }) => {
    it(`Must measure the luminance of ${color} as ${luminance.toFixed(4)}`, () => {
      assert.ok(Math.abs(relativeLuminance(color) - luminance) < 1e-9, `${relativeLuminance(color)}`);
    });
  });

  it('Must measure black against white as 21:1, whichever comes first', () => {
    assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 1e-9);
    assert.ok(Math.abs(contrastRatio('#ffffff', '#000000') - 21) < 1e-9);
  });

  it('Must put #767676 on white above 4.5:1 and #777777 below it', () => {
    assert.ok(Math.abs(contrastRatio('#767676', '#ffffff') - 4.5422) < 1e-4);
    assert.ok(Math.abs(contrastRatio('#777777', '#ffffff') - 4.4781) < 1e-4);
  });
});

describe('Test where the readable color lands', () => {
  it('Must lighten blue on a dark background just enough, keeping its hue', () => {
    assert.strictEqual(withMinimumContrast('#0000ff', '#1e1e1e', 4.5), '#7474ff');
  });

  it('Must darken yellow on white to the first olive that reaches the ratio', () => {
    assert.strictEqual(withMinimumContrast('#ffff00', '#ffffff', 4.5), '#7a7a00');
  });
});

describe('Test keep a color readable against a background', () => {
  const hueOf = (color: string) => hslFromRgb(...(rgbFromColorCode(color) as [number, number, number]))[0];

  it('Must leave a color that already reaches the ratio untouched', () => {
    assert.strictEqual(withMinimumContrast('#0000ff', '#ffffff', 4.5), '#0000ff');
  });

  it('Must darken yellow on white just enough, keeping its hue', () => {
    const adjusted = withMinimumContrast('#ffff00', '#ffffff', 4.5);
    const ratio = contrastRatio(adjusted, '#ffffff');
    assert.ok(ratio >= 4.5 && ratio < 4.8, `${adjusted} is ${ratio.toFixed(2)}:1`);
    assert.ok(Math.abs(hueOf(adjusted) - 60) < 2, `${adjusted} has hue ${hueOf(adjusted)}`);
  });

  it('Must lighten blue on a dark background rather than darken it', () => {
    const adjusted = withMinimumContrast('#0000ff', '#1e1e1e', 4.5);
    assert.ok(contrastRatio(adjusted, '#1e1e1e') >= 4.5, `${adjusted}`);
    assert.ok(relativeLuminance(adjusted) > relativeLuminance('#0000ff'), `${adjusted} is not lighter`);
  });

  for (const background of ['#ffffff', '#1e1e1e', '#000000']) {
    it(`Must bring every step of the default rainbow to 4.5:1 on ${background}`, () => {
      for (let step = 0; step < 16; step++) {
        const adjusted = withMinimumContrast(shiftHue('#0000ff', step), background, 4.5);
        const ratio = contrastRatio(adjusted, background);
        assert.ok(ratio >= 4.5, `step ${step}: ${adjusted} is ${ratio.toFixed(2)}:1`);
      }
    });
  }
});

describe('Test a color that has no hue', () => {
  for (const [name, color, lightness] of [['black', '#000000', 0], ['white', '#ffffff', 1]] as const) {
    it(`Must read ${name} as hue 0 and saturation 0`, () => {
      const [r, g, b] = rgbFromColorCode(color);
      assert.deepStrictEqual(hslFromRgb(r, g, b), [0, 0, lightness]);
    });
  }

  for (const color of ['#000000', '#808080', '#ffffff']) {
    it(`Must leave ${color} as it is at every step of the rainbow`, () => {
      for (let step = -4; step < 12; step++) {
        assert.strictEqual(shiftHue(color, step), color);
      }
    });
  }

  it('Must darken a light gray on white to a gray that reaches the ratio', () => {
    const adjusted = withMinimumContrast('#cccccc', '#ffffff', 4.5);
    const [r, g, b] = rgbFromColorCode(adjusted);
    assert.ok(r === g && g === b, `${adjusted} is not a gray`);
    assert.ok(contrastRatio(adjusted, '#ffffff') >= 4.5, `${adjusted}`);
  });

  it('Must end at white on a dark background when no lightness reaches the ratio', () => {
    assert.strictEqual(withMinimumContrast('#0000ff', '#1e1e1e', 21), '#ffffff');
  });

  it('Must end at black on a light background when no lightness reaches the ratio', () => {
    assert.strictEqual(withMinimumContrast('#ffff00', '#f0f0f0', 21), '#000000');
  });
});
