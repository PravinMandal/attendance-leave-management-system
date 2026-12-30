import * as attendanceService from '../services/attendanceService.js';

export async function getToday(req, res) {
  res.json(await attendanceService.getTodayAttendance(req.user.id));
}

export async function checkIn(req, res) {
  const record = await attendanceService.checkIn(req.user.id);
  res.status(201).json({ message: 'Checked in successfully.', record });
}

export async function checkOut(req, res) {
  const record = await attendanceService.checkOut(req.user.id);
  res.json({ message: 'Checked out successfully.', record });
}

export async function getMyAttendance(req, res) {
  res.json(await attendanceService.getMonthlyAttendance(req.user, req.query.month));
}

export async function listAttendance(req, res) {
  res.json(await attendanceService.listAttendance(req.query));
}
