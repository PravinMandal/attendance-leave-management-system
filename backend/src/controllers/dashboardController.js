import { getDashboard as fetchDashboard } from '../services/dashboardService.js';

export async function getDashboard(req, res) {
  res.json(await fetchDashboard());
}
