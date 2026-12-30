import { buildMonthlyReport, reportToCsv } from '../services/reports.js';
import { HttpError, parseId } from '../utils/http.js';
import { currentMonthString } from '../utils/dates.js';

function parseReportFilters(rawQuery) {
  const month = rawQuery.month ? String(rawQuery.month) : currentMonthString();
  let employeeId = null;
  if (rawQuery.employee_id) {
    employeeId = parseId(rawQuery.employee_id);
    if (!employeeId) throw new HttpError(400, 'Invalid employee filter.');
  }
  const department = rawQuery.department ? String(rawQuery.department).trim() : null;
  return { month, employeeId, department };
}

export async function getMonthlyReport(req, res) {
  const { month, employeeId, department } = parseReportFilters(req.query);
  res.json(await buildMonthlyReport({ month, employeeId, department }));
}

export async function exportMonthlyReport(req, res) {
  const { month, employeeId, department } = parseReportFilters(req.query);
  const report = await buildMonthlyReport({ month, employeeId, department });
  const csv = reportToCsv(report);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="attendance-report-${report.month}.csv"`);
  res.send(`\uFEFF${csv}`);
}
