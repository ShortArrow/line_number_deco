/** One breath of the diagnostic pulse: about two-thirds of a flash per second, far below WCAG 2.3.1's three. */
export const PULSE_PERIOD_MS = 1600;

/** How far a breath dims the number at its lowest, kept high enough to read. */
const DIMMEST_OPACITY = 0.55;

/**
 * The opacity a pulsing line number has at a moment of its breath.
 *
 * A cosine, so the number eases in and out of its dimmest point instead of
 * stepping, starting and ending each period fully opaque. It is rounded to
 * hundredths, so successive frames repeat the styles they have drawn before.
 *
 * @param elapsedMs time since the pulse started
 */
export function pulseOpacity(elapsedMs: number): number {
  const phase = (2 * Math.PI * elapsedMs) / PULSE_PERIOD_MS;
  const opacity = DIMMEST_OPACITY + ((1 - DIMMEST_OPACITY) * (1 + Math.cos(phase))) / 2;
  return Math.round(opacity * 100) / 100;
}

/**
 * Whether diagnostic line numbers pulse.
 *
 * `workbench.reduceMotion` set to "on" stops the pulse. Its default, "auto",
 * follows the operating system, which no extension API exposes, so it is read
 * as allowing motion; the pulse is off unless the user turned it on.
 *
 * @param enabled the `pulseDiagnostics` setting
 * @param reduceMotion the `workbench.reduceMotion` setting: "on", "off" or "auto"
 */
export function isPulseActive(enabled: boolean, reduceMotion: string): boolean {
  return enabled && reduceMotion !== "on";
}

/**
 * How an editor's line numbers get painted: the extension reads diagnostics
 * and hands decorations to VS Code, a test counts what was asked for.
 */
export interface EditorPainter<E, M> {
  /** Read the diagnostic marks the editor's document carries now. */
  readMarks(editor: E): M;
  /** Draw the editor's line numbers from marks that were just read. */
  draw(editor: E, marks: M): void;
}

/** Redraw one editor from the marks it carries now. */
export function paintEditor<E, M>(editor: E, painter: EditorPainter<E, M>) {
  painter.draw(editor, painter.readMarks(editor));
}

/**
 * Advance the pulse in the editors that have something to pulse.
 *
 * Each editor's marks are read once: the read that finds an editor has
 * something to pulse is the one it is drawn from.
 */
export function paintPulsingEditors<E, M extends { size: number }>(
  editors: readonly E[],
  painter: EditorPainter<E, M>
) {
  for (const editor of editors) {
    const marks = painter.readMarks(editor);
    if (marks.size > 0) {
      painter.draw(editor, marks);
    }
  }
}
