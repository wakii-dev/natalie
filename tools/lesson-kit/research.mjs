#!/usr/bin/env node
/**
 * Safe Parallel Internet & Media Research CLI for Lesson Architect (Claude Code + GLM).
 * Usage:
 *   node tools/lesson-kit/research.mjs research --topic "Solar System" --words "planet,orbit,moon" --media "web,image,audio,video"
 *   node tools/lesson-kit/research.mjs validate --file /tmp/lesson.json
 */

import { readFileSync } from 'node:fs';

const REQUEST_TIMEOUT_MS = 8000;
const USER_AGENT = 'HocCungMsNhu-LessonKit/1.0 (+https://nextjs.org)';

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd[0-9a-f]{2}:/i,
];

function isSafeHttpUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) return false;
    return true;
  } catch {
    return false;
  }
}

function stripTrackingParams(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('utm_source');
    u.searchParams.delete('utm_campaign');
    u.searchParams.delete('utm_content');
    return u.toString();
  } catch {
    return rawUrl;
  }
}

async function fetchJsonSafe(url, options = {}) {
  if (!isSafeHttpUrl(url)) {
    throw new Error(`Unsafe URL blocked: ${url}`);
  }
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(options.timeoutMs || REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchTextSafe(url, options = {}) {
  if (!isSafeHttpUrl(url)) {
    throw new Error(`Unsafe URL blocked: ${url}`);
  }
  const res = await fetch(url, {
    ...options,
    headers: {
      'User-Agent': USER_AGENT,
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(options.timeoutMs || REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.text();
}

async function verifyAssetUrl(url, kind) {
  if (!isSafeHttpUrl(url)) return false;
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok || !isSafeHttpUrl(res.url || url)) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (kind === 'image') return ct.startsWith('image/');
    if (kind === 'audio') {
      return (
        ct.startsWith('audio/') ||
        ct.includes('application/ogg') ||
        ct.includes('video/ogg')
      );
    }
    return true;
  } catch {
    return false;
  }
}

function parseCliArgs(argv) {
  const cmd = argv[2] || 'research';
  const flags = {};
  for (let i = 3; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else {
      flags[key] = 'true';
    }
  }
  return { cmd, flags };
}

async function searchWebKnowledge(topic) {
  const results = [];
  const cleanTopic = String(topic || '').trim().slice(0, 180);
  if (!cleanTopic) return results;

  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (tavilyKey) {
    try {
      const data = await fetchJsonSafe('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: tavilyKey,
          query: `${cleanTopic} educational guide for kids english learning`,
          search_depth: 'basic',
          include_answer: true,
          max_results: 4,
        }),
      });
      if (data?.answer) {
        results.push({
          title: `Tổng hợp kiến thức: ${cleanTopic}`,
          url: data.results?.[0]?.url || 'https://tavily.com',
          snippet: String(data.answer).slice(0, 800),
          provider: 'tavily',
        });
      }
      if (Array.isArray(data?.results)) {
        for (const r of data.results.slice(0, 4)) {
          if (isSafeHttpUrl(r?.url)) {
            results.push({
              title: String(r.title || cleanTopic).slice(0, 120),
              url: String(r.url),
              snippet: String(r.content || '').slice(0, 500),
              provider: 'tavily',
            });
          }
        }
      }
      if (results.length > 0) return results;
    } catch {
      // Fallback cleanly to Wikipedia
    }
  }

  const searchWikipedia = async (lang) => {
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanTopic
    )}&srlimit=3&format=json&origin=*`;
    const searchData = await fetchJsonSafe(searchUrl);
    const hits = searchData?.query?.search;
    if (!Array.isArray(hits)) return [];
    const summaries = await Promise.allSettled(
      hits.slice(0, 2).map(async (hit) => {
        const title = String(hit.title || '').trim();
        if (!title) return null;
        const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          title.replace(/ /g, '_')
        )}`;
        const sumData = await fetchJsonSafe(summaryUrl);
        const pageUrl =
          sumData?.content_urls?.desktop?.page ||
          `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
        if (!isSafeHttpUrl(pageUrl)) return null;
        const rawThumb = sumData?.thumbnail?.source
          ? stripTrackingParams(sumData.thumbnail.source)
          : undefined;
        return {
          title: String(sumData?.title || title).slice(0, 120),
          url: pageUrl,
          snippet: String(sumData?.extract || '').slice(0, 650),
          thumbnail: rawThumb && isSafeHttpUrl(rawThumb) ? rawThumb : undefined,
          provider: `wikipedia-${lang}`,
        };
      })
    );
    return summaries
      .filter((r) => r.status === 'fulfilled' && r.value)
      .map((r) => r.value);
  };

  const [enRes, viRes] = await Promise.allSettled([
    searchWikipedia('en'),
    searchWikipedia('vi'),
  ]);

  if (enRes.status === 'fulfilled') results.push(...enRes.value);
  if (viRes.status === 'fulfilled') results.push(...viRes.value);

  return results.slice(0, 5);
}

async function searchWikipediaAndCommonsImages(queryText, limit = 2) {
  const q = String(queryText || '').trim().slice(0, 100);
  if (!q) return [];

  const candidates = [];

  // 1. Wikipedia PageImages (clean, topic-accurate thumbnails)
  try {
    const wpUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      q
    )}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=640&format=json&origin=*`;
    const wpData = await fetchJsonSafe(wpUrl);
    const pages = Object.values(wpData?.query?.pages || {});
    for (const page of pages) {
      const thumb = page?.thumbnail?.source ? stripTrackingParams(page.thumbnail.source) : '';
      if (!thumb || thumb.includes('.svg') || !isSafeHttpUrl(thumb) || thumb.length > 480) {
        continue;
      }
      candidates.push({
        query: q,
        title: String(page.title || q).slice(0, 100),
        url: thumb,
        provider: 'wikipedia-image',
      });
    }
  } catch {
    // continue to Wikimedia Commons
  }

  // 2. Wikimedia Commons bitmap search
  if (candidates.length < limit * 2) {
    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        q
      )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640&format=json&origin=*`;
      const data = await fetchJsonSafe(apiUrl);
      const pages = Object.values(data?.query?.pages || {});
      for (const page of pages) {
        const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
        if (!info) continue;
        const mime = String(info.mime || '').toLowerCase();
        if (!mime.startsWith('image/') || mime.includes('svg') || mime.includes('tiff')) {
          continue;
        }
        const candidateUrl = stripTrackingParams(info.thumburl || info.url || '');
        if (!isSafeHttpUrl(candidateUrl) || candidateUrl.length > 480) continue;
        candidates.push({
          query: q,
          title: String(page.title || q)
            .replace(/^File:/i, '')
            .replace(/\.[^.]+$/, '')
            .slice(0, 100),
          url: candidateUrl,
          provider: 'wikimedia',
        });
      }
    } catch {
      // ignore
    }
  }

  const verified = [];
  for (const item of candidates) {
    if (verified.length >= limit) break;
    const ok = await verifyAssetUrl(item.url, 'image');
    if (ok) verified.push(item);
  }
  return verified;
}

async function searchImages(topic, words) {
  const pexelsKey = process.env.PEXELS_API_KEY?.trim();
  const queries = [topic, ...words.slice(0, 6)].filter(Boolean);

  if (pexelsKey) {
    try {
      const pexelsResults = await Promise.allSettled(
        queries.slice(0, 6).map(async (q) => {
          const data = await fetchJsonSafe(
            `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=2`,
            { headers: { Authorization: pexelsKey } }
          );
          const photo = Array.isArray(data?.photos) ? data.photos[0] : null;
          const url = photo?.src?.medium || photo?.src?.large;
          if (!isSafeHttpUrl(url)) return null;
          return {
            query: q,
            title: String(photo.alt || q).slice(0, 100),
            url,
            provider: 'pexels',
          };
        })
      );
      const valid = pexelsResults
        .filter((r) => r.status === 'fulfilled' && r.value)
        .map((r) => r.value);
      if (valid.length > 0) return valid;
    } catch {
      // Fallback below
    }
  }

  const settled = await Promise.allSettled(
    queries.slice(0, 6).map((q, idx) => searchWikipediaAndCommonsImages(q, idx === 0 ? 2 : 1))
  );
  const out = [];
  const seenUrls = new Set();
  for (const res of settled) {
    if (res.status !== 'fulfilled') continue;
    for (const img of res.value) {
      if (seenUrls.has(img.url)) continue;
      seenUrls.add(img.url);
      out.push(img);
    }
  }
  return out.slice(0, 8);
}

async function resolveCommonsAudioForWord(word, sourceCurId) {
  const normalizedWord = word.replace(/\s+/g, '_');
  const capitalized =
    normalizedWord.charAt(0).toUpperCase() + normalizedWord.slice(1).toLowerCase();

  const candidateQueries = [];
  if (sourceCurId && /^\d+$/.test(sourceCurId)) {
    candidateQueries.push(
      `https://commons.wikimedia.org/w/api.php?action=query&pageids=${sourceCurId}&prop=imageinfo&iiprop=url|mime&format=json&origin=*`
    );
  }
  const titles = [
    `File:En-us-${normalizedWord}.ogg`,
    `File:En-us-${normalizedWord}.oga`,
    `File:En-uk-${normalizedWord}.ogg`,
    `File:En-us-${capitalized}.ogg`,
  ].join('|');
  candidateQueries.push(
    `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      titles
    )}&prop=imageinfo&iiprop=url|mime&format=json&origin=*`
  );

  for (const apiUrl of candidateQueries) {
    try {
      const data = await fetchJsonSafe(apiUrl);
      const pages = Object.values(data?.query?.pages || {});
      for (const page of pages) {
        const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
        if (!info?.url) continue;
        const cleanUrl = stripTrackingParams(info.url);
        if (!isSafeHttpUrl(cleanUrl)) continue;
        const ok = await verifyAssetUrl(cleanUrl, 'audio');
        if (ok) return cleanUrl;
      }
    } catch {
      // try next
    }
  }
  return undefined;
}

