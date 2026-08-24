import { expect, test } from '@playwright/test';
import { directoryRow, hasContract, mockAdapter, open, waitForDirectoryReady } from './helpers';

test.beforeEach(async ({ request }) => {
  test.skip(!(await hasContract(request)), 'directory mode needs a contract in config.json');
});

test('owner can edit a profile', async ({ page }) => {
  await mockAdapter(page, {
    people: [
      {
        handle: 'tester',
        name: 'Tester',
        bio: 'Writes machines.',
        picture: 'https://cdn.example/tester.png',
        socials: { github: 'https://github.com/tester' },
        owner: 'aa'.repeat(32),
      },
    ],
    owns: 'tester',
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await directoryRow(page, /Tester/).getByRole('button', { name: 'Edit' }).click();
  await expect(page).toHaveURL(/\/edit\/tester$/);
  await expect(page.getByRole('heading', { name: 'Edit', level: 1 })).toBeVisible();
  await expect(page.getByText('tester', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Tester');
  await expect(page.getByLabel('Description (optional)')).toHaveValue('Writes machines.');
  await expect(page.getByLabel('GitHub (optional)')).toHaveValue('https://github.com/tester');
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();

  await page.getByLabel('Name', { exact: true }).fill('Ada');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/tester$/);
  await expect(page.getByRole('heading', { name: 'Ada', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
});

test('edit stays open when the wallet disconnects; Save goes inactive', async ({ page }) => {
  await mockAdapter(page, {
    people: [{ handle: 'tester', name: 'Tester', owner: 'aa'.repeat(32) }],
    owns: 'tester',
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await directoryRow(page, /Tester/).getByRole('button', { name: 'Edit' }).click();
  await expect(page.getByRole('heading', { name: 'Edit', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();

  await page.getByRole('button', { name: 'Connected' }).click();
  await expect(page).toHaveURL(/\/edit\/tester$/);
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();

  await page.evaluate(() => {
    window.__e2e!.session = { label: 'Wallet B', ownerKey: 'wallet-b' };
    window.__e2e!.owns = null;
  });
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  await expect(page).toHaveURL(/\/edit\/tester$/);
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
});
