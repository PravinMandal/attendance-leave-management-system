import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';

function nextWeekdays(startOffset, count) {
  const dates = [];
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  cursor.setDate(cursor.getDate() + startOffset);
  while (dates.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      dates.push(`${y}-${m}-${d}`);
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

async function loginDemo(page, role) {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(`${role} demo`, 'i') }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test.describe.serial('Attendly end-to-end flows', () => {
  test('employee: login, check in/out, apply for leave and sign out', async ({ page }) => {
    await loginDemo(page, 'Employee');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Aarav');

    await expect(page.getByRole('button', { name: 'Check in' })).toBeVisible();
    await page.getByRole('button', { name: 'Check in' }).click();

    await expect(page.getByText("You're on the clock")).toBeVisible();
    await expect(page.getByTestId('live-timer')).toBeVisible();
    const checkOutButton = page.getByRole('button', { name: 'Check out' });
    await expect(checkOutButton).toBeVisible();

    await checkOutButton.click();
    await expect(page.getByText('Shift complete — nicely done')).toBeVisible();
    await expect(page.getByText('Day complete')).toBeVisible();

    await page.getByRole('link', { name: 'My Attendance' }).click();
    await expect(page).toHaveURL(/\/attendance$/);
    await expect(page.getByRole('heading', { name: 'My attendance' })).toBeVisible();
    await expect(page.locator('tbody tr').first()).toBeVisible();

    await page.getByRole('link', { name: 'My Leaves' }).click();
    await expect(page).toHaveURL(/\/leaves$/);
    await page.getByRole('button', { name: 'Apply for leave' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();

    const [start, end] = nextWeekdays(10, 2);
    await page.locator('#start-date').fill(start);
    await page.locator('#end-date').fill(end);
    await expect(page.locator('.day-preview')).toContainText('2 working days requested');
    await page.locator('#leave-reason').fill('E2E: family function at home.');
    await page.getByRole('button', { name: 'Submit request' }).click();

    await expect(page.getByText('Leave request submitted successfully.')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();
    const newRow = page.locator('tbody tr', { hasText: 'E2E: family function at home.' });
    await expect(newRow).toContainText('Pending');

    await page.getByRole('button', { name: 'Apply for leave' }).first().click();
    await page.locator('#start-date').fill(start);
    await page.locator('#end-date').fill(end);
    await page.locator('#leave-reason').fill('E2E: overlapping request should be rejected.');
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.locator('.form-error')).toContainText(/overlaps/i);
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('admin: review leave request, export monthly report and filter attendance log', async ({ page }) => {
    await loginDemo(page, 'Admin');
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Meera');
    await expect(page.locator('.request-item', { hasText: 'E2E: family function at home.' })).toBeVisible();

    await page.getByRole('link', { name: 'Leave Requests' }).click();
    await expect(page).toHaveURL(/\/admin\/leaves$/);
    await page.getByRole('tab', { name: /^Pending/ }).click();
    const pendingRow = page.locator('tbody tr', { hasText: 'E2E: family function at home.' });
    await expect(pendingRow).toBeVisible();
    await pendingRow.getByRole('button', { name: 'Review' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Aarav Sharma');
    await page.locator('#review-comment').fill('Approved. Enjoy the function!');
    await page.getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(page.getByText('Leave request approved.')).toBeVisible();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.getByRole('tab', { name: /^Approved/ }).click();
    const approvedRow = page.locator('tbody tr', { hasText: 'E2E: family function at home.' });
    await expect(approvedRow).toContainText('Approved');
    await expect(approvedRow).toContainText('Approved. Enjoy the function!');

    await page.getByRole('link', { name: 'Reports' }).click();
    await expect(page).toHaveURL(/\/admin\/reports$/);
    await expect(page.getByText(/Employee summary/)).toBeVisible();
    const aaravRow = page.locator('tbody tr', { hasText: 'Aarav Sharma' });
    await expect(aaravRow).toBeVisible();
    await expect(aaravRow).toContainText('%');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /Export CSV/ }).click(),
    ]);
    const downloadPath = await download.path();
    const csv = await fs.readFile(downloadPath, 'utf8');
    expect(download.suggestedFilename()).toMatch(/^attendance-report-\d{4}-\d{2}\.csv$/);
    expect(csv).toContain('"Employee Code","Employee Name"');
    expect(csv).toContain('"Aarav Sharma"');
    expect(csv).toContain('"TOTAL"');

    await page.getByRole('link', { name: 'Attendance Log' }).click();
    await expect(page).toHaveURL(/\/admin\/attendance$/);
    await expect(page.locator('tbody tr').first()).toBeVisible();

    const today = todayISO();
    await page.locator('#log-from').fill(today);
    await page.locator('#log-to').fill(today);
    await page.locator('#log-employee').selectOption({ label: 'Aarav Sharma' });
    const logRow = page.locator('tbody tr', { hasText: 'Aarav Sharma' }).first();
    await expect(logRow).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(1);

    await page.locator('#log-from').fill('2020-01-01');
    await page.locator('#log-to').fill('2020-01-05');
    await expect(page.getByText('No attendance records found')).toBeVisible();
  });

  test('admin: add, edit, deactivate and reactivate an employee', async ({ page }) => {
    await loginDemo(page, 'Admin');
    await page.getByRole('link', { name: 'Employees' }).click();
    await expect(page).toHaveURL(/\/admin\/employees$/);

    await page.getByRole('button', { name: 'Add employee' }).click();
    const modal = page.locator('.modal');
    await page.locator('#emp-name').fill('Neha Gupta');
    await page.locator('#emp-email').fill('neha@attendly.com');
    await page.locator('#emp-password').fill('Welcome@123');
    await page.locator('#emp-department').fill('Marketing');
    await page.locator('#emp-designation').fill('Content Strategist');
    await page.locator('#emp-phone').fill('+91 90000 00000');
    await modal.getByRole('button', { name: 'Add employee' }).click();

    await expect(page.getByText('Neha Gupta added as EMP-007.')).toBeVisible();
    await expect(modal).toBeHidden();

    const row = page.locator('tbody tr', { hasText: 'Neha Gupta' });
    await expect(row).toContainText('EMP-007');
    await expect(row).toContainText('Content Strategist');
    await expect(row).toContainText('Active');

    await row.getByRole('button', { name: 'Edit' }).click();
    await page.locator('#emp-designation').fill('Senior Content Strategist');
    await modal.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Employee updated successfully.')).toBeVisible();
    await expect(row).toContainText('Senior Content Strategist');

    await row.getByRole('button', { name: 'Deactivate' }).click();
    await expect(row).toContainText('Inactive');
    await row.getByRole('button', { name: 'Activate' }).click();
    await expect(row).toContainText('Active');

    await page.locator('#employee-search').fill('EMP-007');
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(page.getByText('1 of 6 employees')).toBeVisible();
  });

  test('mobile: drawer navigation and responsive dashboard', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    await loginDemo(page, 'Employee');
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Aarav');

    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('link', { name: 'My Leaves' }).click();
    await expect(page).toHaveURL(/\/leaves$/);
    await expect(page.getByRole('heading', { name: 'My leaves' })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await context.close();
  });
});
