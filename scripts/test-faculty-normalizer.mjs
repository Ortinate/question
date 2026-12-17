import assert from 'node:assert/strict';
import { ttuFaculties, ttuStructure } from '../src/data/ttuList.ts';
import {
  OTHER_FACULTY,
  normalizeFaculty,
  getShortFacultyLabel,
} from '../src/utils/facultyNormalizer.ts';

let passed = 0;

function check(description, actual, expected) {
  assert.equal(actual, expected, `FAILED: ${description}\n  expected: ${JSON.stringify(expected)}\n  actual:   ${JSON.stringify(actual)}`);
  passed += 1;
}

// 1. Canonical faculties round-trip cleanly
for (const faculty of ttuFaculties) {
  check(`canonical faculty: ${faculty}`, normalizeFaculty(faculty), faculty);
}

// 2. Canonical departments from ttuStructure resolve to their parent faculty
for (const [faculty, departments] of Object.entries(ttuStructure)) {
  for (const dept of departments) {
    // "Liberal Studies" appears under both Business Studies and Centre for Languages and Liberal Studies in ttuStructure;
    // it canonically maps to Centre for Languages and Liberal Studies.
    const expectedFaculty =
      dept === 'Liberal Studies'
        ? 'Centre for Languages and Liberal Studies'
        : faculty;
    check(`department in faculty field: ${dept}`, normalizeFaculty(dept), expectedFaculty);
    check(`department fallback when faculty empty: ${dept}`, normalizeFaculty('', dept), expectedFaculty);
  }
}

// 3. Real-world dirty inputs observed in production screenshots
const dirtyCases = [
  // Applied Sciences
  ['Faculty Of Applied Sciences', 'Faculty of Applied Sciences'],
  ['FACULTY OF APPLIED SCIENCES', 'Faculty of Applied Sciences'],
  ['Faculty of applied science', 'Faculty of Applied Sciences'],
  ['Applied Sciences', 'Faculty of Applied Sciences'],
  ['Applied science', 'Faculty of Applied Sciences'],
  ['  applied   sciences  ', 'Faculty of Applied Sciences'],
  ['Computer Science', 'Faculty of Applied Sciences'],
  ['ICT', 'Faculty of Applied Sciences'],
  ['Btech Information Technology', 'Faculty of Applied Sciences'],
  ['B.Tech Information Technology', 'Faculty of Applied Sciences'],
  ['Information Technology', 'Faculty of Applied Sciences'],

  // Applied Arts and Technology
  ['FACULTY OF APPLIED ARTS AND TECHNOLOGY', 'Faculty of Applied Arts and Technology'],
  ['Applied Arts And Technology', 'Faculty of Applied Arts and Technology'],
  ['Applied Arts & Technology', 'Faculty of Applied Arts and Technology'],
  ['Applied Arts', 'Faculty of Applied Arts and Technology'],

  // Built and Natural Environment
  ['Faculty of Built and Natural Environment', 'Faculty of Built and Natural Environment'],
  ['Built and Natural Environment', 'Faculty of Built and Natural Environment'],
  ['Built & Natural Environment', 'Faculty of Built and Natural Environment'],
  ['Built Environment', 'Faculty of Built and Natural Environment'],

  // Business Studies
  ['Faculty of Business Studies', 'Faculty of Business Studies'],
  ['Business Studies', 'Faculty of Business Studies'],
  ['Business', 'Faculty of Business Studies'],

  // Engineering
  ['Faculty of Engineering', 'Faculty of Engineering'],
  ['Engineering', 'Faculty of Engineering'],
  ['Faculty Of Mechanical Engineering', 'Faculty of Engineering'],
  ['Faculty Of Electrical And Electronic Engineering', 'Faculty of Engineering'],
  ['Electricals And Electronic Engineering', 'Faculty of Engineering'],
  ['Oil And Gas', 'Faculty of Engineering'],
  ['Oil & Gas', 'Faculty of Engineering'],
  ['Welding And Fabrication', 'Faculty of Engineering'],

  // Health and Allied Sciences
  ['Faculty of Health and Allied Sciences', 'Faculty of Health and Allied Sciences'],
  ['Health and Allied Sciences', 'Faculty of Health and Allied Sciences'],
  ['Health Sciences', 'Faculty of Health and Allied Sciences'],

  // School of Graduate Studies
  ['School of Graduate Studies', 'School of Graduate Studies'],
  ['Graduate Studies', 'School of Graduate Studies'],

  // Centre for Languages and Liberal Studies
  ['Centre for Languages and Liberal Studies', 'Centre for Languages and Liberal Studies'],
  ['Center for Languages and Liberal Studies', 'Centre for Languages and Liberal Studies'],
  ['Languages and Liberal Studies', 'Centre for Languages and Liberal Studies'],
];

