import { profilesFromStateHex } from './state-decode.ts';

const QUERY = `
query($address: HexEncoded!) {
  contractAction(address: $address) {
    state
  }
}
`;

export type PersonLinks = {
  socials: Record<string, string>;
  blocks: Array<{ type: 'link'; title: string; url: string }>;
};

export type Person = {
  handle: string;
  display: string;
  name: string;
  bio: string;
  picture: string | null;
  socials: Record<string, string>;
  blocks: PersonLinks['blocks'];
  owner: string;
};

function isHttpsUrl(raw: unknown): boolean {
  try {
    const url = new URL(String(raw || '').trim());
    return url.protocol === 'https:' && Boolean(url.host);
  } catch {
    return false;
  }
}

function parseLinks(raw: unknown): PersonLinks {
  const empty: PersonLinks = { socials: {}, blocks: [] };
  if (!raw || raw === '{}') return empty;
  try {
    const value = JSON.parse(String(raw));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return empty;
    if ('social' in value || 'blocks' in value) {
      const socials: Record<string, string> = {};
      const social = value.social && typeof value.social === 'object' && !Array.isArray(value.social)
        ? value.social as Record<string, unknown>
        : {};
      for (const [key, href] of Object.entries(social)) {
        if (typeof href === 'string' && isHttpsUrl(href)) socials[key] = href;
      }
      const blocks: PersonLinks['blocks'] = [];
      if (Array.isArray(value.blocks)) {
        for (const item of value.blocks) {
          if (!item || typeof item !== 'object') continue;
          const title = String((item as { title?: unknown }).title || '').trim();
          const url = String((item as { url?: unknown }).url || '').trim();
          if (!title || !isHttpsUrl(url)) continue;
          blocks.push({ type: 'link', title, url });
        }
      }
      return { socials, blocks };
    }
    const socials: Record<string, string> = {};
    for (const [key, href] of Object.entries(value as Record<string, unknown>)) {
      if (typeof href === 'string' && isHttpsUrl(href)) socials[key] = href;
    }
    return { socials, blocks: [] };
  } catch {
    return empty;
  }
}

export function wireToPerson(wire: {
  handle?: string | null;
  name?: string | null;
  bio?: string | null;
  picture?: string | null;
  links?: string | null;
  owner?: string | null;
}): Person {
  const handle = String(wire.handle || '').replace(/^@/, '').toLowerCase();
  const links = parseLinks(wire.links);
  return {
    handle,
    display: handle,
    name: wire.name || handle,
    bio: wire.bio || '',
    picture: isHttpsUrl(wire.picture) ? String(wire.picture) : null,
    socials: links.socials,
    blocks: links.blocks,
    owner: String(wire.owner || '').replace(/^0x/i, '').toLowerCase(),
  };
}

export async function listPeople({
  contract,
  indexer,
}: {
  contract?: string;
  indexer?: string;
}): Promise<Person[]> {
  if (!contract || !indexer) return [];
  const response = await fetch(indexer, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: QUERY,
      variables: { address: contract },
    }),
  });
  if (!response.ok) throw new Error('indexer request failed');
  const payload = await response.json() as {
    errors?: Array<{ message?: string }>;
    data?: { contractAction?: { state?: string } };
  };
  const errors = payload.errors?.map((e) => e.message).filter(Boolean);
  if (errors?.length) throw new Error(errors.join('; '));
  const hex = payload.data?.contractAction?.state;
  if (!hex) return [];
  return profilesFromStateHex(hex).map((wire) => wireToPerson(wire));
}
