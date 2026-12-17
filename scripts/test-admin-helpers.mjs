import assert from 'node:assert/strict';
import {
  safeParseJson,
  parseLocalDateStart,
  parseLocalDateEnd,
  computeAverageGpa,
  filterAndSortSubmissions,
  escapeCsvCell,
  buildSubmissionsCsv,
  clampPage,
} from '../src/utils/adminHelpers.ts';

let passed = 0;

function check(description, actual, expected) {
  assert.deepEqual(
    actual,
    expected,
    `FAILED: ${description}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`
  );
  passed += 1;
}

// 1. safeParseJson
check('safeParseJson: valid array', safeParseJson('[1, 2, 3]', []), [1, 2, 3]);
check('safeParseJson: valid object', safeParseJson('{"a":1}', {}), { a: 1 });
check('safeParseJson: corrupted JSON falls back', safeParseJson('{bad json', []), []);
check('safeParseJson: truncated JSON falls back', safeParseJson('[1, 2', [99]), [99]);
check('safeParseJson: null falls back', safeParseJson(null, ['fallback']), ['fallback']);
check('safeParseJson: empty string falls back', safeParseJson('   ', 'default'), 'default');
check('safeParseJson: JSON "null" falls back', safeParseJson('null', []), []);
check('safeParseJson: preserves boolean false', safeParseJson('false', true), false);
check('safeParseJson: preserves number 0', safeParseJson('0', 42), 0);

// 2. Local-time date parsing & boundary filtering (no UTC shift bug)
const start = parseLocalDateStart('2026-04-15');
assert.ok(start instanceof Date, 'parseLocalDateStart should return Date');
passed += 1;
check('parseLocalDateStart local year', start.getFullYear(), 2026);
check('parseLocalDateStart local month (0-indexed)', start.getMonth(), 3);
check('parseLocalDateStart local date', start.getDate(), 15);
check('parseLocalDateStart local hours', start.getHours(), 0);
check('parseLocalDateStart local minutes', start.getMinutes(), 0);
check('parseLocalDateStart local seconds', start.getSeconds(), 0);
check('parseLocalDateStart local ms', start.getMilliseconds(), 0);

const end = parseLocalDateEnd('2026-04-15');
assert.ok(end instanceof Date, 'parseLocalDateEnd should return Date');
passed += 1;
check('parseLocalDateEnd local year', end.getFullYear(), 2026);
check('parseLocalDateEnd local month (0-indexed)', end.getMonth(), 3);
check('parseLocalDateEnd local date', end.getDate(), 15);
check('parseLocalDateEnd local hours', end.getHours(), 23);
check('parseLocalDateEnd local minutes', end.getMinutes(), 59);
check('parseLocalDateEnd local seconds', end.getSeconds(), 59);
check('parseLocalDateEnd local ms', end.getMilliseconds(), 999);

check('parseLocalDateStart invalid calendar date', parseLocalDateStart('2026-02-31'), null);
check('parseLocalDateEnd malformed date', parseLocalDateEnd('not-a-date'), null);

const localDayBeforeLate = new Date(2026, 3, 14, 23, 59, 59, 999).toISOString();
const localDayStart = new Date(2026, 3, 15, 0, 0, 0, 0).toISOString();
const localDayMid = new Date(2026, 3, 15, 12, 30, 0, 0).toISOString();
const localDayEnd = new Date(2026, 3, 15, 23, 59, 59, 999).toISOString();
const localDayAfterEarly = new Date(2026, 3, 16, 0, 0, 0, 0).toISOString();

const dateFixtures = [
  { id: 1, created_at: localDayBeforeLate, data: { name: 'Before' } },
  { id: 2, created_at: localDayStart, data: { name: 'Start' } },
  { id: 3, created_at: localDayMid, data: { name: 'Mid' } },
  { id: 4, created_at: localDayEnd, data: { name: 'End' } },
  { id: 5, created_at: localDayAfterEarly, data: { name: 'After' } },
];

const singleDayFiltered = filterAndSortSubmissions(dateFixtures, {
  searchTerm: '',
  facultyFilter: '',
  startDate: '2026-04-15',
  endDate: '2026-04-15',
  flaggedOnly: false,
  flaggedIds: [],
  sortField: 'date',
  sortOrder: 'asc',
});
check(
  'local date boundary includes exact 00:00:00.000..23:59:59.999 and excludes adjacent days',
  singleDayFiltered.map((s) => s.id),
  [2, 3, 4]
);

// 3. computeAverageGpa (valid-only in (0, 5])
check(
  'computeAverageGpa ignores empty, 0, negative, N/A, >5, undefined, null',
  computeAverageGpa([
    { data: { gpa: '4.0' } },
    { data: { gpa: '3.0' } },
    { data: { gpa: '' } },
    { data: { gpa: '0' } },
    { data: { gpa: '-1.5' } },
    { data: { gpa: 'N/A' } },
    { data: { gpa: '6.5' } },
    { data: { gpa: undefined } },
    { data: null },
  ]),
  { average: '3.50', validCount: 2 }
);

check(
  'computeAverageGpa includes boundary 5.0 and excludes 0',
  computeAverageGpa([{ data: { gpa: '5.0' } }, { data: { gpa: '0.00' } }]),
  { average: '5.00', validCount: 1 }
);

check(
  'computeAverageGpa returns 0.00 with validCount 0 when no valid GPAs exist',
  computeAverageGpa([{ data: { gpa: '' } }, { data: { gpa: 'N/A' } }]),
  { average: '0.00', validCount: 0 }
);

check(
  'computeAverageGpa handles empty list',
  computeAverageGpa([]),
  { average: '0.00', validCount: 0 }
);

