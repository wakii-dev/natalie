import { getStore } from '@netlify/blobs';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

function validateDeck(deck) {
  if (!deck || typeof deck.title !== 'string' || !deck.title.trim()) return null;
  if (!Array.isArray(deck.items) || deck.items.length === 0 || deck.items.length > 2000) return null;
  const items = deck.items
    .filter((it) => it && typeof it.vi === 'string' && it.vi && typeof it.en === 'string' && it.en)
    .map((it, index) => ({
      id: typeof it.id === 'string' && it.id ? it.id : `row-${index + 1}`,
      vi: String(it.vi),
      en: String(it.en),
      pos: typeof it.pos === 'string' ? it.pos : undefined,
      ipa: typeof it.ipa === 'string' ? it.ipa : undefined,
      example: typeof it.example === 'string' ? it.example : undefined,
      exampleVi: typeof it.exampleVi === 'string' ? it.exampleVi : undefined,
    }));
  if (items.length === 0) return null;
  return {
    id: deck.id,
    title: deck.title,
    subtitle:
      typeof deck.subtitle === 'string' && deck.subtitle
        ? deck.subtitle
        : `Bộ từ vựng · ${items.length} từ`,
    isCustom: true,
    items,
  };
}

export default async (req, context) => {
  const slug = context.params.slug;
  if (!SLUG_RE.test(slug)) return json({ error: 'invalid slug' }, 400);
  const store = getStore({ name: 'decks', consistency: 'strong' });

  if (req.method === 'GET') {
    const deck = await store.get(slug, { type: 'json' });
    return deck ? json(deck) : json({ error: 'not found' }, 404);
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    const body = await req.text();
    if (body.length > 400_000) return json({ error: 'too large' }, 413);
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      return json({ error: 'bad json' }, 400);
    }
    const deck = validateDeck(parsed);
    if (!deck) return json({ error: 'invalid deck' }, 400);
    deck.id = slug;
    await store.setJSON(slug, deck);
    return json(deck);
  }

  if (req.method === 'DELETE') {
    await store.delete(slug);
    return json({ ok: true });
  }

  return json({ error: 'method not allowed' }, 405);
};

export const config = { path: '/api/decks/:slug' };
