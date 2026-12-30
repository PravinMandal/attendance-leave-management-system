export function publicUser(row) {
  return {
    id: row.id,
    employee_code: row.employee_code,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    department: row.department,
    designation: row.designation,
    phone: row.phone ?? null,
    join_date: row.join_date,
    is_active: Boolean(row.is_active),
  };
}

export function serializeAttendance(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    work_date: row.work_date,
    check_in: row.check_in,
    check_out: row.check_out,
    status: row.status,
    notes: row.notes ?? null,
    worked_minutes: row.worked_minutes === null || row.worked_minutes === undefined ? null : Number(row.worked_minutes),
  };
}

export function serializeLeave(row) {
  const leave = {
    id: row.id,
    user_id: row.user_id,
    leave_type: row.leave_type,
    start_date: row.start_date,
    end_date: row.end_date,
    total_days: Number(row.total_days),
    reason: row.reason,
    status: row.status,
    admin_comment: row.admin_comment ?? null,
    reviewed_by: row.reviewed_by ?? null,
    reviewed_at: row.reviewed_at ?? null,
    created_at: row.created_at,
  };
  if (row.employee_name !== undefined) {
    leave.employee = {
      id: row.user_id,
      employee_code: row.employee_code,
      full_name: row.employee_name,
      email: row.employee_email,
      department: row.department,
      designation: row.designation,
    };
  }
  if (row.reviewer_name !== undefined) {
    leave.reviewer_name = row.reviewer_name ?? null;
  }
  return leave;
}
