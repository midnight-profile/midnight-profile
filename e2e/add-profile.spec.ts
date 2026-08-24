import { expect, test } from '@playwright/test';
import { hasContract, mockAdapter, open, waitForDirectoryReady } from './helpers';

test.beforeEach(async ({ request }) => {
  test.skip(!(await hasContract(request)), 'directory mode needs a contract in config.json');
});

test('add refuses a taken handle', async ({ page }) => {
  await mockAdapter(page, {
    people: [{ handle: 'takenname', name: 'Taken', owner: 'aa'.repeat(32) }],
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('heading', { name: 'Add', level: 1 })).toBeVisible();

  await page.getByLabel('Handle', { exact: true }).fill('takenname');
  await page.getByLabel('Name', { exact: true }).fill('Eve');
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.locator('header + p')).toContainText(/Handle is taken/i);
  await expect(page).toHaveURL(/\/add/);
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  expect(await page.evaluate(() => window.__e2e?.publishCalls)).toBe(1);
});
