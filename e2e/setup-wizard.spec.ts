import { expect, test } from '@playwright/test';
import { hasContract, open } from './helpers';

test.describe('setup wizard', () => {
  test.beforeEach(async ({ request }) => {
    test.skip(await hasContract(request), 'directory already configured — run with PROFILE_CONTRACT=');
  });

  test('shows Connect, inactive Deploy/Copy, and Lace error', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Setup · Profile');
    await expect(page.getByRole('heading', { name: 'Setup', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect wallet' })).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Deploy directory' })).toBeDisabled();
    await expect(page.getByLabel('Directory contract address')).toHaveValue('');
    await expect(page.getByRole('button', { name: 'Copy' })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Profile' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add' })).toHaveCount(0);
    await expect.poll(async () => page.evaluate(() => typeof window.MidnightProfile?.deploy)).toBe(
      'function',
    );
    await expect
      .poll(async () => page.evaluate(() => window.__profileSetupWizardReady === true))
      .toBe(true);

    await page.getByRole('button', { name: 'Connect wallet' }).nth(1).click();
    await expect(page.locator('#wallet-error')).toContainText(
      /Install a Midnight wallet such as Lace|No Midnight wallet is available/i,
    );
  });

  test('mocked connect → deploy → copy', async ({ page }) => {
    const address = '63d6efc11098499238f2edc9aec6c3d92efd7d66685aa3beaf965a09781a0a21';
    await open(page);
    await expect.poll(async () => page.evaluate(() => typeof window.MidnightProfile?.deploy)).toBe(
      'function',
    );
    await page.evaluate((contract) => {
      const session = { label: 'Lace' };
      window.MidnightProfile!.connect = async () => session;
      window.MidnightProfile!.currentSession = () => session;
      window.MidnightProfile!.disconnect = () => {};
      window.MidnightProfile!.deploy = async () => contract;
    }, address);

    await page.getByRole('button', { name: 'Connect wallet' }).nth(1).click();
    await expect(page.getByRole('button', { name: 'Connected' })).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Deploy directory' })).toBeEnabled();

    await page.getByRole('button', { name: 'Deploy directory' }).click();
    await expect(page.getByRole('button', { name: 'Deployed' })).toBeVisible();
    await expect(page.getByLabel('Directory contract address')).toHaveValue(address);
    await expect(page.getByRole('button', { name: 'Copy' })).toBeEnabled();

    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  });

  test('deep links redirect home until a directory exists', async ({ page }) => {
    await open(page, 'add');
    await expect(page).toHaveURL(/\/midnight-profile\/?$/);
    await expect(page.getByRole('heading', { name: 'Setup', level: 1 })).toBeVisible();

    await open(page, 'unclaimed-name');
    await expect(page).toHaveURL(/\/midnight-profile\/?$/);
    await expect(page.getByRole('heading', { name: 'Setup', level: 1 })).toBeVisible();
  });
});
