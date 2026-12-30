export const TREND_COLORS = {
  present: '#111111',
  half_day: '#8a8a8a',
  on_leave: '#c2c2c2',
  absent: '#e6e6e6',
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
