import * as assert from 'assert';
import { describe, it } from 'mocha';
import { parseFeature } from './features/gherkin';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { given, runScenario, StepDefinition, testsOfFeature, then, when } from './features/steps';

const feature = (...lines: string[]) => lines.join('\n');
const scenarioOf = (...steps: string[]) => parseFeature(feature('Feature: F', 'Scenario: S', ...steps)).scenarios[0];

describe('Test the reader of feature files', () => {
  it('Must return the feature name and include a line number for each scenario and each step', () => {
    const parsed = parseFeature(
      feature(
        'Feature: Switch commands',
        '  Free text about the feature.',
        '',
        '  # a comment',
        '  Scenario: Turning a switch on',
        '    Given nothing is saved',
        '    When the command runs',
        '    Then the switch is on',
        '',
        '  Scenario: Turning a switch off',
        '    Then the switch is off'
      )
    );
    assert.deepStrictEqual(parsed, {
      name: 'Switch commands',
      scenarios: [
        {
          name: 'Turning a switch on',
          line: 5,
          steps: [
            { kind: 'Given', text: 'nothing is saved', line: 6 },
            { kind: 'When', text: 'the command runs', line: 7 },
            { kind: 'Then', text: 'the switch is on', line: 8 },
          ],
        },
        { name: 'Turning a switch off', line: 10, steps: [{ kind: 'Then', text: 'the switch is off', line: 11 }] },
      ],
    });
  });

  it('Must treat And and But as the same kind of step as the preceding Given, When or Then, even through a chain of steps', () => {
    const steps = scenarioOf('Given a', 'And b', 'But c', 'When d', 'And e', 'Then f', 'But g', 'And h').steps;
    assert.deepStrictEqual(
      steps.map((step) => `${step.kind} ${step.text}`),
      ['Given a', 'Given b', 'Given c', 'When d', 'When e', 'Then f', 'Then g', 'Then h']
    );
  });

  it('Must skip blank lines and lines beginning with # and, if the first remaining line does not start with "Feature:", refuse the file and report that line number', () => {
    assert.throws(() => parseFeature(feature('', '# a comment', 'Scenario: S', 'Given a', 'Then b')), /^Error: line 3: a feature file begins with "Feature:"$/);
  });

  it('Must refuse a feature with no scenarios', () => {
    assert.throws(() => parseFeature(feature('', 'Feature: F', 'Only text.')), /^Error: line 2: the feature has no scenario$/);
  });

  it('Must refuse a line of text where a scenario expects a step and quote the line with its line number', () => {
    assert.throws(
      () => parseFeature(feature('Feature: F', 'Scenario: S', 'Given a', 'the switch is on', 'Then b')),
      /^Error: line 4: "the switch is on" is not a step$/
    );
  });

  it('Must refuse And or But when it has no preceding step in the scenario and report its line number', () => {
    assert.throws(() => scenarioOf('And a', 'Then b'), /^Error: line 3: "And" has no step before it$/);
    assert.throws(() => scenarioOf('But a', 'Then b'), /^Error: line 3: "But" has no step before it$/);
  });

  it('Must refuse a scenario with no Then and report the scenario name and line number', () => {
    assert.throws(
      () => parseFeature(feature('Feature: F', 'Scenario: S', 'Given a', 'When b', 'Scenario: T', 'Then c')),
      /^Error: line 2: the scenario "S" has no Then$/
    );
    assert.throws(() => scenarioOf('Given a', 'When b'), /^Error: line 2: the scenario "S" has no Then$/);
  });

  it('Must refuse a repeated scenario name in the same feature and report the line number of its second occurrence', () => {
    assert.throws(
      () => parseFeature(feature('Feature: F', 'Scenario: S', 'Then a', 'Scenario: S', 'Then b')),
      /^Error: line 4: the scenario "S" is already in this feature$/
    );
  });

  it('Must refuse Background, Scenario Outline, Examples, Rule, tags, doc strings and data tables even where description text is allowed below the feature line, and report the offending line number', () => {
    const unsupported = ['Background:', 'Scenario Outline: O', 'Examples:', 'Rule: R', '@slow', '"""', '| a | b |'];
    for (const line of unsupported) {
      const part = line === '| a | b |' ? '|' : line.replace(/(:).*$/, '$1');
      const refused = (error: Error) => error.message === `line 3: "${part}" is not a part of Gherkin this reader takes`;
      assert.throws(() => parseFeature(feature('Feature: F', 'Free text.', line, 'Given a', 'Scenario: S', 'Then b')), refused, `${line} under the feature`);
      assert.throws(() => parseFeature(feature('Feature: F', 'Scenario: S', line, 'Then b')), refused, `${line} in a scenario`);
    }
  });

  it('Must allow description text before the first scenario but refuse a malformed scenario heading or a step there and quote the line with its line number', () => {
    const lost = ['Scenario:', 'scenario: lower case', 'Scenario : spaced', 'Given a step with no scenario'];
    for (const line of lost) {
      assert.throws(
        () => parseFeature(feature('Feature: F', 'Free text.', line, 'Then a', 'Scenario: S', 'Then b')),
        (error: Error) => error.message === `line 3: "${line}" is neither a scenario heading nor a step of a scenario`,
        line
      );
    }
  });
});

