import { Router } from 'express';
import { getDashboard } from '../controllers/dashboardController.js';
import { createEmployee, listEmployees, updateEmployee } from '../controllers/employeeController.js';
import { exportMonthlyReport, getMonthlyReport } from '../controllers/reportController.js';
import { authenticate, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.use(authenticate, requireAdmin);

router.get('/dashboard', getDashboard);
router.get('/employees', listEmployees);
router.post('/employees', createEmployee);
router.patch('/employees/:id', updateEmployee);
router.get('/reports/monthly', getMonthlyReport);
router.get('/reports/monthly/export', exportMonthlyReport);

export default router;
