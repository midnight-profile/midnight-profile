import { expect, test } from '@playwright/test';
import { directoryRow, hasContract, mockAdapter, open, waitForDirectoryReady } from './helpers';

test.beforeEach(async ({ request }) => {
  test.skip(!(await hasContract(request)), 'directory mode needs a contract in config.json');
});

test('owner can offer transfer and recipient can accept', async ({ page }) => {
  const receiveTag = 'bb'.repeat(32);
  await mockAdapter(page, {
    people: [{ handle: 'tester', name: 'Tester', owner: 'aa'.repeat(32) }],
    owns: 'tester',
    receiveCode: receiveTag,
  });
  await open(page);
  await waitForDirectoryReady(page);

  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await directoryRow(page, /Tester/).getByRole('button', { name: 'Transfer' }).click();
  await expect(page).toHaveURL(/\/transfer\/tester$/);
  await expect(page.getByRole('heading', { name: 'Transfer', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel offer' })).toBeDisabled();

  await page.getByLabel('Receive code').fill(receiveTag);
  await page.getByRole('button', { name: 'Offer', exact: true }).click();
  await expect.poll(async () => page.evaluate(() => window.__e2e?.offers.length)).toBe(1);
  expect(await page.evaluate(() => (window.__e2e?.offers[0] as { handle: string }).handle)).toBe(
    'tester',
  );
  await expect(page.getByRole('button', { name: 'Cancel offer' })).toBeEnabled();

  await page.getByRole('button', { name: 'Connected' }).click();
  await page.getByRole('link', { name: 'Profile' }).click();
  await waitForDirectoryReady(page);

  await page.evaluate(() => {
    window.__e2e!.session = { label: 'Wallet B', ownerKey: 'wallet-b' };
    window.__e2e!.owns = null;
  });
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.getByRole('button', { name: 'Connected' })).toBeVisible();
  await expect(directoryRow(page, /Tester/).getByRole('button', { name: 'Receive' })).toBeEnabled();

  await directoryRow(page, /Tester/).getByRole('button', { name: 'Receive' }).click();
  await expect(page).toHaveURL(/\/receive\/tester$/);
  await expect(page.getByLabel('Receive code')).toHaveValue(receiveTag);
  await expect(page.getByRole('button', { name: 'Accept offer' })).toBeEnabled();

  await page.getByRole('button', { name: 'Accept offer' }).click();
  await expect.poll(async () => page.evaluate(() => window.__e2e?.accepts.length)).toBe(1);
  await expect(page).toHaveURL(/\/tester$/);
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeEnabled();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Receive' })).toBeDisabled();

  await page.getByRole('button', { name: 'Connected' }).click();
  await page.evaluate(() => {
    window.__e2e!.session = { label: 'Wallet A', ownerKey: 'wallet-a' };
    window.__e2e!.owns = null;
  });
  await page.getByRole('button', { name: 'Connect wallet' }).click();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Edit' })).toBeDisabled();
  await expect(page.locator('.profile-actions').getByRole('button', { name: 'Receive' })).toBeEnabled();
});