async function fetchDictionaryAudio(words) {
  const cleanWords = words
    .map((w) => String(w || '').trim().toLowerCase().replace(/[^a-z\s-]/g, ''))
    .filter((w) => w.length >= 2 && w.length <= 40)
    .slice(0, 14);

  const settled = await Promise.allSettled(
    cleanWords.map(async (word) => {
      const lookupTerm = word.includes(' ') ? word.split(' ')[0] : word;
      let entry = null;
      try {
        const entries = await fetchJsonSafe(
          `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(lookupTerm)}`
        );
        if (Array.isArray(entries) && entries[0]) entry = entries[0];
      } catch {
        // continue with Commons audio check
      }

      const phonetics = Array.isArray(entry?.phonetics) ? entry.phonetics : [];
      const ipa =
        String(entry?.phonetic || phonetics.find((p) => p?.text)?.text || '')
          .trim()
          .slice(0, 60) || undefined;

      // Extract curid if dictionaryapi points to Wikimedia Commons file
      let sourceCurId = '';
      for (const p of phonetics) {
        const match = String(p?.sourceUrl || '').match(/curid=(\d+)/);
        if (match) {
          sourceCurId = match[1];
          break;
        }
      }

      let audioUrl = '';
      for (const p of phonetics) {
        const rawAudio = String(p?.audio || '').trim();
        if (!rawAudio) continue;
        const normalized = rawAudio.startsWith('//') ? `https:${rawAudio}` : rawAudio;
        if (isSafeHttpUrl(normalized) && (await verifyAssetUrl(normalized, 'audio'))) {
          audioUrl = normalized;
          break;
        }
      }

      if (!audioUrl) {
        audioUrl = (await resolveCommonsAudioForWord(lookupTerm, sourceCurId)) || '';
      }

      const firstMeaning = Array.isArray(entry?.meanings) ? entry.meanings[0] : null;
      const pos = firstMeaning?.partOfSpeech
        ? String(firstMeaning.partOfSpeech).slice(0, 24)
        : undefined;
      const def = firstMeaning?.definitions?.[0];
      const example = def?.example ? String(def.example).slice(0, 200) : undefined;

      if (!ipa && !audioUrl && !example) return null;

      return {
        word,
        lookupTerm,
        pos,
        ipa,
        audioUrl: audioUrl || undefined,
        example,
      };
    })
  );

  return settled
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);
}

