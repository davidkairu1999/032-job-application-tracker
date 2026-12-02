import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const mutationHeaders = { Origin: 'http://127.0.0.1:8032', 'X-Requested-With': 'Project100' };

test('company creation, application CRUD, status history and repeated-state persistence', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Add company', exact: true }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Company name').fill('Browser Studio');
  await dialog.getByRole('button', { name: 'Save company' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Add application', exact: true }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Position title').fill('Browser persistence engineer');
  await dialog.getByRole('combobox', { name: 'Company', exact: true }).selectOption({ label: 'Browser Studio' });
  await dialog.getByLabel('Source URL', { exact: true }).fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Save application' }).click();
  await expect(dialog.getByRole('alert')).toContainText('http:// or https://');
  await dialog.getByLabel('Source URL', { exact: true }).fill('https://example.com/fictional-role');
  await dialog.getByLabel('Application date', { exact: true }).fill('2026-12-02');
  await dialog.getByLabel('Follow-up date', { exact: true }).fill('2026-12-01');
  await dialog.getByRole('button', { name: 'Save application' }).click();
  await expect(dialog.getByRole('alert')).toContainText('cannot be before');
  await dialog.getByLabel('Follow-up date', { exact: true }).fill('2026-12-09');
  await dialog.getByLabel('Notes', { exact: true }).fill('<b>Plain-text notes</b>');
  await dialog.getByRole('button', { name: 'Save application' }).click();
  await expect(dialog).toHaveCount(0);
  const view = page.getByRole('button', { name: 'View details for Browser persistence engineer at Browser Studio', exact: true });
  await expect(view).toBeVisible();
  await page.reload();
  await view.click();
  await expect(dialog.getByText('<b>Plain-text notes</b>', { exact: true })).toBeVisible();
  await expect(dialog.locator('.detail-notes b')).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: /Open source listing/ })).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(dialog.getByText('1 events', { exact: true })).toBeVisible();
  await dialog.getByRole('combobox', { name: 'New status', exact: true }).selectOption('interview');
  await dialog.getByRole('button', { name: 'Update status', exact: true }).click();
  await expect(dialog.getByText('Saved to Interview', { exact: true })).toBeVisible();
  await expect(dialog.getByText('2 events', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Update status', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Status saved as Interview');
  const applications = await (await request.get('/api/applications?q=Browser%20persistence')).json() as Array<{ id: string; status: string }>;
  const app = applications[0]; expect(app.status).toBe('interview');
  const events = await (await request.get(`/api/applications/${app.id}/history`)).json() as unknown[];
  expect(events).toHaveLength(2);
  await page.reload(); await view.click();
  await expect(dialog.getByText('2 events', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Edit application', exact: true }).click();
  await dialog.getByLabel('Position title').fill('Updated browser engineer');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(dialog).toHaveCount(0);
  const updatedView = page.getByRole('button', { name: 'View details for Updated browser engineer at Browser Studio', exact: true });
  await updatedView.click();
  await dialog.getByRole('button', { name: 'Delete application', exact: true }).click();
  await dialog.getByRole('button', { name: 'Keep application' }).click();
  await expect(dialog.getByRole('heading', { name: 'Application details' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Delete application', exact: true }).click();
  await dialog.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(dialog).toHaveCount(0); await expect(updatedView).toHaveCount(0);
  await page.reload(); await expect(page.locator('.metrics')).toBeVisible(); await expect(updatedView).toHaveCount(0);
  expect(await (await request.get('/api/applications?q=Updated%20browser')).json()).toEqual([]);
});

test('search, pipeline and company filters use the same persisted records', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Applied 2 applications', exact: true }).click();
  const table = page.getByRole('region', { name: 'Applications table' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(page.getByRole('combobox', { name: 'Filter status', exact: true })).toHaveValue('applied');
  await page.getByLabel('Search applications', { exact: true }).fill('accessible');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Full Stack Developer');
  await page.getByText('View pipeline data table', { exact: true }).click();
  const counts = page.getByRole('table', { name: 'Filtered application counts by status', exact: true });
  await expect(counts.getByRole('row', { name: 'Applied 1', exact: true })).toBeVisible();
  const server = await (await request.get('/api/summary?q=accessible&status=applied&as_of=2026-12-02&days=14')).json() as { total_applications: number };
  expect(server.total_applications).toBe(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('combobox', { name: 'Filter company', exact: true }).selectOption('northstar');
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(table).toContainText('Frontend Engineer');
  await page.getByLabel('Search applications', { exact: true }).fill('No matching synthetic role');
  await expect(page.getByText('No applications match', { exact: true })).toBeVisible();
  await expect(page.getByText('No follow-ups in this window', { exact: true })).toBeVisible();
});

test('follow-up window includes its start, excludes its end and closed records', async ({ page, request }) => {
  const base = { company_id: 'northstar', source_url: null, application_date: '2026-12-01', notes: 'Boundary fixture', status: 'applied' };
  const created: string[] = [];
  for (const [position, follow_up_date, status] of [
    ['Inclusive boundary', '2026-12-02', 'applied'], ['Exclusive boundary', '2026-12-16', 'applied'], ['Rejected boundary', '2026-12-02', 'rejected'],
  ]) {
    const response = await request.post('/api/applications', { headers: mutationHeaders, data: { ...base, position, follow_up_date, status } });
    expect(response.status()).toBe(201); created.push((await response.json() as { id: string }).id);
  }
  await page.goto('/');
  const upcoming = page.getByRole('region', { name: 'Upcoming follow-ups', exact: true });
  await expect(upcoming.getByText('Inclusive boundary', { exact: true })).toBeVisible();
  await expect(upcoming.getByText('Exclusive boundary', { exact: true })).toHaveCount(0);
  await expect(upcoming.getByText('Rejected boundary', { exact: true })).toHaveCount(0);
  await page.getByLabel('Follow-ups from', { exact: true }).fill('2026-12-16');
  await expect(upcoming.getByText('Exclusive boundary', { exact: true })).toBeVisible();
  await expect(upcoming.getByText('Inclusive boundary', { exact: true })).toHaveCount(0);
  for (const id of created) expect((await request.delete(`/api/applications/${id}`, { headers: mutationHeaders })).status()).toBe(204);
});

test('network recovery preserves a pending status selection and server history', async ({ page, request }) => {
  await page.route('**/api/summary**', route => route.abort('failed'));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('We couldn’t load your workspace.');
  await page.unroute('**/api/summary**'); await page.getByRole('button', { name: 'Retry loading' }).click();
  await page.getByRole('button', { name: 'View details for Product Engineer at Orbit Works', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'New status' }).selectOption('applied');
  await page.route('**/api/applications/03/status', route => route.abort('failed'));
  await dialog.getByRole('button', { name: 'Update status' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByRole('combobox', { name: 'New status' })).toHaveValue('applied');
  await page.unroute('**/api/applications/03/status');
  await dialog.getByRole('button', { name: 'Update status' }).click();
  await expect(dialog.getByText('Saved to Applied', { exact: true })).toBeVisible();
  expect((await request.patch('/api/applications/03/status', { headers: mutationHeaders, data: { status: 'saved' } })).status()).toBe(200);
});

for (const width of [375, 768, 1440]) {
  test(`responsive real workspace, keyboard, accessibility and screenshot at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1100 });
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto('/'); await expect(page.locator('.metrics')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press('Tab'); await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
    await page.getByRole('button', { name: 'Add application', exact: true }).click();
    await expect(page.getByLabel('Position title', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0)); await mkdir(resolve('../docs/screenshots'), { recursive: true });
    await page.screenshot({ path: resolve(`../docs/screenshots/tracker-${width}.png`), fullPage: true });
    expect(errors).toEqual([]);
  });
}
