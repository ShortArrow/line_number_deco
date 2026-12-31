import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { describe, it } from 'mocha';

// docs/user-actions.md names tests, commands and settings in prose, and prose
// does not notice when the code it names moves. These checks tie the table to
// the code: the tests it names exist and still hold the assertion the row
// quotes from them, every command and setting has a row, and the summary at its
// top agrees with the rows below. Each check is also run against a broken copy,
// to show that it fails when the table drifts.
//
// A quoted assertion was chosen by reading the test against the row's Then.
// The check keeps that reading from going stale: when the assertion is edited
// or leaves its test, the row fails and has to be read again.

const root = path.resolve(__dirname, '..', '..');

interface Manifest {
  contributes: {
    commands: { command: string; title: string }[];
    configuration: { properties: Record<string, unknown> };
  };
}

interface Row {
  id: string;
  pinnedBy: string;
  asserts: string;
  today: string;
  evidence: string;
  line: string;
}

/** A file of the repository as text, or undefined when there is none. */
type ReadFile = (relative: string) => string | undefined;

const readFromRepository: ReadFile = (relative) => {
  const file = path.join(root, relative);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;
};

const summaryHeading = "## Rows where today's behaviour differs from Then";

/** The summary at the top of the document, and everything after it. */
function partsOf(doc: string): { summary: string; body: string } {
  const text = doc.replace(/\r\n/g, '\n');
  const start = text.indexOf(summaryHeading);
  const end = text.indexOf('\n## ', start + summaryHeading.length);
  return start < 0 || end < 0
    ? { summary: '', body: text }
    : { summary: text.slice(start, end), body: text.slice(end) };
}

function cellsOf(line: string): string[] {
  return line.split('|').slice(1, -1).map((cell) => cell.trim());
}

const rowPattern = /^\| [A-Z]+\d+ \|/;

/** The rows of the case tables, and a problem for each row that has not eight cells. */
function rowsOf(doc: string, problems: string[]): Row[] {
  const rows: Row[] = [];
  for (const line of partsOf(doc).body.split('\n').filter((each) => rowPattern.test(each))) {
    const cells = cellsOf(line);
    if (cells.length !== 8) {
      problems.push(`${cells[0]}: the row has ${cells.length} cells, not 8`);
      continue;
    }
    rows.push({ id: cells[0], pinnedBy: cells[4], asserts: cells[5], today: cells[6], evidence: cells[7], line });
  }
  return rows;
}

/** The rows the summary names: the first cell of its tables, and its "Not checked at all" sentence. */
function summaryIdsOf(doc: string): string[] {
  const ids: string[] = [];
  for (const line of partsOf(doc).summary.split('\n')) {
    const named = line.startsWith('|') ? cellsOf(line)[0] : line.startsWith('Not checked at all') ? line : '';
    ids.push(...(named.match(/\b[A-Z]+\d+\b/g) ?? []));
  }
  return ids;
}

/** Where the test file a "Pinned by" cell names lives. */
function testFileOf(name: string): string {
  return name.startsWith('ui-test/')
    ? `ui-test/src/${name.slice('ui-test/'.length)}.test.ts`
    : `src/test/${name}.test.ts`;
}

interface Test {
  title: string;
  /** The source from the title to the next test or group. */
  body: string;
}

/** The tests and groups of a test file, each with its title as written in the source. */
function testsOf(source: string): Test[] {
  const pattern = /\b(?:it|describe|test)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  const found = [...source.matchAll(pattern)];
  return found.map((match, index) => ({
    title: match[2],
    body: source.slice(match.index, index + 1 < found.length ? found[index + 1].index : source.length),
  }));
}

/** Whether a title carries the quoted text: a label such as U1 as its first word, any other text anywhere. */
function carries(title: string, quoted: string): boolean {
  return /^[A-Z]+\d+[a-z]?$/.test(quoted) ? title.startsWith(`${quoted} `) : title.includes(quoted);
}