async function searchVideos(topic) {
  const cleanTopic = String(topic || '').trim().slice(0, 140);
  if (!cleanTopic) return [];

  const ytKey = process.env.YOUTUBE_API_KEY?.trim();
  if (ytKey) {
    try {
      const apiUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&safeSearch=strict&videoEmbeddable=true&maxResults=4&q=${encodeURIComponent(
        `${cleanTopic} English learning kids ESL`
      )}&key=${encodeURIComponent(ytKey)}`;
      const data = await fetchJsonSafe(apiUrl);
      const items = Array.isArray(data?.items) ? data.items : [];
      return items
        .map((item) => {
          const id = item?.id?.videoId;
          if (!/^[A-Za-z0-9_-]{11}$/.test(String(id || ''))) return null;
          return {
            videoId: id,
            title: String(item?.snippet?.title || cleanTopic).slice(0, 120),
            channel: String(item?.snippet?.channelTitle || '').slice(0, 80),
            url: `https://www.youtube.com/watch?v=${id}`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
            provider: 'youtube-api',
          };
        })
        .filter(Boolean)
        .slice(0, 3);
    } catch {
      // Fallback cleanly below
    }
  }

  try {
    const query = encodeURIComponent(`${cleanTopic} English lesson for kids`);
    const html = await fetchTextSafe(`https://www.youtube.com/results?search_query=${query}`);
    const matches = [...html.matchAll(/"videoId":"([A-Za-z0-9_-]{11})"/g)].map((m) => m[1]);
    const uniqueIds = [...new Set(matches)].slice(0, 5);
    const verified = await Promise.allSettled(
      uniqueIds.map(async (id) => {
        const watchUrl = `https://www.youtube.com/watch?v=${id}`;
        const oembed = await fetchJsonSafe(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
        );
        if (!oembed?.title) return null;
        return {
          videoId: id,
          title: String(oembed.title).slice(0, 120),
          channel: String(oembed.author_name || '').slice(0, 80),
          url: watchUrl,
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
          provider: 'youtube-oembed',
        };
      })
    );
    return verified
      .filter((r) => r.status === 'fulfilled' && r.value)
      .map((r) => r.value)
      .slice(0, 3);
  } catch {
    return [];
  }
}

