import { expect, test } from '@playwright/test';
import { directoryRow, hasContract, mockAdapter, open, waitForDirectoryReady } from './helpers';

test.beforeEach(async ({ request }) => {
  test.skip(!(await hasContract(request)), 'directory mode needs a contract in config.json');
});

test('add keeps the connected wallet', async ({ page }) => {
  await mockAdapter(page, { people: [] });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();

  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page).toHaveURL(/\/add$/);
  await expect(page.getByRole('heading', { name: 'Add', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Handle', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Description (optional)')).toBeVisible();
  await expect(page.getByLabel('Picture URL (optional)')).toBeVisible();
  await expect(page.getByLabel('GitHub (optional)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  expect(await page.evaluate(() => window.__e2e?.connectCalls)).toBe(1);
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();

  await page.getByLabel('Handle', { exact: true }).fill('tester');
  await page.getByLabel('Name', { exact: true }).fill('Tester');
  await page.getByRole('button', { name: 'Save' }).click();

  expect(await page.evaluate(() => window.__e2e?.connectCalls)).toBe(1);
  await expect(page).toHaveURL(/\/tester$/);
  await expect(page.getByRole('heading', { name: 'Tester', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeEnabled();
});

test('profile navigation keeps the connected wallet', async ({ page }) => {
  await mockAdapter(page, {
    people: [{ handle: 'ada', name: 'Ada Lovelace', owner: 'aa'.repeat(32) }],
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();

  await directoryRow(page, /Ada Lovelace/).getByRole('link').click();
  await expect(page).toHaveURL(/\/ada$/);
  await expect(page.getByRole('heading', { name: 'Ada Lovelace', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  expect(await page.evaluate(() => window.__e2e?.connectCalls)).toBe(1);
});
