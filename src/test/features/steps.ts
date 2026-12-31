import * as fs from 'fs';
import * as path from 'path';
import { describe, it } from 'mocha';
import { parseFeature, Scenario, Step, StepKind } from './gherkin';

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

/**
 * Makes one test of each scenario of a feature file, named by the scenario.
 *
 * @param file the path of the feature file.
 */
export function describeFeature<World>(file: string, definitions: StepDefinition<World>[], life: ScenarioLife<World>): void {
  const feature = parseFeature(fs.readFileSync(file, 'utf8'));
  const source = path.basename(file);
  describe(`Feature: ${feature.name}`, () => {
    for (const scenario of feature.scenarios) {
      it(`Scenario: ${scenario.name}`, async () => {
        const world = life.begin();
        try {
          await runScenario(scenario, definitions, world, source);
          await life.conclude?.(world);
        } finally {
          await life.end?.(world);
        }
      });
    }
  });
}
