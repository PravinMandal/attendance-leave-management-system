import { Router } from 'express';
import {
  checkIn,
  checkOut,
  getMyAttendance,
  getToday,
  listAttendance,
} from '../controllers/attendanceController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.get('/today', authenticate, getToday);
router.post('/check-in', authenticate, checkIn);
router.post('/check-out', authenticate, checkOut);
router.get('/me', authenticate, getMyAttendance);
router.get('/', authenticate, requireAdmin, listAttendance);

export default router;