for (const [raw, expected] of dirtyCases) {
  check(`dirty input: "${raw}"`, normalizeFaculty(raw), expected);
}

// 4. Empty, null, undefined, placeholder, and truly unmappable inputs
const unmappableInputs = [
  null,
  undefined,
  '',
  '   ',
  'Unknown',
  'unknown',
  'N/A',
  'None',
  '---',
  'Random Unrecognized Gibberish 123',
];

for (const raw of unmappableInputs) {
  check(`unmappable input: ${JSON.stringify(raw)}`, normalizeFaculty(raw), OTHER_FACULTY);
}

// 5. Department fallback when rawFaculty is dirty/empty/unknown
check('empty faculty + valid department', normalizeFaculty('', 'Civil Engineering'), 'Faculty of Engineering');
check('unknown faculty + valid department', normalizeFaculty('Unknown', 'Marketing'), 'Faculty of Business Studies');
check('null faculty + ICT department', normalizeFaculty(null, 'ICT'), 'Faculty of Applied Sciences');
check('unmappable faculty + unmappable department', normalizeFaculty('Unknown', 'N/A'), OTHER_FACULTY);

// 6. Disambiguation edge cases (substrings that could collide if ordering is wrong)
check('Biomedical Engineering -> Health (not Engineering)', normalizeFaculty('Biomedical Engineering'), 'Faculty of Health and Allied Sciences');
check('Construction Engineering -> Built & Natural Env (not Engineering)', normalizeFaculty('Construction Engineering and Management'), 'Faculty of Built and Natural Environment');
check('Plumbing and Gas -> Built & Natural Env (not Oil & Gas)', normalizeFaculty('Plumbing and Gas Technology'), 'Faculty of Built and Natural Environment');
check('MTech in Civil Engineering -> Graduate Studies', normalizeFaculty('MTech in Civil Engineering'), 'School of Graduate Studies');
check('Medical Laboratory -> Health (not Applied Sciences)', normalizeFaculty('Medical Laboratory Technology'), 'Faculty of Health and Allied Sciences');
check('Science Laboratory -> Applied Sciences (not Health)', normalizeFaculty('Science Laboratory Technology'), 'Faculty of Applied Sciences');

// 7. Short labels for all canonical faculties + OTHER_FACULTY (all <= 24 chars)
const allCanonical = [...ttuFaculties, OTHER_FACULTY];
for (const faculty of allCanonical) {
  const shortLabel = getShortFacultyLabel(faculty);
  assert.ok(
    shortLabel.length > 0 && shortLabel.length <= 24,
    `Short label for "${faculty}" must be 1..24 chars, got "${shortLabel}" (${shortLabel.length})`
  );
  passed += 1;
}

check('short label Applied Sciences', getShortFacultyLabel('Faculty of Applied Sciences'), 'Applied Sciences');
check('short label Applied Arts', getShortFacultyLabel('Faculty of Applied Arts and Technology'), 'Applied Arts & Tech');
check('short label Engineering', getShortFacultyLabel('Faculty of Engineering'), 'Engineering');
check('short label Business Studies', getShortFacultyLabel('Faculty of Business Studies'), 'Business Studies');
check('short label Built & Natural Env.', getShortFacultyLabel('Faculty of Built and Natural Environment'), 'Built & Natural Env.');
check('short label Health & Allied Sci.', getShortFacultyLabel('Faculty of Health and Allied Sciences'), 'Health & Allied Sci.');
check('short label Graduate Studies', getShortFacultyLabel('School of Graduate Studies'), 'Graduate Studies');
check('short label Languages & Liberal', getShortFacultyLabel('Centre for Languages and Liberal Studies'), 'Languages & Liberal');
check('short label Other / Unspecified', getShortFacultyLabel(OTHER_FACULTY), 'Other / Unspecified');

console.log(`All ${passed} faculty normalizer assertions passed!`);
