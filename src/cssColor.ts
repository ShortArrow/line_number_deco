/**
 * What counts as a color when it is typed into a color command's box.
 *
 * A line number is painted with a css color, so everything css takes as one
 * counts: a hex color of any css length, a color name, a system color, a
 * css-wide keyword, a variable and a color function. A function is read as
 * far as its arguments, so `rgb(banana)` is no color although it has the
 * shape of one. Anything else is text the editor would be handed and could
 * not paint. The rainbow center is read by the extension itself, which
 * understands `#rrggbb` and `#rrggbbaa` only.
 *
 * The module imports nothing but the panel's hex rule, so it is tested
 * without VS Code.
 */

import { isHexColor } from "./hexColor";

const cssHexPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** The functions whose arguments are channels: numbers, percentages and angles. */
const channelFunctions = new Set(["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch"]);

/** The math and variable functions css takes where a number is expected. */
const valueFunctions = new Set(["var", "calc", "min", "max", "clamp", "env"]);

const channelPattern = /^(?:[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|deg|grad|rad|turn)?|none)$/i;

const variableNamePattern = /^--[^\s,()]+$/;

const colorSpacePattern = /^(?:--)?[a-z][a-z0-9-]*$/i;

const cssWideKeywords = new Set(["inherit", "initial", "unset", "revert", "revert-layer"]);

const cssSystemColors = new Set(
  (
    "accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field " +
    "fieldtext graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext " +
    "visitedtext activeborder activecaption appworkspace background buttonhighlight buttonshadow " +
    "captiontext inactiveborder inactivecaption inactivecaptiontext infobackground infotext menu menutext " +
    "scrollbar threeddarkshadow threedface threedhighlight threedlightshadow threedshadow window " +
    "windowframe windowtext"
  ).split(" ")
);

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

/**
 * The pieces of a function's arguments between separators that lie outside
 * every nested parenthesis, without the empty ones, or undefined when the
 * parentheses do not pair up.
 *
 * @param text the arguments, without the function's own parentheses
 * @param separators the characters that separate pieces
 */
function piecesOf(text: string, separators: string): string[] | undefined {
  const pieces: string[] = [];
  let depth = 0;
  let piece = "";
  for (const character of text) {
    if (character === "(") {
      depth += 1;
    } else if (character === ")") {
      depth -= 1;
      if (depth < 0) {
        return undefined;
      }
    }
    if (depth === 0 && separators.includes(character)) {
      pieces.push(piece);
      piece = "";
    } else {
      piece += character;
    }
  }
  if (depth !== 0) {
    return undefined;
  }
  pieces.push(piece);
  return pieces.map((each) => each.trim()).filter((each) => each !== "");
}

/** A function call taken apart, or undefined when the text is not one call with paired parentheses. */
function callOf(text: string): { name: string; pieces(separators: string): string[] } | undefined {
  const call = /^([a-z-]+)\((.*)\)$/is.exec(text);
  if (!call || piecesOf(call[2], "") === undefined) {
    return undefined;
  }
  return { name: call[1].toLowerCase(), pieces: (separators) => piecesOf(call[2], separators) ?? [] };
}

/** Whether css takes this text where a number is expected: a variable or a math function with content. */
function isValueFunction(text: string): boolean {
  const call = callOf(text);
  if (!call || !valueFunctions.has(call.name)) {
    return false;
  }
  const first = call.pieces(",")[0] ?? "";
  return call.name === "var" ? variableNamePattern.test(first) : first !== "";
}

/** Whether this text is one channel of a color function: a number, a percentage, an angle, `none`, or a value function. */
function isChannel(text: string): boolean {
  return channelPattern.test(text) || isValueFunction(text);
}

/**
 * Whether these are the arguments of a channel function: three channels and
 * perhaps an alpha, or a relative color, `from` a color with its channels
 * named after it.
 */
function areChannels(pieces: string[]): boolean {
  if (pieces[0]?.toLowerCase() === "from") {
    return pieces.length >= 5 && isCssColor(pieces[1]);
  }
  return (pieces.length === 3 || pieces.length === 4) && pieces.every(isChannel);
}

/** Whether this is one side of a `color-mix`: a color, with or without its share. */
function isMixed(text: string): boolean {
  const pieces = piecesOf(text, " ") ?? [];
  const colors = pieces.filter(isCssColor);
  return colors.length === 1 && pieces.length <= 2 && pieces.every((piece) => isCssColor(piece) || isChannel(piece));
}

/** Whether this text is a css color function whose arguments are what the function takes. */
function isColorFunction(text: string): boolean {
  const call = callOf(text);
  if (!call) {
    return false;
  }
  if (call.name === "var") {
    return isValueFunction(text);
  }
  if (channelFunctions.has(call.name)) {
    return areChannels(call.pieces(" ,/"));
  }
  if (call.name === "color") {
    const [space, ...channels] = call.pieces(" /");
    return space !== undefined && colorSpacePattern.test(space) && !channelPattern.test(space) && areChannels(channels);
  }
  if (call.name === "color-mix") {
    const [method, ...sides] = call.pieces(",");
    return /^in\s+\S/i.test(method ?? "") && sides.length === 2 && sides.every(isMixed);
  }
  if (call.name === "light-dark") {
    const sides = call.pieces(",");
    return sides.length === 2 && sides.every(isCssColor);
  }
  return false;
}

/**
 * Whether a line number can be painted with this text: a css hex color, a
 * color name, a system color, a css-wide keyword, a variable, or a color
 * function with the arguments it takes.
 */
export function isCssColor(text: string): boolean {
  const name = text.toLowerCase();
  return (
    cssHexPattern.test(text) ||
    cssColorNames.has(name) ||
    cssSystemColors.has(name) ||
    cssWideKeywords.has(name) ||
    isColorFunction(text)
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
    : "a css color: a hex color such as #ff8800, a name such as red, a function such as rgb(255, 136, 0), or a variable such as var(--name)";
  return `${JSON.stringify(answer.trim())} is not a color. Enter ${accepted}.`;
}
