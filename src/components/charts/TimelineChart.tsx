import React from 'react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';

interface TimelineProps {
    data: { created_at: string }[];
}

interface TimelineDatum {
    isoDay: string;
    shortDate: string;
    fullDate: string;
    submissions: number;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: ReadonlyArray<{ payload: TimelineDatum }>;
}

const TimelineTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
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
                    fontWeight: 600,
                    fontSize: '0.8125rem',
                    color: '#0f172a',
                    marginBottom: '0.2rem',
                }}
            >
                {item.fullDate}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#475569' }}>
                <strong style={{ color: '#2563eb' }}>{item.submissions}</strong>{' '}
                {item.submissions === 1 ? 'response' : 'responses'}
            </div>
        </div>
    );
};

export const TimelineChart: React.FC<TimelineProps> = ({ data }) => {
    const groupedByDay: Record<string, number> = {};

    data.forEach((curr) => {
        const parsed = new Date(curr.created_at);
        if (Number.isNaN(parsed.getTime())) {
            return;
        }
        const year = parsed.getFullYear();
        const month = String(parsed.getMonth() + 1).padStart(2, '0');
        const day = String(parsed.getDate()).padStart(2, '0');
        const isoDay = `${year}-${month}-${day}`;
        groupedByDay[isoDay] = (groupedByDay[isoDay] || 0) + 1;
    });

    const chartData: TimelineDatum[] = Object.entries(groupedByDay)
        .sort(([dayA], [dayB]) => dayA.localeCompare(dayB))
        .map(([isoDay, submissions]) => {
            const [year, month, day] = isoDay.split('-').map(Number);
            const localDate = new Date(year, month - 1, day);
            return {
                isoDay,
                shortDate: localDate.toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                }),
                fullDate: localDate.toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                }),
                submissions,
            };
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
                No timeline data available
            </div>
        );
    }

    return (
        <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={chartData} margin={{ top: 16, right: 20, left: 0, bottom: 8 }}>
                <defs>
                    <linearGradient id="timelineSubmissionsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                    dataKey="isoDay"
                    tickFormatter={(isoDay: string) => {
                        const [year, month, day] = isoDay.split('-').map(Number);
                        if (!year || !month || !day) return isoDay;
                        return new Date(year, month - 1, day).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                        });
                    }}
                    minTickGap={36}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                />
                <YAxis
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    width={36}
                />
                <Tooltip content={<TimelineTooltip />} />
                <Area
                    type="monotone"
                    dataKey="submissions"
                    name="Responses"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fill="url(#timelineSubmissionsFill)"
                    dot={chartData.length <= 15 ? { r: 3, fill: '#2563eb', strokeWidth: 0 } : false}
                    activeDot={{ r: 5, stroke: '#ffffff', strokeWidth: 2, fill: '#1d4ed8' }}
                />
            </AreaChart>
        </ResponsiveContainer>
    );
};
