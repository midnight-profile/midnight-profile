import { expect, test } from '@playwright/test';
import { hasContract, mockAdapter, open, waitForDirectoryReady } from './helpers';

test.beforeEach(async ({ request }) => {
  test.skip(!(await hasContract(request)), 'directory mode needs a contract in config.json');
});

test('directory shell: chrome, add form, missing profile', async ({ page }) => {
  await mockAdapter(page, { people: [] });
  await open(page);
  await waitForDirectoryReady(page);

  await expect(page.getByRole('link', { name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect wallet' })).toBeVisible();

  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page).toHaveURL(/\/add$/);
  await expect(page.getByRole('heading', { name: 'Add', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Handle', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();

  await open(page, 'nobody-here');
  await waitForDirectoryReady(page);
  await expect(page.getByRole('heading', { name: 'No profile', level: 1 })).toBeVisible();
});

test('deep links open editor pages without a wallet', async ({ page }) => {
  await mockAdapter(page, {
    people: [
      {
        handle: 'ada',
        name: 'Ada',
        owner: 'aa'.repeat(32),
      },
    ],
  });
  await open(page, 'edit/ada');
  await waitForDirectoryReady(page);
  await expect(page.getByRole('heading', { name: 'Edit', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();

  await open(page, 'receive/ada');
  await expect(page.getByRole('heading', { name: 'Receive', level: 1 })).toBeVisible();

  await open(page, 'transfer/ada');
  await expect(page.getByRole('heading', { name: 'Transfer', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Offer', exact: true })).toBeDisabled();
});
