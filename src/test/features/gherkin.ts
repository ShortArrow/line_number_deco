/** What a step does in its scenario: set the scene, act, or expect. */
export type StepKind = 'Given' | 'When' | 'Then';

export interface Step {
  kind: StepKind;
  text: string;
  /** The line of the feature file the step is on, counted from 1. */
  line: number;
}

export interface Scenario {
  name: string;
  line: number;
  steps: Step[];
}

export interface Feature {
  name: string;
  scenarios: Scenario[];
}

const UNSUPPORTED = /^(Background:|Scenario Outline:|Scenario Template:|Examples:|Scenarios:|Example:|Rule:|@\S*|"""|```|\|)/;
const STEP = /^(Given|When|Then|And|But)\s+(.+)$/;

/**
 * A feature file as its scenarios and steps.
 *
 * The reader takes a `Feature:` line, free text under it, `Scenario:` lines,
 * steps that begin with Given, When, Then, And or But, blank lines and lines
 * that begin with `#`. It refuses by its line a background, an outline, examples,
 * a rule, a tag, a doc string and a data table, and any line of a scenario that
 * is not a step. The free text may not begin with a step word or with
 * `Scenario` and a colon in another spelling: such a line is refused, so that a
 * scenario with a miswritten heading is not passed over as free text.
 *
 * @throws with the line, when the text is outside that subset, does not begin with a feature, has no scenario,
 *   has a scenario with no Then, or has two scenarios of one name.
 */
export function parseFeature(text: string): Feature {
  let name: string | undefined;
  let featureLine = 1;
  const scenarios: Scenario[] = [];
  const refuse = (line: number, why: string): never => {
    throw new Error(`line ${line}: ${why}`);
  };
  const close = (scenario: Scenario | undefined) => {
    if (scenario && !scenario.steps.some((step) => step.kind === 'Then')) {
      refuse(scenario.line, `the scenario "${scenario.name}" has no Then`);
    }
  };

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    const content = raw.trim();
    if (content === '' || content.startsWith('#')) {
      return;
    }
    if (name === undefined) {
      const feature = /^Feature:\s*(.+)$/.exec(content);
      name = feature ? feature[1] : refuse(line, 'a feature file begins with "Feature:"');
      featureLine = line;
      return;
    }
    const unsupported = UNSUPPORTED.exec(content);
    if (unsupported) {
      refuse(line, `"${unsupported[1]}" is not a part of Gherkin this reader takes`);
    }
    const current = scenarios[scenarios.length - 1];
    const heading = /^Scenario:\s*(.+)$/.exec(content);
    if (heading) {
      close(current);
      if (scenarios.some((scenario) => scenario.name === heading[1])) {
        refuse(line, `the scenario "${heading[1]}" is already in this feature`);
      }
      scenarios.push({ name: heading[1], line, steps: [] });
      return;
    }
    const step = STEP.exec(content);
    if (/^scenario\s*:/i.test(content) || (!current && step)) {
      return refuse(line, `"${content}" is neither a scenario heading nor a step of a scenario`);
    }
    if (!current) {
      return;
    }
    if (!step) {
      return refuse(line, `"${content}" is not a step`);
    }
    const [, word, stepText] = step;
    const before = current.steps[current.steps.length - 1];
    const kind = word === 'And' || word === 'But' ? before?.kind ?? refuse(line, `"${word}" has no step before it`) : (word as StepKind);
    current.steps.push({ kind, text: stepText, line });
  });

  if (name === undefined) {
    return refuse(1, 'a feature file begins with "Feature:"');
  }
  if (scenarios.length === 0) {
    return refuse(featureLine, 'the feature has no scenario');
  }
  close(scenarios[scenarios.length - 1]);
  return { name, scenarios };
}
