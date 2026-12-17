import React from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    LabelList,
    ReferenceLine,
} from 'recharts';
import type { QuestionnaireData } from '../../types';
import { normalizeFaculty, getShortFacultyLabel } from '../../utils/facultyNormalizer';

interface ChartProps {
    data: { data: QuestionnaireData }[];
}

interface GpaDatum {
    faculty: string;
    shortName: string;
    avgGpa: number;
    count: number;
    label: string;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: ReadonlyArray<{ payload: GpaDatum }>;
}

function getGpaColor(avgGpa: number): string {
    if (avgGpa >= 3.6) return '#059669';
    if (avgGpa >= 3.0) return '#2563eb';
    if (avgGpa >= 2.5) return '#d97706';
    return '#dc2626';
}

const GpaTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) {
        return null;
    }

    const item = payload[0].payload;
    return (
        <div
            style={{
                backgroundColor: '#ffffff',
                borderRadius: '0.75rem',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px -2px rgb(15 23 42 / 0.12)',
                padding: '0.625rem 0.875rem',
                maxWidth: '260px',
            }}
        >
            <div
                style={{
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    color: '#0f172a',
                    marginBottom: '0.25rem',
                    lineHeight: 1.35,
                }}
            >
                {item.faculty}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                Avg GPA:{' '}
                <strong style={{ color: getGpaColor(item.avgGpa) }}>
                    {item.avgGpa.toFixed(2)}
                </strong>{' '}
                <span style={{ color: '#64748b' }}>(n={item.count})</span>
            </div>
        </div>
    );
};

export const CorrelationChart: React.FC<ChartProps> = ({ data }) => {
    let overallTotalGpa = 0;
    let overallValidCount = 0;

    const facultyStats: Record<string, { totalGpa: number; count: number }> = {};

    data.forEach((curr) => {
        const gpa = parseFloat(curr.data.gpa);
        if (!Number.isFinite(gpa) || gpa <= 0 || gpa > 5) {
            return;
        }

        const faculty = normalizeFaculty(curr.data.faculty, curr.data.department);
        if (!facultyStats[faculty]) {
            facultyStats[faculty] = { totalGpa: 0, count: 0 };
        }

        facultyStats[faculty].totalGpa += gpa;
        facultyStats[faculty].count += 1;
        overallTotalGpa += gpa;
        overallValidCount += 1;
    });

    const chartData: GpaDatum[] = Object.entries(facultyStats)
        .filter(([, stats]) => stats.count > 0)
        .map(([faculty, stats]) => {
            const avgGpa = Number((stats.totalGpa / stats.count).toFixed(2));
            return {
                faculty,
                shortName: getShortFacultyLabel(faculty),
                avgGpa,
                count: stats.count,
                label: `${avgGpa.toFixed(2)} (n=${stats.count})`,
            };
        })
        .sort((a, b) => b.avgGpa - a.avgGpa || b.count - a.count || a.shortName.localeCompare(b.shortName));

    if (chartData.length === 0 || overallValidCount === 0) {
        return (
            <div
                style={{
                    textAlign: 'center',
                    color: '#64748b',
                    padding: '2.5rem 1rem',
                    fontSize: '0.875rem',
                }}
            >
                No valid GPA data available
            </div>
        );
    }

    const overallAvgGpa = Number((overallTotalGpa / overallValidCount).toFixed(2));
    const chartHeight = Math.max(260, chartData.length * 42 + 44);

    return (
        <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart
                layout="vertical"
                data={chartData}
                margin={{ top: 24, right: 86, left: 8, bottom: 8 }}
            >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis
                    type="number"
                    domain={[0, 5]}
                    ticks={[0, 1, 2, 3, 4, 5]}
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                />
                <YAxis
                    type="category"
                    dataKey="shortName"
                    width={155}
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                />
                <Tooltip cursor={{ fill: '#f8fafc' }} content={<GpaTooltip />} />
                <ReferenceLine
                    x={overallAvgGpa}
                    stroke="#f59e0b"
                    strokeDasharray="4 4"
                    strokeWidth={2}
                    label={{
                        value: `Avg ${overallAvgGpa.toFixed(2)}`,
                        position: 'top',
                        fill: '#b45309',
                        fontSize: 11,
                        fontWeight: 600,
                    }}
                />
                <Bar dataKey="avgGpa" radius={[0, 6, 6, 0]} barSize={24}>
                    {chartData.map((entry) => (
                        <Cell key={entry.faculty} fill={getGpaColor(entry.avgGpa)} />
                    ))}
                    <LabelList
                        dataKey="label"
                        position="right"
                        offset={8}
                        fill="#334155"
                        fontSize={12}
                        fontWeight={600}
                    />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
};