describe('Test the runner of scenarios', () => {
  const calls = (log: string[]): StepDefinition<string[]>[] => [
    given(/the number (\d+) and "([^"]*)"/, (world, number, text) => void world.push(`given ${number} ${text}`)),
    when(/the command runs/, async (world) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      world.push('when');
    }),
    then(/it holds (true|false)/, (world, value) => void world.push(`then ${value}`)),
    then(/it holds .*/, () => void log.push('a second definition ran')),
    then(/it fails/, () => assert.strictEqual(1, 2, 'one is not two')),
  ];

  it('Must process steps in the order they are written, calling the matching definition once for each step with the values its pattern captured for that step', async () => {
    const world: string[] = [];
    const steps = ['Given the number 42 and "a b"', 'And the number 7 and ""', 'When the command runs', 'Then it holds nothing at all'];
    await runScenario(scenarioOf(...steps), calls(world), world, 'f.feature');
    assert.deepStrictEqual(world, ['given 42 a b', 'given 7 ', 'when', 'a second definition ran']);
  });

  it('Must fail the scenario when no definition matches a step and report the step text and line number', async () => {
    const world: string[] = [];
    await assert.rejects(
      runScenario(scenarioOf('Given the number 1 and "a"', 'When the command walks', 'Then it holds nothing at all'), calls(world), world, 'f.feature'),
      /^Error: f\.feature:4: When the command walks\nno step definition matches this step$/
    );
    assert.deepStrictEqual(world, [], 'a step ran although the scenario could not be run whole');
    await assert.rejects(
      runScenario(scenarioOf('When the command runs twice', 'Then it holds true and more'), calls(world), world, 'f.feature'),
      /^Error: f\.feature:3: When the command runs twice\nno step definition matches this step$/,
      'a definition matched a part of the step'
    );
    await assert.rejects(
      runScenario(scenarioOf('Given the command runs', 'Then it fails'), calls(world), world, 'f.feature'),
      /^Error: f\.feature:3: Given the command runs\nno step definition matches this step$/,
      'a definition of When matched a Given step'
    );
  });

  it('Must fail the scenario when two definitions match a step and report the step text and line number', async () => {
    const world: string[] = [];
    await assert.rejects(
      runScenario(scenarioOf('Given the number 1 and "a"', 'Then it holds true'), calls(world), world, 'f.feature'),
      /^Error: f\.feature:4: Then it holds true\n2 step definitions match this step$/
    );
    assert.deepStrictEqual(world, [], 'a step ran although the scenario could not be run whole');
  });

  it('Must report the step text and its line number in the feature file and keep the original error message when a step definition fails', async () => {
    const world: string[] = [];
    await assert.rejects(
      runScenario(scenarioOf('When the command runs', 'Then it fails'), calls(world), world, 'f.feature'),
      /^Error: f\.feature:4: Then it fails\none is not two/
    );
    assert.deepStrictEqual(world, ['when']);
  });

  const written = (...lines: string[]) => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'feature-')), 'written.feature');
    fs.writeFileSync(file, feature(...lines));
    return file;
  };
  /** Each scenario gets a list of its own; `worlds` keeps them in the order they began. */
  const life = (worlds: string[][], concluding: (world: string[]) => void = (world) => void world.push('conclude')) => ({
    begin: () => {
      worlds.push([]);
      return worlds[worlds.length - 1];
    },
    conclude: concluding,
    end: async (world: string[]) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      world.push('end');
    },
  });

  it('Must create a suite named "Feature: <feature name>" with one test named "Scenario: <scenario name>" per scenario, start each test with fresh state, run the steps in order, run the concluding check only if all steps pass, and always run clean-up', async () => {
    const worlds: string[][] = [];
    const file = written('Feature: F', 'Scenario: Passes', 'When the command runs', 'Then it holds true', 'Scenario: Fails', 'When the command runs', 'Then it fails');
    const definitions = calls([]).filter((definition) => definition.pattern.source !== 'it holds .*');
    const made = testsOfFeature(file, definitions, life(worlds));
    assert.deepStrictEqual([made.suite, ...made.tests.map((test) => test.name)], ['Feature: F', 'Scenario: Passes', 'Scenario: Fails']);
    await made.tests[0].run();
    await assert.rejects(made.tests[1].run(), /^Error: written\.feature:7: Then it fails\none is not two/);
    assert.deepStrictEqual(worlds, [
      ['when', 'then true', 'conclude', 'end'],
      ['when', 'end'],
    ]);

    const refusing = testsOfFeature(file, definitions, life(worlds, () => assert.fail('the concluding check refused')));
    await assert.rejects(refusing.tests[0].run(), /the concluding check refused/);
    assert.deepStrictEqual(worlds[2], ['when', 'then true', 'end']);
  });

  it('Must turn a feature file the reader refuses into a single failing test named after the file, report the reader\'s message and line number, and run none of the file\'s steps', async () => {
    const worlds: string[][] = [];
    const file = written('Feature: F', 'Scenario: S', 'When the command runs', 'Scenario: T', 'When the command runs', 'Then it holds true');
    const made = testsOfFeature(file, calls([]), life(worlds));
    assert.deepStrictEqual([made.suite, ...made.tests.map((test) => test.name)], ['written.feature', 'written.feature']);
    await assert.rejects(made.tests[0].run(), /^Error: line 2: the scenario "S" has no Then$/);
    assert.deepStrictEqual(worlds, []);

    const empty = testsOfFeature(written('Feature: F', 'Only text.'), calls([]), life(worlds));
    await assert.rejects(empty.tests[0].run(), /^Error: line 1: the feature has no scenario$/);
  });
});
