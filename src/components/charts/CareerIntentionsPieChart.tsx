import React from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { QuestionnaireData } from '../../types';

interface ChartProps {
    data: { data: QuestionnaireData }[];
}

interface CareerDatum {
    name: string;
    value: number;
    pct: number;
    color: string;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: ReadonlyArray<{ payload: CareerDatum }>;
}

const CATEGORY_COLORS: Record<string, string> = {
    Employment: '#003366',
    'Business/Self': '#10b981',
    'Further Studies': '#f59e0b',
    Undecided: '#e11d48',
};

const FALLBACK_COLOR = '#6366f1';

const CareerTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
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
            }}
        >
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    color: '#0f172a',
                    marginBottom: '0.2rem',
                }}
            >
                <span
                    style={{
                        width: '8px',
                        height: '8px',
                        borderRadius: '9999px',
                        backgroundColor: item.color,
                        flexShrink: 0,
                    }}
                />
                {item.name}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                <strong style={{ color: '#0f172a' }}>{item.value}</strong>{' '}
                {item.value === 1 ? 'response' : 'responses'} ({item.pct.toFixed(1)}%)
            </div>
        </div>
    );
};

export const CareerIntentionsPieChart: React.FC<ChartProps> = ({ data }) => {
    const goalCounts: Record<string, number> = {};
    data.forEach((item) => {
        let goal = item.data.careerGoal || 'Undecided';
        if (goal.includes('Employment')) goal = 'Employment';
        else if (goal.includes('Self-employment')) goal = 'Business/Self';
        else if (goal.includes('Further studies')) goal = 'Further Studies';

        goalCounts[goal] = (goalCounts[goal] || 0) + 1;
    });

    const total = data.length;
    const chartData: CareerDatum[] = Object.entries(goalCounts)
        .map(([name, value]) => ({
            name,
            value,
            pct: total > 0 ? (value / total) * 100 : 0,
            color: CATEGORY_COLORS[name] ?? FALLBACK_COLOR,
        }))
        .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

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
                No career intention data available
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ position: 'relative', width: '100%', height: '220px' }}>
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={chartData}
                            cx="50%"
                            cy="50%"
                            innerRadius={62}
                            outerRadius={96}
                            paddingAngle={3}
                            dataKey="value"
                            stroke="none"
                        >
                            {chartData.map((entry) => (
                                <Cell key={entry.name} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip content={<CareerTooltip />} wrapperStyle={{ zIndex: 10 }} />
                    </PieChart>
                </ResponsiveContainer>
                <div
                    style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        pointerEvents: 'none',
                    }}
                >
                    <span
                        style={{
                            fontSize: '1.5rem',
                            fontWeight: 700,
                            color: '#0f172a',
                            lineHeight: 1.1,
                        }}
                    >
                        {total}
                    </span>
                    <span
                        style={{
                            fontSize: '0.75rem',
                            fontWeight: 500,
                            color: '#64748b',
                            marginTop: '0.125rem',
                        }}
                    >
                        Responses
                    </span>
                </div>
            </div>

            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '0.5rem',
                    paddingTop: '0.25rem',
                }}
            >
                {chartData.map((entry) => (
                    <div
                        key={entry.name}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.5rem',
                            padding: '0.4rem 0.65rem',
                            borderRadius: '0.5rem',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #f1f5f9',
                            fontSize: '0.75rem',
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.45rem',
                                minWidth: 0,
                            }}
                        >
                            <span
                                style={{
                                    width: '9px',
                                    height: '9px',
                                    borderRadius: '9999px',
                                    backgroundColor: entry.color,
                                    flexShrink: 0,
                                }}
                            />
                            <span
                                style={{
                                    color: '#334155',
                                    fontWeight: 500,
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                }}
                            >
                                {entry.name}
                            </span>
                        </div>
                        <span
                            style={{
                                color: '#0f172a',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                flexShrink: 0,
                            }}
                        >
                            {entry.value}{' '}
                            <span style={{ color: '#64748b', fontWeight: 500 }}>
                                ({Math.round(entry.pct)}%)
                            </span>
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};
