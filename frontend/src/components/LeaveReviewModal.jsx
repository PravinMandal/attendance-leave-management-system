import { useEffect, useState } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import Modal from './Modal.jsx';
import Avatar from './Avatar.jsx';
import { Spinner } from './Loading.jsx';
import { api, apiErrorMessage } from '../api/client.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateShort } from '../utils/format.js';

const TYPE_LABELS = { casual: 'Casual', sick: 'Sick', earned: 'Earned', unpaid: 'Unpaid' };

export default function LeaveReviewModal({ leave, open, onClose, onDone }) {
  const toast = useToast();
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState('');

  useEffect(() => {
    if (open) {
      setComment('');
      setError('');
      setSubmitting('');
    }
  }, [open, leave?.id]);

  if (!leave) return null;

  const decide = async (status) => {
    if (submitting) return;
    setSubmitting(status);
    setError('');
    try {
      const response = await api.patch(`/leaves/${leave.id}/status`, {
        status,
        admin_comment: comment.trim() || undefined,
      });
      toast.success(response.data.message || `Leave request ${status}.`);
      onDone?.(response.data.leave);
      onClose?.();
    } catch (err) {
      setError(apiErrorMessage(err, 'Unable to update this leave request.'));
    } finally {
      setSubmitting('');
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!submitting) onClose?.();
      }}
      title="Review leave request"
      subtitle="Approving marks the selected working days as On Leave."
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={Boolean(submitting)}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-soft-rose"
            onClick={() => decide('rejected')}
            disabled={Boolean(submitting)}
          >
            {submitting === 'rejected' ? <Spinner /> : <X size={16} />}
            {submitting === 'rejected' ? 'Rejecting...' : 'Reject'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => decide('approved')}
            disabled={Boolean(submitting)}
          >
            {submitting === 'approved' ? <Spinner light /> : <Check size={16} />}
            {submitting === 'approved' ? 'Approving...' : 'Approve'}
          </button>
        </>
      }
    >
      <div className="review-box">
        <div className="emp-cell" style={{ marginBottom: 14 }}>
          <Avatar name={leave.employee.full_name} size={40} />
          <div>
            <div className="emp-cell-name">{leave.employee.full_name}</div>
            <div className="emp-cell-sub">
              {leave.employee.employee_code} · {leave.employee.department} · {leave.employee.designation}
            </div>
          </div>
        </div>

        <div className="review-grid">
          <div>
            <span className="review-label">Leave type</span>
            <span className={`type-tag type-${leave.leave_type}`}>{TYPE_LABELS[leave.leave_type]} leave</span>
          </div>
          <div>
            <span className="review-label">Working days</span>
            <span className="strong">
              {leave.total_days} day{leave.total_days === 1 ? '' : 's'}
            </span>
          </div>
          <div>
            <span className="review-label">From</span>
            <span className="strong">{formatDateShort(leave.start_date, true)}</span>
          </div>
          <div>
            <span className="review-label">To</span>
            <span className="strong">{formatDateShort(leave.end_date, true)}</span>
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <span className="review-label">Reason</span>
          <p className="small" style={{ lineHeight: 1.55, marginTop: 3 }}>
            {leave.reason}
          </p>
        </div>
      </div>

      <div className="field">
        <label htmlFor="review-comment">Comment for the employee (optional)</label>
        <textarea
          id="review-comment"
          className="textarea"
          style={{ minHeight: 76 }}
          placeholder="e.g. Approved. Please share handover notes before you leave."
          maxLength={500}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          disabled={Boolean(submitting)}
        />
      </div>

      {error ? (
        <div className="form-error" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{error}</span>
        </div>
      ) : null}
    </Modal>
  );
}
