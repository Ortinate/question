import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
    Download,
    RefreshCw,
    LogOut,
    Search,
    Trash2,
    ChevronLeft,
    ChevronRight,
    Star,
    ArrowUp,
    ArrowDown,
    ArrowUpDown,
} from 'lucide-react';
import { ResponseDetailModal } from './ResponseDetailModal';
import { FacultyBarChart } from './charts/FacultyBarChart';
import { CareerIntentionsPieChart } from './charts/CareerIntentionsPieChart';
import { TimelineChart } from './charts/TimelineChart';
import { CorrelationChart } from './charts/CorrelationChart';
import { normalizeFaculty } from '../utils/facultyNormalizer';
import {
    buildSubmissionsCsv,
    clampPage,
    computeAverageGpa,
    filterAndSortSubmissions,
    safeParseJson,
    type SortField,
    type SortOrder,
    type Submission,
} from '../utils/adminHelpers';

const SUPABASE_PAGE_SIZE = 1000;

export const AdminDashboard: React.FC = () => {
    const [submissions, setSubmissions] = useState<Submission[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const handleLogout = async () => {
        await supabase.auth.signOut();
    };

    const fetchSubmissions = async () => {
        setLoading(true);
        setError('');

        try {
            const allSubmissions: Submission[] = [];
            let from = 0;

            while (true) {
                const { data, error: fetchError } = await supabase
                    .from('questionnaire_responses')
                    .select('*')
                    .order('created_at', { ascending: false })
                    .order('id', { ascending: false })
                    .range(from, from + SUPABASE_PAGE_SIZE - 1);

                if (fetchError) throw fetchError;

                const batch = (data as Submission[] | null) ?? [];
                allSubmissions.push(...batch);

                if (batch.length < SUPABASE_PAGE_SIZE) {
                    break;
                }
                from += SUPABASE_PAGE_SIZE;
            }

            setSubmissions(allSubmissions);
        } catch (err: unknown) {
            console.error('Error fetching submissions:', err);
            // Fallback for demo if Supabase isn't connected
            const localData = localStorage.getItem('questionnaire_submissions');
            if (localData) {
                setSubmissions(safeParseJson<Submission[]>(localData, []));
            } else {
                setError('Could not fetch data. Please ensure Supabase is connected.');
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSubmissions();
    }, []);

    const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [facultyFilter, setFacultyFilter] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [flaggedOnly, setFlaggedOnly] = useState(false);
    const [sortField, setSortField] = useState<SortField>('date');
    const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const [flaggedIds, setFlaggedIds] = useState<number[]>(() => {
        const saved = localStorage.getItem('admin_flagged_submissions');
        return safeParseJson<number[]>(saved, []);
    });

    const toggleFlag = (id: number) => {
        setFlaggedIds(prev => {
            const newFlags = prev.includes(id) ? prev.filter(fid => fid !== id) : [...prev, id];
            localStorage.setItem('admin_flagged_submissions', JSON.stringify(newFlags));
            return newFlags;
        });
    };

    const handleSort = (field: SortField) => {
        if (sortField === field) {
            setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortOrder(field === 'name' ? 'asc' : 'desc');
        }
    };

    const clearAllFilters = () => {
        setStartDate('');
        setEndDate('');
        setFacultyFilter('');
        setSearchTerm('');
        setFlaggedOnly(false);
        setCurrentPage(1);
    };

    const getAriaSort = (field: SortField): 'ascending' | 'descending' | 'none' => {
        if (sortField !== field) return 'none';
        return sortOrder === 'asc' ? 'ascending' : 'descending';
    };

    const renderSortIcon = (field: SortField) => {
        if (sortField !== field) {
            return <ArrowUpDown className="w-3 h-3 text-gray-400" aria-hidden="true" />;
        }
        return sortOrder === 'asc' ? (
            <ArrowUp className="w-3 h-3 text-[var(--primary)]" aria-hidden="true" />
        ) : (
            <ArrowDown className="w-3 h-3 text-[var(--primary)]" aria-hidden="true" />
        );
    };

    // Extract unique canonical faculties for the dropdown filter
    const uniqueFaculties = Array.from(
        new Set(submissions.map(s => normalizeFaculty(s.data?.faculty, s.data?.department)))
    ).filter(Boolean).sort();

    // Filter, Sort, and Paginate
    const filteredSubmissions = filterAndSortSubmissions(submissions, {
        searchTerm,
        facultyFilter,
        startDate,
        endDate,
        flaggedOnly,
        flaggedIds,
        sortField,
        sortOrder,
    });

    const hasActiveFilters = Boolean(startDate || endDate || facultyFilter || searchTerm || flaggedOnly);
    const averageGpa = computeAverageGpa(filteredSubmissions);
    const latestTimestamp = filteredSubmissions.reduce((max, sub) => {
        const ts = new Date(sub.created_at).getTime();
        return Number.isFinite(ts) && ts > max ? ts : max;
    }, -Infinity);
    const latestSubmissionDate =
        latestTimestamp > -Infinity ? new Date(latestTimestamp).toLocaleDateString() : 'N/A';

    const totalPages = Math.ceil(filteredSubmissions.length / itemsPerPage);
    const safeCurrentPage = clampPage(currentPage, filteredSubmissions.length, itemsPerPage);
    const paginatedSubmissions = filteredSubmissions.slice(
        (safeCurrentPage - 1) * itemsPerPage,
        safeCurrentPage * itemsPerPage
    );

    const handleDelete = async (id: number) => {
        if (!window.confirm('Are you sure you want to delete this submission?')) return;

        try {
            const { error } = await supabase
                .from('questionnaire_responses')
                .delete()
                .eq('id', id);

            if (error) throw error;

            // Update local state
            setSubmissions(submissions.filter(sub => sub.id !== id));
        } catch (err: unknown) {
            console.error('Error deleting submission:', err);

            // Fallback for local demo
            const localData = localStorage.getItem('questionnaire_submissions');
            if (localData) {
                const parsed = safeParseJson<Submission[]>(localData, []);
                const updated = parsed.filter((sub: Submission) => sub.id !== id);
                localStorage.setItem('questionnaire_submissions', JSON.stringify(updated));
                setSubmissions(updated);
            } else {
                alert('Failed to delete submission');
            }
        }
    };

    const exportToCSV = () => {
        if (filteredSubmissions.length === 0) return;

        const csvContent = buildSubmissionsCsv(filteredSubmissions);
        // Add UTF-8 BOM for Excel compatibility
        const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'questionnaire_submissions.csv');
        document.body.appendChild(link);
        link.click();

        // Clean up
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="dashboard-container">
            <div className="dashboard-header">
                <div>
                    <h2 className="section-title text-3xl">Survey Submissions</h2>
                    <p className="text-gray-500 mt-1">Manage and view student questionnaire responses</p>
                </div>
                <div className="dashboard-actions">
                    <button onClick={fetchSubmissions} className="btn btn-secondary shadow-sm" title="Refresh">
                        <RefreshCw className="icon-sm" /> Refresh
                    </button>
                    <button onClick={exportToCSV} className="btn btn-primary shadow-lg" title="Export CSV">
                        <Download className="icon-sm" /> Export CSV
                    </button>
                    <button onClick={handleLogout} className="btn btn-secondary text-red-600 border-red-200 hover:bg-red-50 shadow-sm" title="Logout">
                        <LogOut className="icon-sm" /> Logout
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            {!loading && !error && (
                <>
                    <div className="dashboard-stats-grid">
                        <div className="stat-card">
                            <p className="stat-label">Total Responses</p>
                            <p className="stat-value">{filteredSubmissions.length}</p>
                            {filteredSubmissions.length !== submissions.length && (
                                <span className="stat-meta">of {submissions.length} total</span>
                            )}
                        </div>
                        <div className="stat-card">
                            <p className="stat-label">Latest Submission</p>
                            <p className="stat-subtext">{latestSubmissionDate}</p>
                        </div>
                        <div className="stat-card">
                            <p className="stat-label">Average GPA</p>
                            <p className="stat-value-secondary">{averageGpa.average}</p>
                            {averageGpa.validCount < filteredSubmissions.length && (
                                <span className="stat-meta">n={averageGpa.validCount}</span>
                            )}
                        </div>
                    </div>

                    {/* Charts Section */}
                    {submissions.length > 0 && (
                        <div className="chart-grid">
                            <div className="chart-card chart-card-full">
                                <div className="chart-card-header">
                                    <h3 className="chart-title">Submission Timeline</h3>
                                    <p className="chart-subtitle">Daily response volume over time</p>
                                </div>
                                <div className="chart-body">
                                    <TimelineChart data={filteredSubmissions} />
                                </div>
                            </div>
                            <div className="chart-card">
                                <div className="chart-card-header">
                                    <h3 className="chart-title">Responses by Faculty</h3>
                                    <p className="chart-subtitle">Grouped into canonical TTU faculties</p>
                                </div>
                                <div className="chart-body">
                                    <FacultyBarChart data={filteredSubmissions} />
                                </div>
                            </div>
                            <div className="chart-card">
                                <div className="chart-card-header">
                                    <h3 className="chart-title">Career Intentions</h3>
                                    <p className="chart-subtitle">Post-graduation goal distribution</p>
                                </div>
                                <div className="chart-body">
                                    <CareerIntentionsPieChart data={filteredSubmissions} />
                                </div>
                            </div>
                            <div className="chart-card chart-card-full">
                                <div className="chart-card-header">
                                    <h3 className="chart-title">Average GPA by Faculty</h3>
                                    <p className="chart-subtitle">Mean self-reported GPA (0–5 scale) with sample size and overall average</p>
                                </div>
                                <div className="chart-body">
                                    <CorrelationChart data={filteredSubmissions} />
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {loading ? (
                <div className="empty-state">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--primary)] mx-auto"></div>
                    <p className="mt-4 text-gray-500">Loading submissions...</p>
                </div>
            ) : error ? (
                <div className="bg-red-50 text-red-600 p-6 rounded-xl border border-red-200 text-center shadow-sm">
                    {error}
                </div>
            ) : submissions.length === 0 ? (
                <div className="empty-state">
                    <div className="mb-4 bg-gray-50 p-4 rounded-full inline-block">
                        <Download className="w-8 h-8 text-gray-400" />
                    </div>
                    <p className="text-lg">No submissions found yet.</p>
                </div>
            ) : (
                <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200 flex flex-col">
                    {/* Search and Filter Bar */}
                    <div className="search-toolbar">
                        {/* Search Input */}
                        <div className="search-container">
                            <Search className="search-icon" />
                            <input
                                type="text"
                                placeholder="Search Name or Department..."
                                className="search-input"
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />
                        </div>
                        
                        {/* Filters */}
                        <div className="filter-controls">
                            {/* Date Group */}
                            <div className="date-filter-group">
                                <span className="filter-label">From</span>
                                <input 
                                    type="date" 
                                    className="date-input"
                                    value={startDate}
                                    onChange={(e) => {
                                        setStartDate(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                />
                                <div className="filter-divider"></div>
                                <span className="filter-label">To</span>
                                <input 
                                    type="date" 
                                    className="date-input"
                                    value={endDate}
                                    onChange={(e) => {
                                        setEndDate(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                />
                            </div>

                            {/* Faculty Dropdown */}
                            <select 
                                className="select filter-select"
                                value={facultyFilter}
                                onChange={(e) => {
                                    setFacultyFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                            >
                                <option value="">All Faculties</option>
                                {uniqueFaculties.map(fac => (
                                    <option key={fac} value={fac}>{fac}</option>
                                ))}
                            </select>

                            {/* Flagged-Only Toggle */}
                            <button
                                type="button"
                                onClick={() => {
                                    setFlaggedOnly((prev) => !prev);
                                    setCurrentPage(1);
                                }}
                                className={`btn-flag-filter ${flaggedOnly ? 'active' : ''}`}
                                aria-pressed={flaggedOnly}
                            >
                                <Star className="icon-sm" fill={flaggedOnly ? 'currentColor' : 'none'} />
                                Flagged ({flaggedIds.length})
                            </button>
                            
                            {/* Clear Button */}
                            {hasActiveFilters && (
                                <button 
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="btn-clear"
                                >
                                    Clear All
                                </button>
                            )}

                            <div className="pagination-stat">
                                {paginatedSubmissions.length} of {filteredSubmissions.length}
                            </div>
                        </div>
                    </div>

                    <div className="table-container">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th className="w-12 text-center">Fav</th>
                                    <th aria-sort={getAriaSort('date')}>
                                        <button
                                            type="button"
                                            className="th-sort-btn"
                                            onClick={() => handleSort('date')}
                                        >
                                            Date {renderSortIcon('date')}
                                        </button>
                                    </th>
                                    <th aria-sort={getAriaSort('name')}>
                                        <button
                                            type="button"
                                            className="th-sort-btn"
                                            onClick={() => handleSort('name')}
                                        >
                                            Name {renderSortIcon('name')}
                                        </button>
                                    </th>
                                    <th>Faculty</th>
                                    <th>Dept</th>
                                    <th>Program</th>
                                    <th aria-sort={getAriaSort('gpa')}>
                                        <button
                                            type="button"
                                            className="th-sort-btn"
                                            onClick={() => handleSort('gpa')}
                                        >
                                            GPA {renderSortIcon('gpa')}
                                        </button>
                                    </th>
                                    <th className="text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedSubmissions.map((sub) => {
                                    const isFlagged = flaggedIds.includes(sub.id);
                                    const gpaValue = parseFloat(sub.data?.gpa ?? '');
                                    return (
                                    <tr key={sub.id} className={`table-row-hover ${isFlagged ? 'row-flagged' : ''}`}>
                                        <td className="text-center">
                                            <button 
                                                type="button"
                                                onClick={() => toggleFlag(sub.id)}
                                                className={`btn-flag ${isFlagged ? 'active' : ''}`}
                                                title={isFlagged ? "Unflag" : "Flag this submission"}
                                            >
                                                <Star className="icon-sm" fill={isFlagged ? "currentColor" : "none"} />
                                            </button>
                                        </td>
                                        <td className="font-medium text-gray-600">
                                            {new Date(sub.created_at).toLocaleDateString()}
                                        </td>
                                        <td className="font-semibold text-gray-900">
                                            {sub.data?.name || '—'}
                                        </td>
                                        <td>{sub.data?.faculty || '—'}</td>
                                        <td>{sub.data?.department || '—'}</td>
                                        <td>{sub.data?.degreeProgram || '—'}</td>
                                        <td>
                                            <span className={`status-badge ${gpaValue >= 4.0 ? 'bg-green-100 text-green-800 border border-green-200' :
                                                gpaValue >= 3.0 ? 'bg-blue-100 text-blue-800 border border-blue-200' :
                                                    gpaValue >= 2.0 ? 'bg-orange-100 text-orange-800 border border-orange-200' :
                                                        'bg-gray-100 text-gray-800 border border-gray-200'
                                                }`}>
                                                {sub.data?.gpa || '—'}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="action-buttons justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedSubmission(sub)}
                                                    className="btn-icon btn-view"
                                                    title="View Details"
                                                >
                                                    View
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(sub.id)}
                                                    className="btn-icon btn-delete"
                                                    title="Delete"
                                                >
                                                    <Trash2 className="icon-sm" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                    );
                                })}
                                {paginatedSubmissions.length === 0 && (
                                    <tr>
                                        <td colSpan={8} className="text-center py-8 text-gray-500">
                                            <div className="flex flex-col items-center gap-3">
                                                <span>No submissions match the current filters.</span>
                                                {hasActiveFilters && (
                                                    <button
                                                        type="button"
                                                        onClick={clearAllFilters}
                                                        className="btn-clear"
                                                    >
                                                        Clear Filters
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="pagination-container">
                            <span className="text-sm text-gray-600">
                                Page {safeCurrentPage} of {totalPages}
                            </span>
                            <div className="pagination-controls">
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage(Math.max(safeCurrentPage - 1, 1))}
                                    disabled={safeCurrentPage === 1}
                                    className="btn-page"
                                >
                                    <ChevronLeft className="icon-sm" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCurrentPage(Math.min(safeCurrentPage + 1, totalPages))}
                                    disabled={safeCurrentPage === totalPages}
                                    className="btn-page"
                                >
                                    <ChevronRight className="icon-sm" />
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {selectedSubmission && (
                <ResponseDetailModal
                    isOpen={!!selectedSubmission}
                    onClose={() => setSelectedSubmission(null)}
                    data={selectedSubmission.data}
                    submissionDate={selectedSubmission.created_at}
                />
            )}
        </div>
    );
};