function validateBundleObject(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, errors: ['Root value must be a JSON object.'] };
  }
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    errors.push('Missing non-empty title.');
  } else if (obj.title.length > 140) {
    errors.push('title exceeds 140 characters.');
  }
  if (typeof obj.summary === 'string' && obj.summary.length > 300) {
    errors.push('summary exceeds 300 characters.');
  }
  if (typeof obj.content !== 'string' || !obj.content.trim()) {
    errors.push('Missing non-empty content.');
  } else if (obj.content.length > 12000) {
    errors.push('content exceeds 12000 characters.');
  }
  if (obj.vocabItems && !Array.isArray(obj.vocabItems)) {
    errors.push('vocabItems must be an array.');
  } else if (Array.isArray(obj.vocabItems)) {
    if (obj.vocabItems.length > 100) errors.push('vocabItems exceeds 100 items.');
    for (const [idx, item] of obj.vocabItems.entries()) {
      if (!item?.en || !item?.vi) {
        errors.push(`vocabItems[${idx}] missing en or vi.`);
      }
      if (item?.image && !isSafeHttpUrl(item.image)) {
        errors.push(`vocabItems[${idx}].image has unsafe or invalid URL.`);
      }
    }
  }
  if (Array.isArray(obj.sources)) {
    for (const [idx, src] of obj.sources.entries()) {
      if (!isSafeHttpUrl(src?.url)) {
        errors.push(`sources[${idx}].url has unsafe or invalid URL.`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

async function main() {
  const { cmd, flags } = parseCliArgs(process.argv);

  if (cmd === 'validate') {
    const rawText = flags.file
      ? readFileSync(String(flags.file), 'utf8')
      : String(flags.json || '');
    const parsed = JSON.parse(rawText);
    const result = validateBundleObject(parsed);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  const topic = String(flags.topic || '').trim();
  const words = String(flags.words || '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
  const mediaSet = new Set(
    String(flags.media || 'web,image,audio,video')
      .split(',')
      .map((m) => m.trim().toLowerCase())
      .filter(Boolean)
  );

  const [webRes, imageRes, audioRes, videoRes] = await Promise.all([
    mediaSet.has('web') ? searchWebKnowledge(topic).catch(() => []) : Promise.resolve([]),
    mediaSet.has('image') ? searchImages(topic, words).catch(() => []) : Promise.resolve([]),
    mediaSet.has('audio') ? fetchDictionaryAudio(words).catch(() => []) : Promise.resolve([]),
    mediaSet.has('video') ? searchVideos(topic).catch(() => []) : Promise.resolve([]),
  ]);

  console.log(
    JSON.stringify(
      {
        topic,
        words,
        web: webRes,
        images: imageRes,
        audio: audioRes,
        videos: videoRes,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
  process.exit(1);
});
