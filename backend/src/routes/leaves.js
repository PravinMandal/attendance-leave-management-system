import { Router } from 'express';
import {
  applyForLeave,
  cancelLeaveRequest,
  getMyLeaves,
  listLeaveRequests,
  reviewLeaveRequest,
} from '../controllers/leaveController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.post('/', authenticate, applyForLeave);
router.get('/me', authenticate, getMyLeaves);
router.patch('/:id/cancel', authenticate, cancelLeaveRequest);
router.get('/', authenticate, requireAdmin, listLeaveRequests);
router.patch('/:id/status', authenticate, requireAdmin, reviewLeaveRequest);

export default router;
