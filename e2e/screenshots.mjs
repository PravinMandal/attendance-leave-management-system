import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const screenshotsDir = path.join(rootDir, 'screenshots');
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const executablePath =
  process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

function localDate(offsetDays = 0) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function nextWeekdays(startOffset, count) {
  const dates = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  cursor.setDate(cursor.getDate() + startOffset);
  while (dates.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      dates.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

async function settle(page, ms = 900) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(ms);
}

async function capture(page, filename, { fullPage = true } = {}) {
  await page.screenshot({ path: path.join(screenshotsDir, filename), fullPage });
  console.log(`  captured ${filename}`);
}

async function loginDemo(page, role) {
  await page.goto(`${baseURL}/login`);
  await settle(page, 500);
  await page.getByRole('button', { name: new RegExp(`${role} demo`, 'i') }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

function backdateOpenCheckIn(email, hours = 8) {
  const date = localDate(0);
  try {
    execSync(
      `docker exec attendance-mysql mysql -uroot -prootpass attendance_db -e "UPDATE attendance a JOIN users u ON u.id = a.user_id SET a.check_in = DATE_SUB(a.check_in, INTERVAL ${hours} HOUR) WHERE u.email = '${email}' AND a.work_date = '${date}' AND a.check_out IS NULL;"`,
      { stdio: 'ignore' },
    );
    return true;
  } catch {
    console.warn('  (skipped backdating: docker MySQL container not reachable)');
    return false;
  }
}

async function main() {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  console.log('Reseeding demo data...');
  execSync('npm run seed', { cwd: path.join(rootDir, 'backend'), stdio: 'inherit' });

  const browser = await chromium.launch({ executablePath });

  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  const page = await desktop.newPage();

  await page.goto(`${baseURL}/login`);
  await settle(page, 700);
  await capture(page, '01-login.png', { fullPage: false });

  await page.getByRole('button', { name: /employee demo/i }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.getByRole('button', { name: 'Check in' }).waitFor();
  await settle(page, 1800);
  await capture(page, '02-employee-dashboard.png');

  await page.getByRole('button', { name: 'Check in' }).click();
  await page.getByTestId('live-timer').waitFor();
  if (backdateOpenCheckIn('aarav@attendly.com', 8)) {
    await page.reload();
    await page.getByTestId('live-timer').waitFor();
  }
  await settle(page, 1200);
  await capture(page, '03-employee-checked-in.png');

  await page.getByRole('button', { name: 'Check out' }).click();
  await page.getByText('Shift complete — nicely done').waitFor();
  await settle(page, 600);

  await page.getByRole('link', { name: 'My Attendance' }).click();
  await page.waitForURL('**/attendance');
  await settle(page, 900);
  await capture(page, '04-my-attendance.png');

  await page.getByRole('link', { name: 'My Leaves' }).click();
  await page.waitForURL('**/leaves');
  await settle(page, 900);
  await capture(page, '05-my-leaves.png');

  await page.getByRole('button', { name: 'Apply for leave' }).first().click();
  const [start, end] = nextWeekdays(10, 2);
  await page.locator('#start-date').fill(start);
  await page.locator('#end-date').fill(end);
  await page.locator('#leave-reason').fill("Cousin's wedding in Jaipur. Will be travelling with family.");
  await settle(page, 400);
  await capture(page, '06-apply-leave-modal.png', { fullPage: false });
  await page.getByRole('button', { name: 'Close dialog' }).click();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/login');

  await loginDemo(page, 'Admin');
  await page.waitForURL('**/admin');
  await page.getByText('Pending leave approvals').waitFor();
  await settle(page, 1800);
  await capture(page, '07-admin-dashboard.png');

  await page.getByRole('link', { name: 'Employees' }).click();
  await page.waitForURL('**/admin/employees');
  await settle(page, 900);
  await capture(page, '08-admin-employees.png');

  await page.getByRole('link', { name: 'Leave Requests' }).click();
  await page.waitForURL('**/admin/leaves');
  await settle(page, 900);
  await capture(page, '09-admin-leave-requests.png');

  await page.locator('tbody tr').first().getByRole('button', { name: 'Review' }).click();
  await page.getByRole('dialog').waitFor();
  await settle(page, 400);
  await capture(page, '10-review-leave-modal.png', { fullPage: false });
  await page.getByRole('button', { name: 'Close dialog' }).click();

  await page.getByRole('link', { name: 'Attendance Log' }).click();
  await page.waitForURL('**/admin/attendance');
  await settle(page, 900);
  await capture(page, '11-attendance-log.png');

  await page.getByRole('link', { name: 'Reports' }).click();
  await page.waitForURL('**/admin/reports');
  await page.getByText(/Employee summary/).waitFor();
  await settle(page, 2000);
  await capture(page, '12-monthly-reports.png');

  await desktop.close();

  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mobilePage = await mobile.newPage();
  await mobilePage.goto(`${baseURL}/login`);
  await mobilePage.locator('#email').fill('priya@attendly.com');
  await mobilePage.locator('#password').fill('Employee@123');
  await mobilePage.getByRole('button', { name: 'Sign in', exact: true }).click();
  await mobilePage.waitForURL('**/dashboard');
  await mobilePage.locator('.punch-card').waitFor();
  await settle(mobilePage, 1800);
  await capture(mobilePage, '13-mobile-employee-dashboard.png', { fullPage: false });
  await mobile.close();

  await browser.close();
  console.log('\nAll screenshots saved to screenshots/');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
