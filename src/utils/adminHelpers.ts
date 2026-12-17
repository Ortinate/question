import type { QuestionnaireData } from '../types/index.ts';
import { normalizeFaculty } from './facultyNormalizer.ts';

export interface Submission {
    id: number;
    created_at: string;
    data: QuestionnaireData;
}

export type SortField = 'date' | 'name' | 'gpa';
export type SortOrder = 'asc' | 'desc';

export interface FilterAndSortOptions {
    searchTerm: string;
    facultyFilter: string;
    startDate: string;
    endDate: string;
    flaggedOnly: boolean;
    flaggedIds: ReadonlyArray<number>;
    sortField: SortField;
    sortOrder: SortOrder;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CSV_FORMULA_PREFIX_RE = /^[=+\-@]/;

/**
 * Safely parses a JSON string, returning `fallback` on null, empty, or malformed input.
 */
export function safeParseJson<T>(raw: string | null, fallback: T): T {
    if (raw === null || raw.trim() === '') {
        return fallback;
    }

    try {
        const parsed: unknown = JSON.parse(raw);
        if (parsed === null || parsed === undefined) {
            return fallback;
        }
        if (Array.isArray(fallback) && !Array.isArray(parsed)) {
            return fallback;
        }
        return parsed as T;
    } catch {
        return fallback;
    }
}

function parseLocalDateParts(dateStr: string): { year: number; month: number; day: number } | null {
    const match = ISO_DATE_RE.exec(dateStr.trim());
    if (!match) {
        return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    const probe = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (
        probe.getFullYear() !== year ||
        probe.getMonth() !== month - 1 ||
        probe.getDate() !== day
    ) {
        return null;
    }

    return { year, month, day };
}

/**
 * Parses a `YYYY-MM-DD` string as local `00:00:00.000` (avoiding UTC midnight shift).
 */
export function parseLocalDateStart(dateStr: string): Date | null {
    const parts = parseLocalDateParts(dateStr);
    if (!parts) {
        return null;
    }
    return new Date(parts.year, parts.month - 1, parts.day, 0, 0, 0, 0);
}

/**
 * Parses a `YYYY-MM-DD` string as local `23:59:59.999` (avoiding UTC midnight shift).
 */
export function parseLocalDateEnd(dateStr: string): Date | null {
    const parts = parseLocalDateParts(dateStr);
    if (!parts) {
        return null;
    }
    return new Date(parts.year, parts.month - 1, parts.day, 23, 59, 59, 999);
}

/**
 * Averages only finite numeric GPAs in the valid `(0, 5]` range.
 * Returns `{ average: '0.00', validCount: 0 }` when no valid GPAs exist.
 */
export function computeAverageGpa(
    submissions: ReadonlyArray<{ data?: Partial<QuestionnaireData> | null }>
): { average: string; validCount: number } {
    let sum = 0;
    let validCount = 0;

    for (const sub of submissions) {
        const raw = sub.data?.gpa;
        if (raw === null || raw === undefined) {
            continue;
        }
        const trimmed = String(raw).trim();
        if (trimmed === '') {
            continue;
        }
        const numeric = Number(trimmed);
        if (Number.isFinite(numeric) && numeric > 0 && numeric <= 5) {
            sum += numeric;
            validCount += 1;
        }
    }

    return {
        average: validCount > 0 ? (sum / validCount).toFixed(2) : '0.00',
        validCount,
    };
}

/**
 * Null-safe filtering and sorting of `Submission` records using local date boundaries
 * and canonical faculty normalization.
 */
export function filterAndSortSubmissions<
    T extends { id: number; created_at: string; data?: Partial<QuestionnaireData> | null }
>(submissions: ReadonlyArray<T>, options: FilterAndSortOptions): T[] {
    const startBound = options.startDate ? parseLocalDateStart(options.startDate) : null;
    const endBound = options.endDate ? parseLocalDateEnd(options.endDate) : null;
    const normalizedSearch = options.searchTerm.trim().toLowerCase();
    const flaggedSet = options.flaggedOnly ? new Set(options.flaggedIds) : null;

    const filtered = submissions.filter((sub) => {
        if (flaggedSet && !flaggedSet.has(sub.id)) {
            return false;
        }

        if (startBound || endBound) {
            const subTime = new Date(sub.created_at).getTime();
            if (!Number.isFinite(subTime)) {
                return false;
            }
            if (startBound && subTime < startBound.getTime()) {
                return false;
            }
            if (endBound && subTime > endBound.getTime()) {
                return false;
            }
        }

        if (normalizedSearch) {
            const name = (sub.data?.name ?? '').toLowerCase();
            const department = (sub.data?.department ?? '').toLowerCase();
            if (!name.includes(normalizedSearch) && !department.includes(normalizedSearch)) {
                return false;
            }
        }

        if (options.facultyFilter !== '') {
            const canonicalFaculty = normalizeFaculty(sub.data?.faculty, sub.data?.department);
            if (canonicalFaculty !== options.facultyFilter) {
                return false;
            }
        }

        return true;
    });

    const direction = options.sortOrder === 'asc' ? 1 : -1;

    return filtered.sort((a, b) => {
        let valA: string | number;
        let valB: string | number;

        if (options.sortField === 'name') {
            valA = (a.data?.name ?? '').toLowerCase();
            valB = (b.data?.name ?? '').toLowerCase();
        } else if (options.sortField === 'gpa') {
            const parsedA = parseFloat(a.data?.gpa ?? '');
            const parsedB = parseFloat(b.data?.gpa ?? '');
            valA = Number.isFinite(parsedA) ? parsedA : 0;
            valB = Number.isFinite(parsedB) ? parsedB : 0;
        } else {
            const timeA = new Date(a.created_at).getTime();
            const timeB = new Date(b.created_at).getTime();
            valA = Number.isFinite(timeA) ? timeA : 0;
            valB = Number.isFinite(timeB) ? timeB : 0;
        }

        if (valA < valB) return -1 * direction;
        if (valA > valB) return 1 * direction;
        return 0;
    });
}

/**
 * Escapes a single CSV cell:
 * - Empty/null/undefined/whitespace -> `"-"`
 * - Collapses newlines to single spaces and trims
 * - Neutralizes Excel/Sheets formula injection (`=`, `+`, `-`, `@` prefix)
 * - Escapes internal double quotes and wraps in `"..."`
 */
export function escapeCsvCell(value: string | number | undefined | null): string {
    if (value === null || value === undefined) {
        return '"-"';
    }

    const singleLine = String(value).replace(/[\r\n]+/g, ' ').trim();
    if (singleLine === '') {
        return '"-"';
    }

    const neutralized = CSV_FORMULA_PREFIX_RE.test(singleLine)
        ? `'${singleLine}`
        : singleLine;

    const escaped = neutralized.replace(/"/g, '""');
    return `"${escaped}"`;
}

const CSV_HEADERS: ReadonlyArray<string> = [
    'ID', 'Date Submitted',
    'Student Name', 'Age', 'Gender', 'Faculty', 'Department', 'Degree Program', 'Year of Study', 'GPA',
    "Father's Education", "Mother's Education", "Father's Occupation", "Mother's Occupation", 'Family Business', 'Business Type', 'Self Employed (Family)', 'Financial Stability', 'Financial Support',
    'Skill: Technical', 'Skill: Problem Solving', 'Skill: Communication', 'Skill: Teamwork', 'Skill: Digital Literacy', 'Skill: Project Management', 'Skill: Leadership',
    'Internships Completed', 'Professional Certifications', 'Certification Details', 'Industry Trends Awareness',
    'Primary Career Goal', 'Employer Preference', 'Expected Salary', 'Willingness to Relocate', 'Job Stability Importance',
    'Entrepreneurial: Skills', 'Entrepreneurial: Opportunities', 'Entrepreneurial: Challenges', 'Entrepreneurial: Resources', 'Entrepreneurial: Risks',
    'Career Services Usage', 'Professional Network', 'University Preparation',
    'Primary Employment Barrier', 'Top Success Factor',
];

/**
 * Builds a complete CSV string for the given submissions, using normalized canonical
 * faculties and OWASP-safe CSV cell escaping.
 */
export function buildSubmissionsCsv(
    submissions: ReadonlyArray<{ id: number; created_at: string; data?: Partial<QuestionnaireData> | null }>
): string {
    const csvRows: string[] = [CSV_HEADERS.map((header) => `"${header}"`).join(',')];

    for (const sub of submissions) {
        const data = sub.data ?? {};
        const parsedDate = new Date(sub.created_at);
        const formattedDate = Number.isFinite(parsedDate.getTime())
            ? parsedDate.toLocaleString()
            : sub.created_at;

        const row = [
            escapeCsvCell(sub.id),
            escapeCsvCell(formattedDate),
            escapeCsvCell(data.name),
            escapeCsvCell(data.age),
            escapeCsvCell(data.gender),
            escapeCsvCell(normalizeFaculty(data.faculty, data.department)),
            escapeCsvCell(data.department),
            escapeCsvCell(data.degreeProgram),
            escapeCsvCell(data.currentYear),
            escapeCsvCell(data.gpa),

            escapeCsvCell(data.fatherEducation),
            escapeCsvCell(data.motherEducation),
            escapeCsvCell(data.fatherOccupation),
            escapeCsvCell(data.motherOccupation),
            escapeCsvCell(data.familyBusiness),
            escapeCsvCell(data.familyBusinessType),
            escapeCsvCell(data.familySelfEmployed),
            escapeCsvCell(data.familyFinancialStability),
            escapeCsvCell(data.familyFinancialSupport),

            escapeCsvCell(data.skills?.technical),
            escapeCsvCell(data.skills?.problemSolving),
            escapeCsvCell(data.skills?.communication),
            escapeCsvCell(data.skills?.teamwork),
            escapeCsvCell(data.skills?.digitalLiteracy),
            escapeCsvCell(data.skills?.projectManagement),
            escapeCsvCell(data.skills?.leadership),

            escapeCsvCell(data.internships),
            escapeCsvCell(data.certifications),
            escapeCsvCell(data.certificationsList),
            escapeCsvCell(data.industryTrends),

            escapeCsvCell(data.careerGoal === 'Other' ? data.careerGoalOther : data.careerGoal),
            escapeCsvCell(data.employerPreference),
            escapeCsvCell(data.salaryRange),
            escapeCsvCell(data.relocation),
            escapeCsvCell(data.jobStability),

            escapeCsvCell(data.entrepreneurship?.skills),
            escapeCsvCell(data.entrepreneurship?.opportunities),
            escapeCsvCell(data.entrepreneurship?.challenges),
            escapeCsvCell(data.entrepreneurship?.resources),
            escapeCsvCell(data.entrepreneurship?.risks),

            escapeCsvCell(data.careerServices),
            escapeCsvCell(data.professionalNetwork),
            escapeCsvCell(data.universityPreparation),

            escapeCsvCell(data.employmentBarrier === 'Other' ? data.employmentBarrierOther : data.employmentBarrier),
            escapeCsvCell(data.employmentFactor === 'Other' ? data.employmentFactorOther : data.employmentFactor),
        ];

        csvRows.push(row.join(','));
    }

    return csvRows.join('\n');
}

/**
 * Clamps a 1-based page index into `[1, totalPages]`, returning `1` when `totalItems <= 0`.
 */
export function clampPage(currentPage: number, totalItems: number, itemsPerPage: number): number {
    if (totalItems <= 0 || itemsPerPage <= 0) {
        return 1;
    }

    const totalPages = Math.ceil(totalItems / itemsPerPage);
    if (!Number.isFinite(currentPage) || currentPage < 1) {
        return 1;
    }

    return Math.min(Math.floor(currentPage), totalPages);
}
