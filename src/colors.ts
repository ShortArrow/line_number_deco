/**
 * shift hue of color code
 * @param colorCode color code (e.g. #ffffff)
 * @param shift steps around the hue circle, 16 to a full turn; any number, and a negative one turns the other way
 * @returns shifted color code (e.g. #ffffff)
 */
export function shiftHue(colorCode: string, shift: number) {
  const [r, g, b] = rgbFromColorCode(colorCode);
  const [h, s, l] = hslFromRgb(r, g, b);
  const huePerStep = 360 / 16;
  const hue = (((h + shift * huePerStep) % 360) + 360) % 360;
  return colorCodeFromHsl(hue, s, l);
}

/**
 * get rgb value from color code
 * @param colorCode color code (e.g. #ffffff)
 * @returns RGB value array [r, g, b]
 */
export function rgbFromColorCode(colorCode: string): number[] {
  const hex = colorCode.slice(1);
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return [r, g, b];
}

/**
 * RGB value to HSL value conversion helper function
 * @param r red component (0～255)
 * @param g green component (0～255)
 * @param b blue component (0～255)
 * @returns HSL value array [h, s, l]
 */
export function hslFromRgb(r: number, g: number, b: number): number[] {
  const min = Math.min(r, g, b) / 255;
  const max = Math.max(r, g, b) / 255;
  const delta = max - min;

  let h, s, l;

  if (delta === 0) {
    h = 0;
  } else if (max === r / 255) {
    h = 60 * ((g / 255 - b / 255) / delta);
  } else if (max === g / 255) {
    h = 60 * ((b / 255 - r / 255) / delta + 2);
  } else {
    h = 60 * ((r / 255 - g / 255) / delta + 4);
  }

  if (h < 0) {
    h += 360;
  }

  l = (max + min) / 2;

  if (delta === 0) {
    s = 0;
  } else {
    s = delta / (1 - Math.abs(2 * l - 1));
  }

  return [h, s, l];
}

/**
 * Hsl to #?????? formatted string translation helper function
 * @param h hue in degrees (0 to 360)
 * @param s saturation (0 to 1)
 * @param l lightness (0 to 1)
 * @returns #?????? formatted string
 */
export function colorCodeFromHsl(h: number, s: number, l: number): string {
  const [r, g, b] = rgbFromHsl(h, s, l);
  return rgbToColorCode(r, g, b);
}

/**
 * Hsl to rgb translation helper function
 * @param h hue in degrees (0 to 360)
 * @param s saturation (0 to 1)
 * @param l lightness (0 to 1)
 * @returns RGB value array [r, g, b], each 0 to 255
 */
export function rgbFromHsl(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] =
    hp < 1
      ? [c, x, 0]
      : hp < 2
      ? [x, c, 0]
      : hp < 3
      ? [0, c, x]
      : hp < 4
      ? [0, x, c]
      : hp < 5
      ? [x, 0, c]
      : [c, 0, x];
  const m = l - 0.5 * c;
  const [r, g, b] = [r1 + m, g1 + m, b1 + m];
  return [Math.round(255 * r), Math.round(255 * g), Math.round(255 * b)];
}

/**
 * rgb to #?????? formatted string translation helper function
 * @param r red component (0～255)
 * @param g green component (0～255)
 * @param b blue component (0～255)
 * @returns #?????? formatted string
 */
export function rgbToColorCode(r: number, g: number, b: number): string {
  return "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");
}


/** WCAG 2 relative luminance of a #rrggbb color, from 0 for black to 1 for white. */
export function relativeLuminance(colorCode: string): number {
  const [r, g, b] = rgbFromColorCode(colorCode).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two #rrggbb colors, from 1 to 21. */
export function contrastRatio(first: string, second: string): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a
  );
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * The color moved in lightness just far enough to reach a contrast ratio
 * against a background, with its hue and saturation kept.
 *
 * A color that already reaches the ratio comes back unchanged. Otherwise the
 * lightness moves toward whichever of black and white stands further from the
 * background, so a light theme darkens and a dark theme lightens, and a
 * bisection narrows it to about the least move that reaches the ratio.
 *
 * @param colorCode the color to keep readable (e.g. #ffff00)
 * @param background the color it is read against (e.g. #ffffff)
 * @param ratio the contrast ratio to reach, from 1 to 21
 */
export function withMinimumContrast(colorCode: string, background: string, ratio: number): string {
  if (contrastRatio(colorCode, background) >= ratio) {
    return colorCode;
  }
  const [r, g, b] = rgbFromColorCode(colorCode);
  const [h, s, l] = hslFromRgb(r, g, b);
  const toward = contrastRatio("#ffffff", background) >= contrastRatio("#000000", background) ? 1 : 0;
  let short = l;
  let reached = toward;
  for (let step = 0; step < 24; step++) {
    const middle = (short + reached) / 2;
    if (contrastRatio(colorCodeFromHsl(h, s, middle), background) >= ratio) {
      reached = middle;
    } else {
      short = middle;
    }
  }
  return colorCodeFromHsl(h, s, reached);
}
