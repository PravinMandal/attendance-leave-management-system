export const TREND_COLORS = {
  present: '#0f8a63',
  half_day: '#e0a13a',
  on_leave: '#5578d4',
  absent: '#e39a95',
};

const TREND_LABELS = {
  present: 'Present',
  half_day: 'Half day',
  on_leave: 'On leave',
  absent: 'Absent',
};

export function TrendTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  const keys = ['present', 'half_day', 'on_leave', 'absent'];
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-title">{item.fullLabel || label}</div>
      {keys.map((key) => (
        <div key={key} className="chart-tooltip-row">
          <span className="chart-tooltip-dot" style={{ background: TREND_COLORS[key] }} />
          <span>
            {TREND_LABELS[key]}: <strong>{item[key] ?? 0}</strong>
          </span>
        </div>
      ))}
    </div>
  );
}
