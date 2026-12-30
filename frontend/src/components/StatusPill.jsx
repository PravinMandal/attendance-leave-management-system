const STATUS_MAP = {
  present: { label: 'Present', tone: 'green' },
  half_day: { label: 'Half Day', tone: 'amber' },
  on_leave: { label: 'On Leave', tone: 'blue' },
  absent: { label: 'Absent', tone: 'rose' },
  weekend: { label: 'Weekend', tone: 'gray' },
  pending: { label: 'Pending', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'rose' },
  cancelled: { label: 'Cancelled', tone: 'gray' },
  active: { label: 'Active', tone: 'green' },
  inactive: { label: 'Inactive', tone: 'gray' },
};

const LABELS = {
  present: 'Present',
  half_day: 'Half Day',
  on_leave: 'On Leave',
  absent: 'Absent',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export function statusLabel(status) {
  return LABELS[status] || STATUS_MAP[status]?.label || status;
}

export default function StatusPill({ status, label }) {
  const entry = STATUS_MAP[status] || { label: status, tone: 'gray' };
  return <span className={`pill pill-${entry.tone}`}>{label || entry.label}</span>;
}
