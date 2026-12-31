import * as fs from 'fs';
import * as path from 'path';
import { describe, it } from 'mocha';
import { Feature, parseFeature, Scenario, Step, StepKind } from './gherkin';

/** What one sentence pattern of a feature file does when a scenario reaches it. */
export interface StepDefinition<World> {
  kind: StepKind;
  /** Matched against the whole text of the step, after its Given, When or Then. */
  pattern: RegExp;
  run: (world: World, ...captured: string[]) => unknown;
}

export const given = <World>(pattern: RegExp, run: StepDefinition<World>['run']): StepDefinition<World> => ({ kind: 'Given', pattern, run });
export const when = <World>(pattern: RegExp, run: StepDefinition<World>['run']): StepDefinition<World> => ({ kind: 'When', pattern, run });
export const then = <World>(pattern: RegExp, run: StepDefinition<World>['run']): StepDefinition<World> => ({ kind: 'Then', pattern, run });

const named = (step: Step, source: string) => `${source}:${step.line}: ${step.kind} ${step.text}`;

function definitionOf<World>(step: Step, definitions: StepDefinition<World>[], source: string) {
  const matches = definitions
    .filter((definition) => definition.kind === step.kind)
    .map((definition) => ({ definition, captured: new RegExp(`^(?:${definition.pattern.source})$`, definition.pattern.flags).exec(step.text) }))
    .filter((match) => match.captured !== null);
  if (matches.length !== 1) {
    throw new Error(`${named(step, source)}\n${matches.length === 0 ? 'no step definition matches this step' : `${matches.length} step definitions match this step`}`);
  }
  return { step, run: matches[0].definition.run, captured: (matches[0].captured as RegExpExecArray).slice(1) };
}

/**
 * Runs the steps of a scenario in the order written, each through the one definition that matches it.
 *
 * Every step is matched before the first one runs, so a scenario with a step
 * nothing matches, or two definitions match, fails without having done anything.
 *
 * @param source the name of the feature file, for the failure message.
 * @throws with the step and its line in the feature file in front of the message of the definition that failed.
 */
export async function runScenario<World>(scenario: Scenario, definitions: StepDefinition<World>[], world: World, source: string): Promise<void> {
  const bound = scenario.steps.map((step) => definitionOf(step, definitions, source));
  for (const { step, run, captured } of bound) {
    try {
      await run(world, ...captured);
    } catch (error) {
      const failure = new Error(`${named(step, source)}\n${error instanceof Error ? error.message : String(error)}`);
      failure.stack = `${failure.message}\n${error instanceof Error ? error.stack ?? '' : ''}`;
      throw failure;
    }
  }
}

/** How each scenario of a feature gets its own state and gives it back. */
export interface ScenarioLife<World> {
  begin: () => World;
  /** Runs after the last step of a scenario that came through, and may still fail it. */
  conclude?: (world: World) => unknown;
  /** Runs after every scenario, failed or not. */
  end?: (world: World) => unknown;
}

/** The tests a feature file makes: a suite and the tests in it, each by its name. */
export interface FeatureTests {
  suite: string;
  tests: { name: string; run: () => Promise<void> }[];
}

/**
 * One test of each scenario of a feature file, named by the scenario.
 *
 * A file the reader refuses makes one failing test named by the file, so that
 * the other tests of the window still run.
 *
 * @param file the path of the feature file.
 */
export function testsOfFeature<World>(file: string, definitions: StepDefinition<World>[], life: ScenarioLife<World>): FeatureTests {
  const source = path.basename(file);
  let feature: Feature;
  try {
    feature = parseFeature(fs.readFileSync(file, 'utf8'));
  } catch (unreadable) {
    return { suite: source, tests: [{ name: source, run: () => Promise.reject(unreadable) }] };
  }
  return {
    suite: `Feature: ${feature.name}`,
    tests: feature.scenarios.map((scenario) => ({
      name: `Scenario: ${scenario.name}`,
      run: async () => {
        const world = life.begin();
        try {
          await runScenario(scenario, definitions, world, source);
          await life.conclude?.(world);
        } finally {
          await life.end?.(world);
        }
      },
    })),
  };
}

/** Hands the tests of a feature file to Mocha. */
export function describeFeature<World>(file: string, definitions: StepDefinition<World>[], life: ScenarioLife<World>): void {
  const { suite, tests } = testsOfFeature(file, definitions, life);
  describe(suite, () => {
    for (const { name, run } of tests) {
      it(name, run);
    }
  });
}
