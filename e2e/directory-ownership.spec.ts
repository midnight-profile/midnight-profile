import { expect, test } from '@playwright/test';
import { directoryRow, hasContract, mockAdapter, open, waitForDirectoryReady } from './helpers';

test.beforeEach(async ({ request }) => {
  test.skip(!(await hasContract(request)), 'directory mode needs a contract in config.json');
});

test('owned handles show Owned by me and enable Edit/Transfer', async ({ page }) => {
  await mockAdapter(page, {
    people: [
      { handle: 'tester', name: 'Tester', owner: 'aa'.repeat(32) },
      { handle: 'ada', name: 'Ada', owner: 'bb'.repeat(32) },
    ],
    owns: 'tester',
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();

  const mine = directoryRow(page, /Tester/);
  const other = directoryRow(page, 'Ada');
  await expect(mine.getByText('Owned by me')).toBeVisible();
  await expect(other.getByText('Owned by me')).toHaveCount(0);
  await expect(mine.getByRole('button', { name: 'Edit' })).toBeEnabled();
  await expect(mine.getByRole('button', { name: 'Transfer' })).toBeEnabled();
  await expect(mine.getByRole('button', { name: 'Receive' })).toBeDisabled();
  await expect(other.getByRole('button', { name: 'Edit' })).toBeDisabled();
  await expect(other.getByRole('button', { name: 'Receive' })).toBeEnabled();

  await mine.getByRole('link').click();
  await expect(page).toHaveURL(/\/tester$/);
  await expect(page.getByText('Owned by me')).toBeVisible();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeEnabled();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Receive' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
});

test('ownership follows the connected wallet', async ({ page }) => {
  await mockAdapter(page, {
    people: [
      { handle: 'tester', name: 'Tester', owner: 'aa'.repeat(32) },
      { handle: 'ada', name: 'Ada', owner: 'bb'.repeat(32) },
    ],
    owns: 'tester',
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(directoryRow(page, /Tester/).getByText('Owned by me')).toBeVisible();

  await page.getByRole('button', { name: 'Connected' }).click();
  await expect(page.getByRole('button', { name: 'Connect wallet' })).toBeVisible();
  await expect(page.getByText('Owned by me')).toHaveCount(0);
  await expect(directoryRow(page, /Tester/).getByRole('button', { name: 'Edit' })).toBeDisabled();

  await page.evaluate(() => {
    window.__e2e!.session = { label: 'Wallet B', ownerKey: 'wallet-b' };
    window.__e2e!.owns = null;
  });
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  await expect(page.getByText('Owned by me')).toHaveCount(0);
  await expect(directoryRow(page, /Tester/).getByRole('button', { name: 'Receive' })).toBeEnabled();

  await page.getByRole('button', { name: 'Connected' }).click();
  await page.evaluate(() => {
    window.__e2e!.session = { label: 'Wallet A', ownerKey: 'wallet-a' };
    window.__e2e!.owns = 'tester';
  });
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(directoryRow(page, /Tester/).getByText('Owned by me')).toBeVisible();
  await expect(directoryRow(page, /Tester/).getByRole('button', { name: 'Edit' })).toBeEnabled();
});

test('another wallet does not get Edit on a profile', async ({ page }) => {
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
  await directoryRow(page, /Tester/).getByRole('link').click();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeEnabled();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Receive' })).toBeDisabled();

  await page.getByRole('button', { name: 'Connected' }).click();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeDisabled();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Receive' })).toBeDisabled();

  await page.evaluate(() => {
    window.__e2e!.session = { label: 'Wallet B', ownerKey: 'wallet-b' };
    window.__e2e!.owns = null;
  });
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeDisabled();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Receive' })).toBeEnabled();
});
