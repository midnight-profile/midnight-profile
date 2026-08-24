import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type MockPerson = {
  handle: string;
  display?: string;
  name: string;
  bio?: string;
  picture?: string | null;
  socials?: Record<string, string>;
  blocks?: Array<{ title: string; url: string }>;
  owner?: string;
};

export type AdapterMock = {
  people?: MockPerson[];
  /** When a string, only that handle is owned while a session exists. */
  owns?: string | null;
  receiveCode?: string;
};

declare global {
  interface Window {
    MidnightProfile?: Record<string, unknown>;
    __profileSetupWizardReady?: boolean;
    __PROFILE_BASE__?: string;
    __e2e?: {
      session: { label: string; ownerKey?: string } | null;
      people: MockPerson[];
      owns: string | null;
      receiveCode: string;
      pending: string | null;
      connectCalls: number;
      publishCalls: number;
      offers: unknown[];
      accepts: unknown[];
      cancels: unknown[];
    };
  }
}

/** Pages shell publishes config at /config.json (no Axum /api). */
export async function hasContract(request: APIRequestContext): Promise<boolean> {
  const cfg = await request
    .get('config.json')
    .then((r) => r.json())
    .catch(() => ({} as { contract?: string }));
  return Boolean(cfg.contract);
}

export async function waitForMidnightProfile(page: Page): Promise<void> {
  await expect
    .poll(async () => page.evaluate(() => typeof window.MidnightProfile?.connect), {
      timeout: 30_000,
    })
    .toBe('function');
}

export async function waitForDirectoryReady(page: Page): Promise<void> {
  await waitForMidnightProfile(page);
  await expect(page.getByText('Loading profiles…')).toHaveCount(0, { timeout: 30_000 });
}

/** Navigate under baseURL (leading `/` would escape `/midnight-profile/`). */
export async function open(page: Page, path = ''): Promise<void> {
  const cleaned = path.replace(/^\//, '');
  await page.goto(cleaned === '' ? './' : cleaned);
}

/**
 * Patch `window.MidnightProfile` before the Leptos app mounts.
 * Call before `page.goto`.
 */
export async function mockAdapter(page: Page, mock: AdapterMock = {}): Promise<void> {
  await page.addInitScript((opts: AdapterMock) => {
    const state = {
      session: null as { label: string; ownerKey?: string } | null,
      people: (opts.people ?? []).map((person) => ({
        handle: person.handle,
        display: person.display ?? person.handle,
        name: person.name,
        bio: person.bio ?? '',
        picture: person.picture ?? null,
        socials: person.socials ?? {},
        blocks: person.blocks ?? [],
        owner: person.owner ?? '',
      })),
      owns: opts.owns === undefined ? null : opts.owns,
      receiveCode: opts.receiveCode ?? 'bb'.repeat(32),
      pending: null as string | null,
      connectCalls: 0,
      publishCalls: 0,
      offers: [] as unknown[],
      accepts: [] as unknown[],
      cancels: [] as unknown[],
    };
    window.__e2e = state;

    const patch = () => {
      const api = window.MidnightProfile;
      if (!api) return;

      api.listPeople = async () => state.people;
      api.connect = async () => {
        state.connectCalls += 1;
        if (!state.session) {
          state.session = { label: 'Lace', ownerKey: 'wallet-a' };
        }
        return state.session;
      };
      api.currentSession = () => state.session;
      api.disconnect = () => {
        state.session = null;
      };
      api.ownsHandle = (handle: string, _owner?: string) => {
        if (!state.session) return false;
        if (typeof state.owns === 'string') {
          return handle === state.owns;
        }
        return false;
      };
      api.publish = async (payload: { handle?: string; replace?: boolean }) => {
        state.publishCalls += 1;
        const handle = String(payload?.handle || '')
          .replace(/^@/, '')
          .toLowerCase();
        const taken = state.people.some((person) => person.handle === handle);
        if (taken && !payload?.replace) {
          throw new Error('Handle is taken.');
        }
        const existing = state.people.find((person) => person.handle === handle);
        const next = {
          handle,
          display: handle,
          name: String((payload as { name?: string }).name || handle),
          bio: String((payload as { bio?: string }).bio || ''),
          picture: (payload as { picture?: string | null }).picture || null,
          socials: {},
          blocks: [],
          owner: existing?.owner || 'aa'.repeat(32),
        };
        if (existing) {
          Object.assign(existing, next);
        } else {
          state.people.push(next);
        }
        if (state.session) {
          state.owns = handle;
        }
      };
      api.offerTransfer = async (opts: { handle?: string; owner?: string }) => {
        state.offers.push(opts);
        state.pending = String(opts.owner || '')
          .replace(/^0x/i, '')
          .toLowerCase();
      };
      api.cancelOffer = async (opts: unknown) => {
        state.cancels.push(opts);
        state.pending = null;
      };
      api.acceptTransfer = async (opts: { handle?: string }) => {
        state.accepts.push(opts);
        const handle = String(opts.handle || '');
        const person = state.people.find((row) => row.handle === handle);
        if (person) {
          person.owner = state.receiveCode;
        }
        state.owns = handle;
        state.pending = null;
      };
      api.pendingOffer = async () => state.pending;
      api.receiveCode = () => state.receiveCode;
      api.formatError = (err: unknown) => {
        if (err instanceof Error) return err.message;
        return String(err || 'Something went wrong.');
      };
      api.deploy = async () => 'aa'.repeat(32);
    };

    window.addEventListener('midnight-profile-ready', patch);
  }, mock);
}

export function directoryRow(page: Page, name: string | RegExp) {
  return page.locator('.directory-row').filter({ hasText: name });
}
