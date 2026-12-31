import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { describeFeature, given, StepDefinition, then, when } from './features/steps';

/** The compiled tests run from `out/test`; the feature files stay beside their sources. */
const featureFile = path.resolve(__dirname, '../../src/test/features/switchCommandsForUser.feature');

interface World {
  /** The settings a scenario wrote, to be cleared when it ends. */
  written: Set<string>;
  /** How the command of the When step ended: undefined while none has run, else the refusal's words or null. */
  refusal?: string | null;
  /** Whether a Then step looked at how the command ended. */
  refusalRead: boolean;
}

const manifest: { contributes: { commands: { command: string; title: string }[] } } = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8')
);

function commandTitled(title: string): string {
  const found = manifest.contributes.commands.filter((command) => command.title === title);
  assert.strictEqual(found.length, 1, `package.json has ${found.length} commands titled "${title}"`);
  return found[0].command;
}

/** A setting named in full, such as `LineNumberDeco.enableRainbow`, as its section and its key. */
function settingOf(fullKey: string) {
  const dot = fullKey.indexOf('.');
  assert.ok(dot > 0, `"${fullKey}" does not name a setting with its section`);
  return { section: vscode.workspace.getConfiguration(fullKey.slice(0, dot)), key: fullKey.slice(dot + 1) };
}

const held = (word: string) => (word === 'nothing' ? undefined : word === 'true');

function endOf(world: World): string | null {
  assert.notStrictEqual(world.refusal, undefined, 'no command has run in this scenario');
  world.refusalRead = true;
  return world.refusal as string | null;
}

const VALUE = '(true|false|nothing)';
const SETTING = '"([^"]+)"';

const definitions: StepDefinition<World>[] = [
  given(/no folder is open/, () => {
    assert.strictEqual(vscode.workspace.workspaceFolders, undefined, 'this window has a folder open');
  }),
  given(new RegExp(`the user settings hold ${VALUE} for ${SETTING}`), async (world, value, fullKey) => {
    const { section, key } = settingOf(fullKey);
    world.written.add(fullKey);
    await section.update(key, held(value), vscode.ConfigurationTarget.Global);
  }),
  when(/I run "([^"]+)"/, async (world, title) => {
    const command = commandTitled(title);
    world.refusal = await Promise.resolve(vscode.commands.executeCommand(command)).then(
      () => null,
      (error: unknown) => (error instanceof Error ? error.message : String(error))
    );
  }),
  then(new RegExp(`the user settings hold ${VALUE} for ${SETTING}`), (_world, value, fullKey) => {
    const { section, key } = settingOf(fullKey);
    assert.strictEqual(section.inspect(key)?.globalValue, held(value), `the user settings do not hold ${value} for ${fullKey}`);
  }),
  then(/the command finishes without error/, (world) => {
    assert.strictEqual(endOf(world), null, 'the command was refused');
  }),
  then(/the command is refused/, (world) => {
    assert.notStrictEqual(endOf(world), null, 'the command finished without being refused');
  }),
  then(/the refusal says the workspace settings cannot be written because no folder is open/, (world) => {
    assert.match(endOf(world) ?? '', /^Unable to write to Workspace Settings because no workspace is opened\b/);
  }),
];

describeFeature<World>(featureFile, definitions, {
  begin: () => ({ written: new Set(), refusalRead: false }),
  conclude: (world) => {
    if (typeof world.refusal === 'string' && !world.refusalRead) {
      assert.fail(`the command was refused and no step of the scenario expected it: ${world.refusal}`);
    }
  },
  end: async (world) => {
    for (const fullKey of world.written) {
      const { section, key } = settingOf(fullKey);
      await section.update(key, undefined, vscode.ConfigurationTarget.Global);
    }
  },
});
