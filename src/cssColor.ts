/**
 * What counts as a color when it is typed into a color command's box.
 *
 * A line number is painted with a css color, so a hex color of any css length,
 * a css color name and a css color function all count; anything else is text
 * the editor would be handed and could not paint. The rainbow center is read
 * by the extension itself, which understands `#rrggbb` and `#rrggbbaa` only.
 *
 * The module imports nothing but the panel's hex rule, so it is tested
 * without VS Code.
 */

import { isHexColor } from "./hexColor";

const cssHexPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const cssFunctionPattern =
  /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(.+\)$/i;

const cssColorNames = new Set(
  (
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown " +
    "burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan " +
    "darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid " +
    "darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet " +
    "deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro " +
    "ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
    "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow " +
    "lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray " +
    "lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine " +
    "mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise " +
    "mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab " +
    "orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru " +
    "pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
    "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan " +
    "teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen transparent currentcolor"
  ).split(" ")
);

/** Whether a line number can be painted with this text: a css hex color, color name or color function. */
export function isCssColor(text: string): boolean {
  return (
    cssHexPattern.test(text) ||
    cssColorNames.has(text.toLowerCase()) ||
    cssFunctionPattern.test(text)
  );
}

/**
 * The color an answer to a color command's box stands for, or undefined when
 * the answer is no color for that setting. Spaces around the answer are not
 * part of it.
 *
 * @param answer what was typed into the box
 * @param forRainbowCenter whether the setting is the rainbow center, which takes `#rrggbb` or `#rrggbbaa` only
 */
export function colorTyped(answer: string, forRainbowCenter: boolean): string | undefined {
  const typed = answer.trim();
  const accepted = forRainbowCenter ? isHexColor(typed) : isCssColor(typed);
  return accepted ? typed : undefined;
}

/**
 * What the box tells the reader about an answer that is no color, in the
 * words of the setting it is for.
 *
 * @param answer what was typed into the box
 * @param forRainbowCenter whether the setting is the rainbow center
 */
export function notAColorMessage(answer: string, forRainbowCenter: boolean): string {
  const accepted = forRainbowCenter
    ? "#rrggbb or #rrggbbaa"
    : "a hex color such as #ff8800, a css color name such as red, or a css color function such as rgb(255, 136, 0)";
  return `${JSON.stringify(answer.trim())} is not a color. Enter ${accepted}.`;
}