const spaced = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * Check 1: a name in backticks is a test file, each text in double quotes
 * after it is part of the title of exactly one test in that file, and every
 * file is followed by at least one. Each test so named holds at least one of
 * the assertions the row quotes in backticks, and each quoted assertion is in
 * one of them.
 */
function unresolvedPins(rows: Row[], read: ReadFile): string[] {
  const problems: string[] = [];
  for (const row of rows) {
    const pinned: Test[] = [];
    let tests: Test[] | undefined;
    let untitled: string | undefined;
    const closeFile = () => {
      if (untitled !== undefined) {
        problems.push(`${row.id}: no test of ${untitled} is named by its title`);
      }
    };
    for (const [, name, title] of row.pinnedBy.matchAll(/`([^`]+)`|"([^"]+)"/g)) {
      if (name !== undefined) {
        closeFile();
        const source = read(testFileOf(name));
        tests = source === undefined ? undefined : testsOf(source.replace(/\r\n/g, '\n'));
        untitled = source === undefined ? undefined : name;
        if (source === undefined) {
          problems.push(`${row.id}: no test file ${testFileOf(name)}`);
        }
      } else if (tests !== undefined) {
        untitled = undefined;
        const named = tests.filter((each) => carries(each.title, title));
        if (named.length !== 1) {
          problems.push(`${row.id}: ${named.length} test titles hold "${title}", not 1`);
        }
        pinned.push(...named);
      }
    }
    closeFile();
    const quotes = [...row.asserts.matchAll(/`([^`]+)`/g)].map((match) => spaced(match[1]));
    for (const quote of quotes) {
      if (!pinned.some((test) => spaced(test.body).includes(quote))) {
        problems.push(`${row.id}: no test the row names holds the assertion ${quote}`);
      }
    }
    for (const test of pinned) {
      if (!quotes.some((quote) => spaced(test.body).includes(quote))) {
        problems.push(`${row.id}: the row quotes no assertion of the test "${test.title}"`);
      }
    }
  }
  return problems;
}

/** Check 2: a row whose evidence is a test, or whose behaviour differs, names the test that shows it. */
function unbackedEvidence(rows: Row[]): string[] {
  const named = (row: Row) => row.pinnedBy.includes('`');
  return [
    ...rows
      .filter((row) => /^Tests?\b/.test(row.evidence) && !named(row))
      .map((row) => `${row.id}: the evidence is a test and the row names none`),
    ...rows
      .filter((row) => /^Differs/.test(row.today) && !named(row))
      .map((row) => `${row.id}: the row differs and names no test that shows it`),
  ];
}

/**
 * Check 3: every command title matches a phrase some row holds in backticks,
 * where … stands for words a row also holds in backticks, and every setting
 * is named in backticks.
 */
