# JARVIS GĐ1 — Hero Briefing + Session Recap — Design

**Date:** 2026-12-13 · **Status:** approved (user: "ok. hãy làm đi")
**Umbrella:** assistant làm việc thông minh hơn (JARVIS-style). GĐ1 = 2 tính năng đầu của giao diện trang chủ kiểu JARVIS.

## Mục tiêu

1. **Hero Briefing** — banner trên HomePage: Bubo chào + tóm tắt việc cần làm hôm nay (1 câu), có CTA bấm được, đọc to 1 lần/ngày.
2. **Session Recap** — khi kết buổi học, Bubo tóm tắt buổi vừa xong bằng dữ liệu thật (số từ mới, từ sai, tỷ số duel), thay cho câu generic hiện tại.
3. **Consent khi chèn từ hay sai** (hướng (b) đã duyệt) — khi `startTutorPlan` chèn patternBoost, Bubo nói rõ lý do.
4. **Decay 14 ngày** cho `topErrorPatternBoosts` — entry `lastMissAt` cũ hơn 14 ngày bị bỏ qua (không xoá).

## Không làm (YAGNI)

- Không Status Ring / widget live (GĐ2), không STT (GĐ3), không Mission card (GĐ4).
- Không new panel UI cho Recap — reuse emote line + TTS có sẵn.
- Không thêm npm dependency. Không sửa vocabSrs/game components.

## Kiến trúc

- **Pure util mới `src/utils/companionBriefing.ts`** + test: `buildBriefing(input) → { line: string; tone: 'due'|'weak'|'streak'|'fresh'; cta: 'review'|null }`. Không đụng DOM — test thuần vitest. (CTA chỉ 'review' — HomePage không có handler mở tutor từ banner; tutor vào qua pill VA3D.)
- **Pure helper `duelOutcomeOf(user, bubo)` export từ `companionTutor.ts`** — dùng chung cho `settleDuel` (refactor nhẹ, giữ behavior) và recap ở VA3D. Test trong `companionTutor.test.ts`.
- **HomePage**: banner luôn hiện (vùng Priority Alerts), render `line` + nút CTA. CTA chỉ `'review'` → gọi `onOpenReview?.('part1', undefined, activeClassInfo?.id)` (cùng form với dispatch review-part1 tại HomePage.tsx:522).
- **Speak-once/ngày**: storage key `flyers_last_briefing_at` (convention `flyers_*_v1`); chỉ nói khi `!muted && voiceReply`; vẫn lưu timestamp dù muted (banner vẫn hiện, chỉ bỏ đọc to).
- **Recap** tại VA3D nhánh `next.plan === null` (~1908): trước `advanceStep`, capture `base.plan` → số từ mới (`plan.newWords.length`), danh sách sai (`plan.review.weakWords`, tối đa nêu 2), duel outcome từ `duelOutcomeOf(duelScoreRef.current.user, .bubo)` + tỷ số.
- **Consent** trong `startTutorPlan` (VA3D:1814): nếu `inputs.patternBoost?.length > 0` → line biến thể "mình để ý cậu hay sai mấy từ nên chèn vào buổi này".
- **Decay** trong `topErrorPatternBoosts`: thêm filter `Date.now() - entry.lastMissAt <= 14 * 86400_000`. BuildErrorPatternContext không đổi (LLM context giữ nguyên hành vi).

## Dữ liệu vào buildBriefing

`{ nickname?: string; dueCount: number; patternTop?: { wordKey: string; missCount: number }; streak: number }` — HomePage tự gom từ `guidance.srsSummary.dueEntries`, `readCompanionMemory()`, `topErrorPatternBoosts()[0]`, `companion.streak` (prop `CloudCompanionState`).

## Ưu tiên tone (buildBriefing)

1. `due` — `dueCount > 0`: "Cậu à, có N từ đến hạn ôn…" → CTA review.
2. `weak` — `patternTop` tồn tại: nhắc từ hay sai → CTA null.
3. `streak` — `streak >= 2`: khen streak → CTA null.
4. `fresh` — fallback chào nhẹ → CTA null.

## Edge cases

- `dueCount === 0 && patternTop === undefined` → fresh, không CTA (không ép việc).
- Muted/voiceReply off → banner vẫn hiện, chỉ bỏ TTS.
- Session hoàn thành khi `base.plan` null (không thể) — guard: nếu plan null, giữ câu generic cũ.
- localStorage unavailable (private mode) → try/catch quanh read/write như các key `flyers_*` hiện có.

## Testing

- `companionBriefing.test.ts`: 4 tone + edge (nickname có/không, dueCount 0, patternTop undefined).
- `companionErrorMemory.test.ts`: entry 13 ngày còn vào boost, 15 ngày thì không (truyền `now` tường minh vào `topErrorPatternBoosts(cap, now)`).
- `companionTutor.test.ts`: `duelOutcomeOf` 3 nhánh.
- Component/banner + recap line + consent: verify bằng cách chạy app (`npm run dev`) + kiểm tra logic qua unit test của util.
