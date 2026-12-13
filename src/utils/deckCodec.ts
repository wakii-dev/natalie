import { VocabDeck, VocabItem } from '../data/flyersDecks';

interface CompactDeckPayload {
  t: string;
  s?: string;
  i: Array<[string, string, string?, string?, string?, string?]>;
}

// 'z.' prefix marks a deflate-raw compressed payload; '.' never appears in base64url
const COMPRESSED_PREFIX = 'z.';

function base64UrlToBytes(encoded: string): Uint8Array {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let idx = 0; idx < binary.length; idx += 1) {
    bytes[idx] = binary.charCodeAt(idx);
  }
  return bytes;
}

async function pipeDeflate(bytes: Uint8Array, mode: 'deflate' | 'inflate'): Promise<Uint8Array> {
  const transform =
    mode === 'deflate' ? new CompressionStream('deflate-raw') : new DecompressionStream('deflate-raw');
  const stream = new Blob([bytes.slice()]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function decodeDeckPayload(encoded: string, deckId: string): Promise<VocabDeck | null> {
  try {
    const isCompressed = encoded.startsWith(COMPRESSED_PREFIX);
    const body = isCompressed ? encoded.slice(COMPRESSED_PREFIX.length) : encoded;
    const bytes = base64UrlToBytes(body);
    const jsonBytes = isCompressed ? await pipeDeflate(bytes, 'inflate') : bytes;
    const json = new TextDecoder().decode(jsonBytes);
    const parsed = JSON.parse(json) as CompactDeckPayload;

    if (!parsed || typeof parsed.t !== 'string' || !Array.isArray(parsed.i)) {
      return null;
    }

    const items: VocabItem[] = parsed.i
      .filter((row) => Array.isArray(row) && row[0] && row[1])
      .map((row, index) => ({
        id: `${deckId}-${index + 1}`,
        vi: String(row[0]),
        en: String(row[1]),
        pos: row[2] ? String(row[2]) : undefined,
        ipa: row[3] ? String(row[3]) : undefined,
        example: row[4] ? String(row[4]) : undefined,
        exampleVi: row[5] ? String(row[5]) : undefined,
      }));

    if (items.length === 0) return null;

    return {
      id: deckId,
      title: parsed.t,
      subtitle: parsed.s || `Bộ từ vựng · ${items.length} từ`,
      isCustom: true,
      items,
    };
  } catch {
    return null;
  }
}

export function getBasePath(): string {
  if (typeof window === 'undefined') return '/';
  const path = window.location.pathname;
  if (path.endsWith('/admin')) {
    return path.slice(0, -'admin'.length) || '/';
  }
  const deckSegIndex = path.indexOf('/deck/');
  if (deckSegIndex !== -1) {
    return path.slice(0, deckSegIndex + 1) || '/';
  }
  return path || '/';
}

export async function buildDeckUrl(deck: VocabDeck, absolute = true): Promise<string> {
  const params = new URLSearchParams();
  params.set('deck', deck.id);
  const relative = `${getBasePath()}?${params.toString()}`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${window.location.origin}${relative}`;
}

export function buildAdminUrl(absolute = false): string {
  const relative = `${getBasePath()}?page=admin`;
  if (!absolute || typeof window === 'undefined') {
    return relative;
  }
  return `${window.location.origin}${relative}`;
}

export interface AppRoute {
  view: 'study' | 'admin';
  deckId: string | null;
  encodedData: string | null;
}

export function readAppRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { view: 'study', deckId: null, encodedData: null };
  }
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/\/+$/, '');
  const isAdmin = params.get('page') === 'admin' || path.endsWith('/admin');

  if (isAdmin) {
    return { view: 'admin', deckId: null, encodedData: null };
  }

  let deckId = params.get('deck');
  const deckSegIndex = path.indexOf('/deck/');
  if (!deckId && deckSegIndex !== -1) {
    deckId = decodeURIComponent(path.slice(deckSegIndex + '/deck/'.length)) || null;
  }

  return {
    view: 'study',
    deckId,
    encodedData: params.get('d'),
  };
}