function unlistedContributions(rows: Row[], manifest: Manifest): string[] {
  const phrasesOf = (row: Row) => [...row.line.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  /** Whether a row holds a phrase the title matches, with the words … stands for in the same row. */
  const covers = (row: Row, spoken: string) => {
    const phrases = phrasesOf(row);
    return phrases.some((phrase) => {
      const match = new RegExp(`^${phrase.split('…').map(escaped).join('(.+)')}$`).exec(spoken);
      return match !== null && match.slice(1).every((words) => phrases.includes(words));
    });
  };
  const problems: string[] = [];
  for (const { title } of manifest.contributes.commands) {
    const spoken = title.replace(/^[^:]+: /, '');
    if (!rows.some((row) => covers(row, spoken))) {
      problems.push(`no row covers the command "${spoken}"`);
    }
  }
  const named = rows.flatMap(phrasesOf);
  for (const key of Object.keys(manifest.contributes.configuration.properties)) {
    if (!named.includes(key) && !named.includes(key.replace(/^[^.]+\./, ''))) {
      problems.push(`no row names the setting ${key}`);
    }
  }
  return problems;
}

/** Check 4: row ids are unique, and the summary names exactly the rows that differ or are not checked. */
function summaryMismatches(rows: Row[], summaryIds: string[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const { id } of rows) {
    if (seen.has(id)) {
      problems.push(`${id}: the id is used by two rows`);
    }
    seen.add(id);
  }
  for (const id of summaryIds) {
    const row = rows.find((each) => each.id === id);
    if (row === undefined) {
      problems.push(`${id}: the summary names a row that does not exist`);
    } else if (!/differs|not checked/i.test(row.today)) {
      problems.push(`${id}: the summary names a row that is not marked differs or not checked`);
    }
  }
  for (const row of rows) {
    if (/^(Differs|Not checked)/.test(row.today) && !summaryIds.includes(row.id)) {
      problems.push(`${row.id}: the row differs or is not checked and the summary does not name it`);
    }
  }
  return problems;
}

/** Everything in the document that no longer agrees with the code or with itself. */
function problemsOf(doc: string, manifest: Manifest, read: ReadFile): string[] {
  const problems: string[] = [];
  const rows = rowsOf(doc, problems);
  return [
    ...problems,
    ...unresolvedPins(rows, read),
    ...unbackedEvidence(rows),
    ...unlistedContributions(rows, manifest),
    ...summaryMismatches(rows, summaryIdsOf(doc)),
  ];
}

describe('Test the table of user actions against the code', () => {
  const doc = (readFromRepository('docs/user-actions.md') ?? '').replace(/\r\n/g, '\n');
  const manifest: Manifest = JSON.parse(readFromRepository('package.json') ?? '{}');

  /** The problems of a copy of the document in which one text was replaced. */
  function problemsAfter(old: string, replacement: string): string[] {
    assert.ok(doc.includes(old), `the document no longer holds ${old}`);
    return problemsOf(doc.replace(old, replacement), manifest, readFromRepository);
  }

  /** The problems when one test file reads as a copy in which one text was replaced. */
  function problemsWith(file: string, old: string, replacement: string): string[] {
    const source = readFromRepository(file) ?? '';
    assert.ok(source.includes(old), `${file} no longer holds ${old}`);
    const edited: ReadFile = (relative) => (relative === file ? source.replace(old, replacement) : readFromRepository(relative));
    return problemsOf(doc, manifest, edited);
  }

  const row = (id: string, pinnedBy: string, asserts: string, today: string, evidence: string) =>
    `\n| ${id} | given | when | then | ${pinnedBy} | ${asserts} | ${today} | ${evidence} |\n`;

  it('Must find the rows of the document', () => {
    assert.ok(rowsOf(doc, []).length > 50, 'the rows of the table were not found');
    assert.ok(summaryIdsOf(doc).length > 0, 'the rows the summary names were not found');
  });

  it('Must agree with the tests, the manifest and its own summary', () => {
    assert.deepStrictEqual(problemsOf(doc, manifest, readFromRepository), []);
  });

  it('Must fail when a test file a row names is renamed or removed', () => {
    const gone: ReadFile = (relative) =>
      relative === 'src/test/colorPrompt.test.ts' ? undefined : readFromRepository(relative);
    assert.ok(problemsOf(doc, manifest, gone).includes('C12: no test file src/test/colorPrompt.test.ts'));
  });

  it('Must fail when a test title a row names is renamed or removed', () => {
    assert.deepStrictEqual(problemsWith('ui-test/src/panel.test.ts', 'U3 restores the saved option', 'U30 restores the saved option'), [
      'L3: 0 test titles hold "U3", not 1',
      'L3: no test the row names holds the assertion "the reset did not restore the saved option and clear the staged marker"',
    ]);
  });

  it('Must fail when a title a row names is shared by two tests', () => {
    assert.ok(
      problemsAfter('"${command} must write ${settingOf[base]} to user settings"', '"to user settings"').includes(
        'C2: 2 test titles hold "to user settings", not 1'
      )
    );
  });

  it('Must fail when a row names a test file and none of its tests', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('Z3', '`colorPrompt`', 'None', 'Same', 'Test'), manifest, readFromRepository),
      ['Z3: no test of colorPrompt is named by its title']
    );
  });

  it('Must fail when the assertion a row quotes is edited in its test', () => {
    assert.deepStrictEqual(
      problemsWith('src/test/colorPrompt.test.ts', "assert.strictEqual(box.asked[0].placeHolder, '#0000ff');", "assert.ok(box.asked[0].placeHolder);"),
      [
        "C12: no test the row names holds the assertion assert.strictEqual(box.asked[0].placeHolder, '#0000ff');",
        'C12: the row quotes no assertion of the test "Must show the default when no color is saved, not one staged in the panel"',
      ]
    );
  });

  it('Must fail when a row quotes an assertion of a test it does not name', () => {
    assert.deepStrictEqual(
      problemsAfter("`assert.strictEqual(box.asked[0].placeHolder, '#0000ff');`", "`assert.deepStrictEqual(box.told, ['Color is updated by, #00bb00!']);`"),
      [
        "C12: no test the row names holds the assertion assert.deepStrictEqual(box.told, ['Color is updated by, #00bb00!']);",
        'C12: the row quotes no assertion of the test "Must show the default when no color is saved, not one staged in the panel"',
      ]
    );
  });

  it('Must fail when a row gives a test as its evidence and names none', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('Z1', 'None', 'None', 'Same', 'Test'), manifest, readFromRepository),
      ['Z1: the evidence is a test and the row names none']
    );
  });

  it('Must fail when the manifest gains a command or a setting no row holds', () => {
    const grown: Manifest = JSON.parse(JSON.stringify(manifest));
    grown.contributes.commands.push({ command: 'line-number-deco.swap', title: 'LineNumberDeco: Swap the colors' });
    grown.contributes.configuration.properties['LineNumberDeco.swapped'] = {};
    assert.deepStrictEqual(problemsOf(doc, grown, readFromRepository), [
      'no row covers the command "Swap the colors"',
      'no row names the setting LineNumberDeco.swapped',
    ]);
  });

  it('Must fail when the manifest gains a command worded like the ones a row holds', () => {
    const grown: Manifest = JSON.parse(JSON.stringify(manifest));
    grown.contributes.commands.push({ command: 'line-number-deco.enablePulseForUser', title: 'LineNumberDeco: Enable pulse for user' });
    assert.deepStrictEqual(problemsOf(doc, grown, readFromRepository), ['no row covers the command "Enable pulse for user"']);
  });

  it('Must fail when a row names a test by a label another test only starts with', () => {
    assert.ok(
      problemsAfter('`ui-test/panelApply` "U9"', '`ui-test/panelApply` "U1"').includes('AP3: 0 test titles hold "U1", not 1')
    );
  });

  it('Must fail when two rows share an id', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('S2', 'None', 'None', 'Same', 'Code'), manifest, readFromRepository),
      ['S2: the id is used by two rows']
    );
  });

  it('Must fail when the summary names a row that is gone', () => {
    assert.deepStrictEqual(problemsAfter('\n| K5 | A color was staged', '\n| K50 | A color was staged'), [
      'K5: the summary names a row that does not exist',
      'K50: the row differs or is not checked and the summary does not name it',
    ]);
  });

  it('Must fail when the summary names a row that is marked same', () => {
    assert.deepStrictEqual(problemsAfter('| Differs: the color staged before the edit is saved |', '| Same |'), [
      'K5: the summary names a row that is not marked differs or not checked',
    ]);
  });

  it('Must fail when a row that differs names no test that shows it, or is missing from the summary', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('Z2', 'None', 'None', 'Differs: something else happens', 'Code'), manifest, readFromRepository),
      [
        'Z2: the row differs and names no test that shows it',
        'Z2: the row differs or is not checked and the summary does not name it',
      ]
    );
  });
});
