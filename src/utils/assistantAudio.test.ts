import { describe, expect, it } from 'vitest';
import { splitBilingualSegments } from './assistantAudio';

describe('splitBilingualSegments', () => {
  it('routes quoted English time expressions to the en voice inside Vietnamese sentences', () => {
    expect(
      splitBilingualSegments('Nhìn lên mặt đồng hồ nhé: với 1:40, đọc là “twenty to two”.')
    ).toEqual([
      { text: 'Nhìn lên mặt đồng hồ nhé: với 1:40, đọc là', lang: 'vi' },
      { text: 'twenty to two', lang: 'en' },
    ]);
  });

  it('alternates vi and en segments accurately for Lego sentence breakdowns', () => {
    expect(
      splitBilingualSegments('Tách lõi câu: Chủ ngữ “My long-term goal” + Động từ “is”.')
    ).toEqual([
      { text: 'Tách lõi câu: Chủ ngữ', lang: 'vi' },
      { text: 'My long-term goal', lang: 'en' },
      { text: 'Động từ', lang: 'vi' },
      { text: 'is', lang: 'en' },
    ]);
  });

  it('handles multiple single-quoted English collocations cleanly', () => {
    expect(
      splitBilingualSegments("Bạn thử đoán nghĩa 'entry-level job' và 'dream job' nhé!")
    ).toEqual([
      { text: 'Bạn thử đoán nghĩa', lang: 'vi' },
      { text: 'entry-level job', lang: 'en' },
      { text: 'và', lang: 'vi' },
      { text: 'dream job', lang: 'en' },
      { text: 'nhé!', lang: 'vi' },
    ]);
  });

  it('keeps numbers attached to English labels like Studio 3D and Part 1', () => {
    expect(splitBilingualSegments('Mình có Studio 3D và Ngữ pháp')).toEqual([
      { text: 'Mình có', lang: 'vi' },
      { text: 'Studio 3D', lang: 'en' },
      { text: 'và Ngữ pháp', lang: 'vi' },
    ]);
    expect(
      splitBilingualSegments("Chính tả Part 1: luyện câu với 'twenty to two'.")
    ).toEqual([
      { text: 'Chính tả', lang: 'vi' },
      { text: 'Part 1:', lang: 'en' },
      { text: 'luyện câu với', lang: 'vi' },
      { text: 'twenty to two', lang: 'en' },
    ]);
  });

  it('does not misclassify plain Vietnamese words like to, trong, trang, theo as English', () => {
    expect(
      splitBilingualSegments('Đọc to trong trang này theo mẫu nhé!')
    ).toEqual([
      { text: 'Đọc to trong trang này theo mẫu nhé!', lang: 'vi' },
    ]);
  });

  it('preserves English contractions without falsely splitting on apostrophes', () => {
    expect(
      splitBilingualSegments("Câu mẫu: I'm preparing and I'm happy nhé!")
    ).toEqual([
      { text: 'Câu mẫu:', lang: 'vi' },
      { text: "I'm preparing and I'm happy", lang: 'en' },
      { text: 'nhé!', lang: 'vi' },
    ]);
  });
});
