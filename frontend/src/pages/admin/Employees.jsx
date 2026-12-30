import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Pencil, Search, UserPlus, Users } from 'lucide-react';
import { api, apiErrorMessage } from '../../api/client.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/Modal.jsx';
import Avatar from '../../components/Avatar.jsx';
import StatusPill from '../../components/StatusPill.jsx';
import EmptyState from '../../components/EmptyState.jsx';
import { LoadingBlock, Spinner } from '../../components/Loading.jsx';
import { formatDateShort, todayISO } from '../../utils/format.js';

const EMPTY_FORM = {
  full_name: '',
  email: '',
  password: '',
  employee_code: '',
  department: '',
  designation: '',
  phone: '',
  join_date: todayISO(),
};

export default function Employees() {
  const toast = useToast();
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const loadEmployees = useCallback(async () => {
    try {
      const response = await api.get('/admin/employees');
      setEmployees(response.data.employees);
      setDepartments(response.data.departments);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to load employees.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return employees.filter((employee) => {
      const matchesDept = departmentFilter === 'all' || employee.department === departmentFilter;
      if (!matchesDept) return false;
      if (!term) return true;
      return [employee.full_name, employee.email, employee.employee_code, employee.designation]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [employees, search, departmentFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (employee) => {
    setEditing(employee);
    setForm({
      full_name: employee.full_name,
      email: employee.email,
      password: '',
      employee_code: employee.employee_code,
      department: employee.department,
      designation: employee.designation,
      phone: employee.phone || '',
      join_date: employee.join_date,
    });
    setFormError('');
    setModalOpen(true);
  };

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFormError('');
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError('');

    if (form.full_name.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!editing && form.password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (editing && form.password && form.password.length < 6) {
      setFormError('New password must be at least 6 characters (or leave it blank to keep the current one).');
      return;
    }
    if (!form.department.trim() || !form.designation.trim()) {
      setFormError('Department and designation are required.');
      return;
    }

    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      department: form.department.trim(),
      designation: form.designation.trim(),
      phone: form.phone.trim() || undefined,
      join_date: form.join_date,
    };
    if (form.password) payload.password = form.password;

    setSaving(true);
    try {
      if (editing) {
        const response = await api.patch(`/admin/employees/${editing.id}`, payload);
        toast.success(response.data.message || 'Employee updated.');
      } else {
        payload.employee_code = form.employee_code.trim() || undefined;
        const response = await api.post('/admin/employees', payload);
        toast.success(`${response.data.employee.full_name} added as ${response.data.employee.employee_code}.`);
      }
      setModalOpen(false);
      await loadEmployees();
    } catch (error) {
      setFormError(apiErrorMessage(error, 'Unable to save this employee.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (employee) => {
    if (togglingId) return;
    setTogglingId(employee.id);
    try {
      const response = await api.patch(`/admin/employees/${employee.id}`, { is_active: !employee.is_active });
      toast.success(
        response.data.employee.is_active
          ? `${employee.full_name} has been reactivated.`
          : `${employee.full_name} has been deactivated.`,
      );
      await loadEmployees();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Unable to update the employee status.'));
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-head-title">Team directory</h1>
          <p className="page-head-sub">Add employees, keep their details current and manage account access.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openAdd}>
          <UserPlus size={16} /> Add employee
        </button>
      </div>

      <section className="card" style={{ overflow: 'hidden' }}>
        <div className="card-pad" style={{ paddingBottom: 16 }}>
          <div className="filter-bar">
            <div className="field grow">
              <label htmlFor="employee-search">Search</label>
              <div className="input-icon-wrap">
                <Search size={16} className="input-icon" />
                <input
                  id="employee-search"
                  className="input"
                  placeholder="Search by name, email, code or designation"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div className="field" style={{ minWidth: 190 }}>
              <label htmlFor="employee-dept">Department</label>
              <select
                id="employee-dept"
                className="select"
                value={departmentFilter}
                onChange={(event) => setDepartmentFilter(event.target.value)}
              >
                <option value="all">All departments</option>
                {departments.map((department) => (
                  <option key={department} value={department}>
                    {department}
                  </option>
                ))}
              </select>
            </div>
            <div className="muted small" style={{ paddingBottom: 11 }}>
              {filtered.length} of {employees.length} employee{employees.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Loading employees..." />
        ) : filtered.length ? (
          <div className="table-wrap">
            <table className="table" style={{ minWidth: 880 }}>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Code</th>
                  <th>Department</th>
                  <th>Designation</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((employee) => (
                  <tr key={employee.id}>
                    <td>
                      <div className="emp-cell">
                        <Avatar name={employee.full_name} size={36} />
                        <div>
                          <div className="emp-cell-name">{employee.full_name}</div>
                          <div className="emp-cell-sub">{employee.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="tabular cell-muted">{employee.employee_code}</td>
                    <td>{employee.department}</td>
                    <td>{employee.designation}</td>
                    <td className="cell-muted" style={{ whiteSpace: 'nowrap' }}>
                      {formatDateShort(employee.join_date, true)}
                    </td>
                    <td>
                      <StatusPill status={employee.is_active ? 'active' : 'inactive'} />
                    </td>
                    <td>
                      <div className="flex gap-6" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => openEdit(employee)}>
                          <Pencil size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${employee.is_active ? 'btn-soft-rose' : 'btn-soft-green'}`}
                          onClick={() => toggleActive(employee)}
                          disabled={togglingId === employee.id}
                        >
                          {togglingId === employee.id ? <Spinner /> : null}
                          {employee.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="No employees found"
            text="Try a different search term or department, or add a new employee."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                <UserPlus size={15} /> Add employee
              </button>
            }
          />
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editing ? 'Edit employee' : 'Add employee'}
        subtitle={
          editing
            ? `Update ${editing.full_name}'s profile. Leave the password blank to keep it unchanged.`
            : 'Create a login for a new team member. They can sign in immediately.'
        }
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="employee-form" className="btn btn-primary" disabled={saving}>
              {saving ? <Spinner light /> : <UserPlus size={16} />}
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add employee'}
            </button>
          </>
        }
      >
        <form id="employee-form" className="modal-body" style={{ padding: 0 }} onSubmit={handleSave} noValidate>
          <div className="form-grid">
            <div className="field span-2">
              <label htmlFor="emp-name">Full name</label>
              <input
                id="emp-name"
                className="input"
                placeholder="e.g. Neha Gupta"
                value={form.full_name}
                onChange={(event) => updateField('full_name', event.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label htmlFor="emp-email">Work email</label>
              <input
                id="emp-email"
                type="email"
                className="input"
                placeholder="name@attendly.com"
                value={form.email}
                onChange={(event) => updateField('email', event.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label htmlFor="emp-password">{editing ? 'New password (optional)' : 'Temporary password'}</label>
              <input
                id="emp-password"
                type="password"
                className="input"
                placeholder={editing ? 'Leave blank to keep current' : 'At least 6 characters'}
                value={form.password}
                onChange={(event) => updateField('password', event.target.value)}
                disabled={saving}
                autoComplete="new-password"
              />
            </div>
            <div className="field">
              <label htmlFor="emp-department">Department</label>
              <input
                id="emp-department"
                className="input"
                list="department-options"
                placeholder="e.g. Engineering"
                value={form.department}
                onChange={(event) => updateField('department', event.target.value)}
                disabled={saving}
              />
              <datalist id="department-options">
                {departments.map((department) => (
                  <option key={department} value={department} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="emp-designation">Designation</label>
              <input
                id="emp-designation"
                className="input"
                placeholder="e.g. Frontend Developer"
                value={form.designation}
                onChange={(event) => updateField('designation', event.target.value)}
                disabled={saving}
              />
            </div>
            {!editing ? (
              <div className="field">
                <label htmlFor="emp-code">Employee code (optional)</label>
                <input
                  id="emp-code"
                  className="input"
                  placeholder="Auto-generated if blank"
                  value={form.employee_code}
                  onChange={(event) => updateField('employee_code', event.target.value)}
                  disabled={saving}
                />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="emp-code-readonly">Employee code</label>
                <input id="emp-code-readonly" className="input" value={form.employee_code} disabled readOnly />
              </div>
            )}
            <div className="field">
              <label htmlFor="emp-join">Join date</label>
              <input
                id="emp-join"
                type="date"
                className="input"
                value={form.join_date}
                onChange={(event) => updateField('join_date', event.target.value)}
                disabled={saving}
              />
            </div>
            <div className="field">
              <label htmlFor="emp-phone">Phone (optional)</label>
              <input
                id="emp-phone"
                className="input"
                placeholder="+91 90000 00000"
                value={form.phone}
                onChange={(event) => updateField('phone', event.target.value)}
                disabled={saving}
              />
            </div>
          </div>

          {formError ? (
            <div className="form-error" role="alert" style={{ marginTop: 14 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{formError}</span>
            </div>
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