// 4. Null-safe filtering, canonical faculty matching, flaggedOnly, and sorting
const mixedFixtures = [
  {
    id: 10,
    created_at: '2026-04-10T10:00:00.000Z',
    data: { name: 'Ama Mensah', department: 'Computer Science', faculty: 'Applied Sciences', gpa: '3.80' },
  },
  {
    id: 11,
    created_at: '2026-04-12T10:00:00.000Z',
    data: { name: undefined, department: undefined, faculty: undefined, gpa: '' },
  },
  {
    id: 12,
    created_at: '2026-04-11T10:00:00.000Z',
    data: null,
  },
  {
    id: 13,
    created_at: '2026-04-13T10:00:00.000Z',
    data: { name: 'Kofi Boateng', department: 'Civil Engineering', faculty: 'Engineering', gpa: '4.25' },
  },
];

check(
  'null-safe search finds matching student without crashing on null/undefined data',
  filterAndSortSubmissions(mixedFixtures, {
    searchTerm: 'computer',
    facultyFilter: '',
    startDate: '',
    endDate: '',
    flaggedOnly: false,
    flaggedIds: [],
    sortField: 'date',
    sortOrder: 'desc',
  }).map((s) => s.id),
  [10]
);

check(
  'canonical faculty filter normalizes raw faculty values',
  filterAndSortSubmissions(mixedFixtures, {
    searchTerm: '',
    facultyFilter: 'Faculty of Applied Sciences',
    startDate: '',
    endDate: '',
    flaggedOnly: false,
    flaggedIds: [],
    sortField: 'date',
    sortOrder: 'desc',
  }).map((s) => s.id),
  [10]
);

check(
  'flaggedOnly filters strictly to flaggedIds',
  filterAndSortSubmissions(mixedFixtures, {
    searchTerm: '',
    facultyFilter: '',
    startDate: '',
    endDate: '',
    flaggedOnly: true,
    flaggedIds: [11, 13],
    sortField: 'date',
    sortOrder: 'asc',
  }).map((s) => s.id),
  [11, 13]
);

check(
  'null-safe sorting by name ascending puts missing names first without throwing',
  filterAndSortSubmissions(mixedFixtures, {
    searchTerm: '',
    facultyFilter: '',
    startDate: '',
    endDate: '',
    flaggedOnly: false,
    flaggedIds: [],
    sortField: 'name',
    sortOrder: 'asc',
  }).map((s) => s.id),
  [11, 12, 10, 13]
);

check(
  'null-safe sorting by gpa descending',
  filterAndSortSubmissions(mixedFixtures, {
    searchTerm: '',
    facultyFilter: '',
    startDate: '',
    endDate: '',
    flaggedOnly: false,
    flaggedIds: [],
    sortField: 'gpa',
    sortOrder: 'desc',
  }).map((s) => s.id),
  [13, 10, 11, 12]
);

// 5. CSV formula injection neutralization & buildSubmissionsCsv
check('escapeCsvCell neutralizes = formula', escapeCsvCell('=SUM(A1:A5)'), `"'=SUM(A1:A5)"`);
check('escapeCsvCell neutralizes + formula', escapeCsvCell('+cmd|"/C calc"!A0'), `"'+cmd|""/C calc""!A0"`);
check('escapeCsvCell neutralizes - formula', escapeCsvCell('-1+1'), `"'-1+1"`);
check('escapeCsvCell neutralizes @ formula', escapeCsvCell('@SUM(1,2)'), `"'@SUM(1,2)"`);
check('escapeCsvCell collapses newlines and trims', escapeCsvCell('  line1\r\nline2\nline3  '), '"line1 line2 line3"');
check('escapeCsvCell escapes internal double quotes', escapeCsvCell('He said "Hi"'), '"He said ""Hi"""');
check('escapeCsvCell empty/null/undefined -> "-"', escapeCsvCell('   '), '"-"');
check('escapeCsvCell null -> "-"', escapeCsvCell(null), '"-"');
check('escapeCsvCell undefined -> "-"', escapeCsvCell(undefined), '"-"');

const csv = buildSubmissionsCsv([
  {
    id: 42,
    created_at: '2026-04-15T10:00:00.000Z',
    data: {
      name: '=HYPERLINK("http://evil")',
      faculty: 'Applied Sciences',
      department: 'ICT',
      gpa: '3.95',
      careerGoal: 'Other',
      careerGoalOther: '+Start a lab',
    },
  },
]);
const csvLines = csv.split('\n');
check('buildSubmissionsCsv produces header + 1 data row', csvLines.length, 2);
assert.ok(csvLines[0].includes('"Faculty"'), 'CSV header should include Faculty');
passed += 1;
assert.ok(
  csvLines[1].includes('"Faculty of Applied Sciences"'),
  `CSV row should contain normalized canonical faculty, got: ${csvLines[1]}`
);
passed += 1;
assert.ok(
  csvLines[1].includes(`"'=HYPERLINK(""http://evil"")"`),
  `CSV row should neutralize formula in name, got: ${csvLines[1]}`
);
passed += 1;
assert.ok(
  csvLines[1].includes(`"'+Start a lab"`),
  `CSV row should merge careerGoalOther and neutralize formula, got: ${csvLines[1]}`
);
passed += 1;

// 6. clampPage edge cases
check('clampPage empty list returns 1', clampPage(3, 0, 10), 1);
check('clampPage deleting last item on page 3 clamps to page 2', clampPage(3, 20, 10), 2);
check('clampPage valid middle page unchanged', clampPage(2, 35, 10), 2);
check('clampPage negative page clamps to 1', clampPage(-4, 25, 10), 1);
check('clampPage zero page clamps to 1', clampPage(0, 25, 10), 1);
check('clampPage NaN page clamps to 1', clampPage(Number.NaN, 25, 10), 1);

console.log(`All ${passed} admin helper assertions passed!`);
