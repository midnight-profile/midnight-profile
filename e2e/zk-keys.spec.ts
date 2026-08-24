import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('browser can read DirectoryContract verifier keys', async ({ page, request }) => {
  const probe = await request.get('zk/keys/register.verifier');
  test.skip(!probe.ok(), 'proving keys not built; run npm run compact:zk');

  await open(page);
  const sizes = await page.evaluate(async () => {
    const base = window.__PROFILE_BASE__ || '/';
    const root = new URL(base, location.origin);
    const out: Record<string, number | string> = {};
    for (const id of ['register', 'update', 'offerTransfer', 'acceptTransfer', 'cancelOffer']) {
      const url = new URL(`zk/keys/${id}.verifier`, root).toString();
      const response = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!response.ok) {
        out[id] = `status ${response.status}`;
        continue;
      }
      out[id] = new Uint8Array(await response.arrayBuffer()).byteLength;
    }
    return out;
  });
  expect(sizes.register).toBeGreaterThan(100);
  expect(sizes.update).toBeGreaterThan(100);
  expect(sizes.offerTransfer).toBeGreaterThan(100);
  expect(sizes.acceptTransfer).toBeGreaterThan(100);
  expect(sizes.cancelOffer).toBeGreaterThan(100);
});
