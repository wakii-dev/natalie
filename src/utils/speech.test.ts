import { describe, expect, it } from 'vitest';
import { formatWordSpelling, spellEnglishWord } from './speech';

describe('speech spelling helpers', () => {
  it('formats a single word as uppercase hyphen-separated letters', () => {
    expect(formatWordSpelling('butterfly')).toBe('B - U - T - T - E - R - F - L - Y');
  });

  it('formats multi-word phrases with slash separators and strips ellipsis/punctuation', () => {
    expect(formatWordSpelling('ice cream...')).toBe('I - C - E  /  C - R - E - A - M');
    expect(formatWordSpelling('post-office!')).toBe('P - O - S - T - O - F - F - I - C - E');
  });

  it('returns empty string for empty or punctuation-only input', () => {
    expect(formatWordSpelling('')).toBe('');
    expect(formatWordSpelling('   ...  ')).toBe('');
  });

  it('spellEnglishWord returns formatted display string safely in node environment', () => {
    expect(spellEnglishWord('kite')).toBe('K - I - T - E');
    expect(spellEnglishWord('   ')).toBe('');
  });
});
