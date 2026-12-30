import * as leaveService from '../services/leaveService.js';

export async function applyForLeave(req, res) {
  const leave = await leaveService.applyLeave(req.user.id, req.body || {});
  res.status(201).json({ message: 'Leave request submitted successfully.', leave });
}

export async function getMyLeaves(req, res) {
  res.json(await leaveService.getLeavesForEmployee(req.user.id));
}

export async function cancelLeaveRequest(req, res) {
  const leave = await leaveService.cancelLeave(req.user.id, req.params.id);
  res.json({ message: 'Leave request cancelled.', leave });
}

export async function listLeaveRequests(req, res) {
  res.json(await leaveService.listLeaves(req.query));
}

export async function reviewLeaveRequest(req, res) {
  const leave = await leaveService.reviewLeave(req.user.id, req.params.id, req.body || {});
  res.json({ message: `Leave request ${leave.status}.`, leave });
}
