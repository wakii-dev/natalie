import { VocabItem } from '../data/flyersDecks';

export interface TextSegment {
  text: string;
  bold: boolean;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expandVariants(item: VocabItem): string[] {
  const rawList = [item.en, ...(item.acceptedEn ?? [])];
  const tokens = new Set<string>();

  for (const raw of rawList) {
    const slashParts = raw
      .split(/\/|\s+[–-]\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of slashParts) {
      if (part.includes('...')) {
        part
          .split('...')
          .map((chunk) => chunk.trim())
          .filter(Boolean)
          .forEach((chunk) => tokens.add(chunk));
      } else {
        tokens.add(part);
      }
    }
  }

  // Handle common inflections present in example sentences (e.g., looks like, looks similar to)
  for (const token of Array.from(tokens)) {
    if (token.startsWith('look ')) {
      tokens.add(`looks ${token.slice(5)}`);
    }
    if (!token.includes(' ') && /^[a-z]+$/i.test(token)) {
      tokens.add(`${token}s`);
      tokens.add(`${token}es`);
    }
  }

  return Array.from(tokens).sort((a, b) => b.length - a.length);
}

export function splitExampleHighlights(
  sentence: string,
  item: VocabItem
): TextSegment[] {
  const variants = expandVariants(item);
  if (variants.length === 0) {
    return [{ text: sentence, bold: false }];
  }

  const patternParts = variants.map((variant) => {
    const escaped = escapeRegExp(variant);
    const startBoundary = /^\w/.test(variant) ? '\\b' : '';
    const endBoundary = /\w$/.test(variant) ? '\\b' : '';
    return `${startBoundary}${escaped}${endBoundary}`;
  });

  const regex = new RegExp(`(${patternParts.join('|')})`, 'gi');
  const parts = sentence.split(regex);

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      bold: variants.some((v) => v.toLowerCase() === part.toLowerCase()),
    }));
}
