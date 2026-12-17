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
} from 'recharts';
import type { QuestionnaireData } from '../../types';
import {
    normalizeFaculty,
    getShortFacultyLabel,
    OTHER_FACULTY,
} from '../../utils/facultyNormalizer';

interface ChartProps {
    data: { data: QuestionnaireData }[];
}

interface FacultyDatum {
    faculty: string;
    shortName: string;
    count: number;
    pct: number;
    label: string;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: ReadonlyArray<{ payload: FacultyDatum }>;
}

const NAVY_BLUE_RAMP = ['#003366', '#1d4ed8', '#2563eb', '#3b82f6'];
const OTHER_COLOR = '#94a3b8';

const FacultyTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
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
                <strong style={{ color: '#003366' }}>{item.count}</strong>{' '}
                {item.count === 1 ? 'response' : 'responses'} ({item.pct.toFixed(1)}% of total)
            </div>
        </div>
    );
};

export const FacultyBarChart: React.FC<ChartProps> = ({ data }) => {
    const facultyCounts: Record<string, number> = {};
    data.forEach((item) => {
        const canonical = normalizeFaculty(item.data.faculty, item.data.department);
        facultyCounts[canonical] = (facultyCounts[canonical] || 0) + 1;
    });

    const total = data.length;
    const chartData: FacultyDatum[] = Object.entries(facultyCounts)
        .map(([faculty, count]) => {
            const pct = total > 0 ? (count / total) * 100 : 0;
            return {
                faculty,
                shortName: getShortFacultyLabel(faculty),
                count,
                pct,
                label: `${count} (${Math.round(pct)}%)`,
            };
        })
        .sort((a, b) => {
            if (a.faculty === OTHER_FACULTY) return 1;
            if (b.faculty === OTHER_FACULTY) return -1;
            return b.count - a.count || a.shortName.localeCompare(b.shortName);
        });

    if (chartData.length === 0) {
        return (
            <div
                style={{
                    textAlign: 'center',
                    color: '#64748b',
                    padding: '2.5rem 1rem',
                    fontSize: '0.875rem',
                }}
            >
                No faculty distribution data available
            </div>
        );
    }

    const chartHeight = Math.max(260, chartData.length * 42 + 24);

    return (
        <ResponsiveContainer width="100%" height={chartHeight}>
            <BarChart
                layout="vertical"
                data={chartData}
                margin={{ top: 8, right: 76, left: 8, bottom: 8 }}
            >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" allowDecimals={false} hide />
                <YAxis
                    type="category"
                    dataKey="shortName"
                    width={155}
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                />
                <Tooltip cursor={{ fill: '#f8fafc' }} content={<FacultyTooltip />} />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={24}>
                    {chartData.map((entry, index) => (
                        <Cell
                            key={entry.faculty}
                            fill={
                                entry.faculty === OTHER_FACULTY
                                    ? OTHER_COLOR
                                    : NAVY_BLUE_RAMP[Math.min(index, NAVY_BLUE_RAMP.length - 1)]
                            }
                        />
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
