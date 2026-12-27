import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { describe, it } from 'mocha';

// docs/user-actions.md names tests, commands and settings in prose, and prose
// does not notice when the code it names moves. These checks tie the table to
// the code: the tests it names exist, every command and setting has a row, and
// the summary at its top agrees with the rows below. Each check is also run
// against a broken copy, to show that it fails when the table drifts.
//
// What they cannot tie: that the test a row names asserts what the row's Then
// says. Only a reader of both can tell.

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

/** The rows of the case tables, and a problem for each row that has not seven cells. */
function rowsOf(doc: string, problems: string[]): Row[] {
  const rows: Row[] = [];
  for (const line of partsOf(doc).body.split('\n').filter((each) => rowPattern.test(each))) {
    const cells = cellsOf(line);
    if (cells.length !== 7) {
      problems.push(`${cells[0]}: the row has ${cells.length} cells, not 7`);
      continue;
    }
    rows.push({ id: cells[0], pinnedBy: cells[4], today: cells[5], evidence: cells[6], line });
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

/** The titles a test file gives its tests and their groups, as written in the source. */
function titlesOf(source: string): string[] {
  const pattern = /\b(?:it|describe|test)\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  return [...source.matchAll(pattern)].map((match) => match[2]);
}

/** Whether a title carries the quoted text: a label such as U1 as its first word, any other text anywhere. */
function carries(title: string, quoted: string): boolean {
  return /^[A-Z]+\d+[a-z]?$/.test(quoted) ? title.startsWith(`${quoted} `) : title.includes(quoted);
}

/**
 * Check 1: a name in backticks is a test file, and a text in double quotes
 * after it is part of a title in that file.
 */
function unresolvedPins(rows: Row[], read: ReadFile): string[] {
  const problems: string[] = [];
  for (const row of rows) {
    let titles: string[] | undefined;
    for (const [, name, title] of row.pinnedBy.matchAll(/`([^`]+)`|"([^"]+)"/g)) {
      if (name !== undefined) {
        const source = read(testFileOf(name));
        titles = source === undefined ? undefined : titlesOf(source);
        if (source === undefined) {
          problems.push(`${row.id}: no test file ${testFileOf(name)}`);
        }
      } else if (titles !== undefined && !titles.some((each) => carries(each, title))) {
        problems.push(`${row.id}: no test title holds "${title}"`);
      }
    }
  }
  return problems;
}

/** Check 2: a row whose evidence is a test names the test. */
function unbackedEvidence(rows: Row[]): string[] {
  return rows
    .filter((row) => /^Tests?\b/.test(row.evidence) && !row.pinnedBy.includes('`'))
    .map((row) => `${row.id}: the evidence is a test and the row names none`);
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

  const row = (id: string, pinnedBy: string, today: string, evidence: string) =>
    `\n| ${id} | given | when | then | ${pinnedBy} | ${today} | ${evidence} |\n`;

  it('Must find the rows of the document', () => {
    assert.ok(rowsOf(doc, []).length > 50, 'the rows of the table were not found');
    assert.ok(summaryIdsOf(doc).length > 10, 'the rows the summary names were not found');
  });

  it('Must agree with the tests, the manifest and its own summary', () => {
    assert.deepStrictEqual(problemsOf(doc, manifest, readFromRepository), []);
  });

  it('Must fail when a test file a row names is renamed or removed', () => {
    const gone: ReadFile = (relative) =>
      relative === 'src/test/colorPrompt.test.ts' ? undefined : readFromRepository(relative);
    assert.ok(problemsOf(doc, manifest, gone).includes('C3: no test file src/test/colorPrompt.test.ts'));
  });

  it('Must fail when a test title a row names is renamed or removed', () => {
    assert.deepStrictEqual(problemsAfter('"U11"', '"U99"'), ['P5: no test title holds "U99"']);
  });

  it('Must fail when a row gives a test as its evidence and names none', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('Z1', 'None', 'Same', 'Test'), manifest, readFromRepository),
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
    assert.deepStrictEqual(problemsAfter('`ui-test/panel` "U1", "U2", "U4"', '`ui-test/panelApply` "U1"'), [
      'L1: no test title holds "U1"',
    ]);
  });

  it('Must fail when two rows share an id', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('S2', 'None', 'Same', 'Code'), manifest, readFromRepository),
      ['S2: the id is used by two rows']
    );
  });

  it('Must fail when the summary names a row that is gone', () => {
    assert.deepStrictEqual(problemsAfter('\n| K7 | The picker', '\n| K70 | The picker'), [
      'K7: the summary names a row that does not exist',
      'K70: the row differs or is not checked and the summary does not name it',
    ]);
  });

  it('Must fail when the summary names a row that is marked same', () => {
    assert.deepStrictEqual(problemsAfter('| Differs: the box shows `#aa0000` |', '| Same |'), [
      'C7: the summary names a row that is not marked differs or not checked',
    ]);
  });

  it('Must fail when a row that differs is missing from the summary', () => {
    assert.deepStrictEqual(
      problemsOf(doc + row('Z2', 'None', 'Differs: something else happens', 'Code'), manifest, readFromRepository),
      ['Z2: the row differs or is not checked and the summary does not name it']
    );
  });
});
