import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarOff, CheckCircle2, Clock3, Plus, XCircle } from 'lucide-react';
import { api, apiErrorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/Modal.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock, Spinner } from '../../components/Loading.jsx';
import {
  countWeekdays,
  formatDateRange,
  formatDateShort,
  todayISO,
} from '../../utils/format.js';

const LEAVE_TYPES = [
  { value: 'casual', label: 'Casual Leave' },
  { value: 'sick', label: 'Sick Leave' },
  { value: 'earned', label: 'Earned Leave' },
  { value: 'unpaid', label: 'Unpaid Leave' },
];

const TYPE_LABELS = { casual: 'Casual', sick: 'Sick', earned: 'Earned', unpaid: 'Unpaid' };

const EMPTY_FORM = { leave_type: 'casual', start_date: '', end_date: '', reason: '' };

export default function MyLeaves() {
  const toast = useToast();
  const [leaves, setLeaves] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, cancelled: 0 });
  const [loading, setLoading] = useState(true);

  const [applyOpen, setApplyOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const today = todayISO();

  const loadLeaves = useCallback(async () => {
    try {
      const response = await api.get('/leaves/me');
      setLeaves(response.data.leaves);
      setCounts(response.data.counts);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load your leave requests.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const totalRequests = leaves.length;

  const previewDays = useMemo(() => {
    if (!form.start_date || !form.end_date) return null;
    if (form.end_date < form.start_date) return -1;
    return countWeekdays(form.start_date, form.end_date);
  }, [form.start_date, form.end_date]);

  const openApply = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setApplyOpen(true);
  };

  const updateField = (key, value) => {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'start_date' && next.end_date && next.end_date < value) next.end_date = value;
      return next;
    });
    setFormError('');
  };

  const handleApply = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setFormError('');
    if (!form.start_date || !form.end_date) {
      setFormError('Please choose both a start date and an end date.');
      return;
    }
    if (form.end_date < form.start_date) {
      setFormError('The end date must be on or after the start date.');
      return;
    }
    if (form.start_date < today) {
      setFormError('Leave can only be applied for today or a future date.');
      return;
    }
    if (form.reason.trim().length < 5) {
      setFormError('Please provide a reason of at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const response = await api.post('/leaves', {
        leave_type: form.leave_type,
        start_date: form.start_date,
        end_date: form.end_date,
        reason: form.reason.trim(),
      });
      toast.success(response.data.message || 'Leave request submitted.');
      setApplyOpen(false);
      setForm(EMPTY_FORM);
      await loadLeaves();
    } catch (error) {
      setFormError(apiErrorMessage(error, 'Unable to submit your leave request.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const response = await api.patch(`/leaves/${cancelTarget.id}/cancel`);
      toast.success(response.data.message || 'Leave request cancelled.');
      setCancelTarget(null);
      await loadLeaves();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to cancel this request.'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head-title">My leaves</h1>
          <p className="page-head-sub">Apply for time off and follow the status of every request.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openApply}>
          <Plus size={16} /> Apply for leave
        </button>
      </div>

      <div className="strip-grid">
        <div className="strip-item">
          <div className="strip-label">
            <Clock3 size={13} /> Pending requests
          </div>
          <div className="strip-value">{counts.pending}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            Awaiting admin review
          </div>
        </div>
        <div className="strip-item">
          <div className="strip-label">
            <CheckCircle2 size={13} /> Approved
          </div>
          <div className="strip-value">{counts.approved}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            Days marked as on leave
          </div>
        </div>
        <div className="strip-item">
          <div className="strip-label">
            <XCircle size={13} /> Rejected
          </div>
          <div className="strip-value">{counts.rejected}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            Check the admin note for details
          </div>
        </div>
        <div className="strip-item">
          <div className="strip-label">
            <CalendarOff size={13} /> Total requests
          </div>
          <div className="strip-value">{totalRequests}</div>
          <div className="muted small" style={{ marginTop: 2 }}>
            {counts.cancelled} cancelled
          </div>
        </div>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="card-head" style={{ padding: '20px 24px 0', marginBottom: 14 }}>
          <div>
            <div className="card-title">Leave history</div>
            <div className="card-sub">Working days (Mon–Fri) are counted; weekends are excluded automatically.</div>
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Loading leave requests..." />
        ) : leaves.length ? (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th>Leave type</th>
                  <th>Dates</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Applied on</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {leaves.map((leave) => (
                  <tr key={leave.id}>
                    <td>
                      <span className={`type-tag type-${leave.leave_type}`}>{TYPE_LABELS[leave.leave_type]} leave</span>
                    </td>
                    <td>
                      <div className="cell-strong">{formatDateRange(leave.start_date, leave.end_date)}</div>
                      <div className="cell-muted">
                        {leave.total_days} working day{leave.total_days === 1 ? '' : 's'}
                      </div>
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      <div className="small" style={{ lineHeight: 1.5 }}>
                        {leave.reason}
                      </div>
                      {leave.admin_comment ? (
                        <div className="cell-muted" style={{ marginTop: 3 }}>
                          Admin: {leave.admin_comment}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <StatusPill status={leave.status} />
                    </td>
                    <td className="cell-muted" style={{ whiteSpace: 'nowrap' }}>
                      {formatDateShort(String(leave.created_at).slice(0, 10), true)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {leave.status === 'pending' ? (
                        <button type="button" className="btn btn-soft-rose btn-sm" onClick={() => setCancelTarget(leave)}>
                          Cancel
                        </button>
                      ) : (
                        <span className="muted small">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={CalendarOff}
            title="No leave requests yet"
            text="Plan a day off? Submit a request and your admin will approve or reject it."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={openApply}>
                <Plus size={15} /> Apply for leave
              </button>
            }
          />
        )}
      </section>

      <Modal
        open={applyOpen}
        onClose={() => {
          if (!submitting) setApplyOpen(false);
        }}
        title="Apply for leave"
        subtitle="Weekends are excluded when counting leave days."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setApplyOpen(false)} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" form="apply-leave-form" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Spinner /> : <Plus size={16} />}
              {submitting ? 'Submitting...' : 'Submit request'}
            </button>
          </>
        }
      >
        <form id="apply-leave-form" className="modal-body" style={{ padding: 0 }} onSubmit={handleApply} noValidate>
          <div className="field">
            <label htmlFor="leave-type">Leave type</label>
            <select
              id="leave-type"
              className="select"
              value={form.leave_type}
              onChange={(event) => updateField('leave_type', event.target.value)}
              disabled={submitting}
            >
              {LEAVE_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="start-date">Start date</label>
              <input
                id="start-date"
                type="date"
                className="input"
                min={today}
                value={form.start_date}
                onChange={(event) => updateField('start_date', event.target.value)}
                disabled={submitting}
              />
            </div>
            <div className="field">
              <label htmlFor="end-date">End date</label>
              <input
                id="end-date"
                type="date"
                className="input"
                min={form.start_date || today}
                value={form.end_date}
                onChange={(event) => updateField('end_date', event.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          {previewDays !== null ? (
            previewDays > 0 ? (
              <div className="day-preview">
                <span>
                  <strong>{previewDays}</strong> working day{previewDays === 1 ? '' : 's'} requested
                </span>
                <span>{formatDateRange(form.start_date, form.end_date)}</span>
              </div>
            ) : previewDays === 0 ? (
              <div className="day-preview" style={{ background: 'var(--amber-soft)', borderColor: '#f0d9ad', color: '#8a5a10' }}>
                <span>The selected range has no working days (Mon–Fri). Please pick another date.</span>
              </div>
            ) : null
          ) : null}

          <div className="field">
            <label htmlFor="leave-reason">Reason</label>
            <textarea
              id="leave-reason"
              className="textarea"
              placeholder="Briefly explain why you need time off (min. 5 characters)"
              maxLength={500}
              value={form.reason}
              onChange={(event) => updateField('reason', event.target.value)}
              disabled={submitting}
            />
            <span className="field-hint">{form.reason.trim().length}/500 characters</span>
          </div>

          {formError ? (
            <div className="form-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{formError}</span>
            </div>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => {
          if (!cancelling) setCancelTarget(null);
        }}
        title="Cancel leave request?"
        subtitle="This cannot be undone. You can always submit a new request."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Keep request
            </button>
            <button type="button" className="btn btn-danger" onClick={handleCancel} disabled={cancelling}>
              {cancelling ? <Spinner light /> : <XCircle size={16} />}
              {cancelling ? 'Cancelling...' : 'Cancel request'}
            </button>
          </>
        }
      >
        {cancelTarget ? (
          <div className="request-item" style={{ background: 'var(--surface-soft)' }}>
            <div className="request-item-main">
              <div className="request-item-head">
                <span className={`type-tag type-${cancelTarget.leave_type}`}>
                  {TYPE_LABELS[cancelTarget.leave_type]} leave
                </span>
                <span className="request-item-name">{formatDateRange(cancelTarget.start_date, cancelTarget.end_date)}</span>
              </div>
              <div className="request-item-meta">
                {cancelTarget.total_days} working day{cancelTarget.total_days === 1 ? '' : 's'}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
