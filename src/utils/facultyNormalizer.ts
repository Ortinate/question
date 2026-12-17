import { ttuFaculties, ttuStructure } from '../data/ttuList.ts';

export const OTHER_FACULTY = 'Other / Unspecified';

const PLACEHOLDER_VALUES = new Set([
    'unknown',
    'na',
    'n a',
    'none',
    'nil',
    'null',
    'undefined',
    'unspecified',
    'other',
]);

const SHORT_FACULTY_LABELS: Record<string, string> = {
    'Faculty of Applied Sciences': 'Applied Sciences',
    'Faculty of Applied Arts and Technology': 'Applied Arts & Tech',
    'Faculty of Engineering': 'Engineering',
    'Faculty of Business Studies': 'Business Studies',
    'Faculty of Built and Natural Environment': 'Built & Natural Env.',
    'Faculty of Health and Allied Sciences': 'Health & Allied Sci.',
    'School of Graduate Studies': 'Graduate Studies',
    'Centre for Languages and Liberal Studies': 'Languages & Liberal',
    [OTHER_FACULTY]: OTHER_FACULTY,
};

const FACULTY_PREFIX_REGEX = /^(faculty of|school of|centre for|center for|department of|dept of)\s+/;

function cleanText(value: string): string {
    return value
        .toLowerCase()
        .replace(/&/g, ' and ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function stripLeadingPrefix(cleaned: string): string {
    return cleaned.replace(FACULTY_PREFIX_REGEX, '').trim();
}

// Build exact canonical faculty lookup (full name + prefix-stripped name)
const canonicalFacultyLookup = new Map<string, string>();
for (const faculty of ttuFaculties) {
    const cleaned = cleanText(faculty);
    canonicalFacultyLookup.set(cleaned, faculty);
    canonicalFacultyLookup.set(stripLeadingPrefix(cleaned), faculty);
}

// Build exact canonical department -> faculty lookup from ttuStructure
// Iterate in reverse or explicitly prefer Centre for Languages and Liberal Studies for "Liberal Studies"
const canonicalDepartmentLookup = new Map<string, string>();
for (const [faculty, departments] of Object.entries(ttuStructure)) {
    for (const department of departments) {
        const cleanedDept = cleanText(department);
        if (!canonicalDepartmentLookup.has(cleanedDept) || faculty === 'Centre for Languages and Liberal Studies') {
            canonicalDepartmentLookup.set(cleanedDept, faculty);
        }
    }
}

// Ordered from most specific / disambiguated to most general
const KEYWORD_RULES: ReadonlyArray<{ faculty: string; pattern: RegExp }> = [
    {
        // Check Graduate Studies first so MTech programs don't fall into Engineering / Applied Arts
        faculty: 'School of Graduate Studies',
        pattern: /\b(graduate studies|graduate school|postgraduate|post graduate|mtech|m tech|master of|masters|phd|sgs)\b/,
    },
    {
        // Check Health before Engineering (Biomedical Engineering) and Applied Sciences (Medical Laboratory)
        faculty: 'Faculty of Health and Allied Sciences',
        pattern: /\b(health and allied|health sciences?|allied health|allied sciences?|medical lab(oratory)?|med lab|dispensing|biomedical|pharmacy|pharmaceutical|nursing|public health|fhas)\b/,
    },
    {
        // Check Built & Natural Environment before Engineering (Construction Engineering, Plumbing and Gas)
        faculty: 'Faculty of Built and Natural Environment',
        pattern: /\b(built and natural|built environment|natural environment|building technology|construction engineering|construction management|construction technology|interior design|real estate|estate management|plumbing|wood technology|architectural|architecture|quantity surveying|fbne)\b/,
    },
    {
        // Check Applied Arts before Applied Sciences
        faculty: 'Faculty of Applied Arts and Technology',
        pattern: /\b(applied arts?|graphic design|ceramics|textiles?|fashion|sculpture|industrial painting|visual arts?|commercial arts?|faat)\b/,
    },
    {
        faculty: 'Centre for Languages and Liberal Studies',
        pattern: /\b(languages? and liberal|centre for languages?|center for languages?|liberal studies|african studies|communication skills|languages?|clls)\b/,
    },
    {
        faculty: 'Faculty of Business Studies',
        pattern: /\b(business studies|business|accounting|accountancy|marketing|procurement|supply chain|purchasing|secretaryship|management studies|banking|finance|human resource|fbs)\b/,
    },
    {
        faculty: 'Faculty of Applied Sciences',
        pattern: /\b(applied sciences?|computer science|comp sci|information and communication technology|information technology|ict|statistics|actuarial|hotel|catering|hospitality|institutional management|hcim|mathematics|maths|science lab(oratory)?|slt|tourism|software engineering|cyber\s?security|data science|fas)\b/,
    },
    {
        faculty: 'Faculty of Engineering',
        pattern: /\b(engineering|mechanical|electricals?|electronic|civil|automotive|chemical|renewable energy|petroleum|oil and gas|welding|fabrication|foe)\b/,
    },
];

function matchFacultyText(raw?: string | null): string | null {
    if (!raw) {
        return null;
    }

    const cleaned = cleanText(raw);
    if (!cleaned || PLACEHOLDER_VALUES.has(cleaned)) {
        return null;
    }

    const directFaculty = canonicalFacultyLookup.get(cleaned);
    if (directFaculty) {
        return directFaculty;
    }

    const stripped = stripLeadingPrefix(cleaned);
    if (stripped) {
        const strippedFaculty = canonicalFacultyLookup.get(stripped);
        if (strippedFaculty) {
            return strippedFaculty;
        }
    }

    const exactDepartmentFaculty = canonicalDepartmentLookup.get(cleaned) ?? canonicalDepartmentLookup.get(stripped);
    if (exactDepartmentFaculty) {
        return exactDepartmentFaculty;
    }

    for (const rule of KEYWORD_RULES) {
        if (rule.pattern.test(cleaned)) {
            return rule.faculty;
        }
    }

    return null;
}

/**
 * Normalizes messy free-text student faculty (and optional department fallback)
 * into one of the 8 canonical `ttuFaculties` or `OTHER_FACULTY`.
 */
export function normalizeFaculty(
    rawFaculty?: string | null,
    rawDepartment?: string | null
): string {
    return matchFacultyText(rawFaculty) ?? matchFacultyText(rawDepartment) ?? OTHER_FACULTY;
}

/**
 * Returns a concise (<= 24 char) display label for chart axes and compact UI badges.
 */
export function getShortFacultyLabel(canonicalFaculty: string): string {
    const direct = SHORT_FACULTY_LABELS[canonicalFaculty];
    if (direct) {
        return direct;
    }

    const normalized = normalizeFaculty(canonicalFaculty);
    return SHORT_FACULTY_LABELS[normalized] ?? OTHER_FACULTY;
}
