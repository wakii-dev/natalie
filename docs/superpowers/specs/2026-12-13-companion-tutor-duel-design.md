# Gia sư Đấu Trí — Bubo Dẫn Buổi Học + Đấu Trí — Design Spec

- **Ngày:** 2026-12-13
- **Trạng thái:** Đã duyệt qua brainstorming (tất cả mục đã user OK, gồm Mục 8 bảng tâm lý)
- **Phạm vi:** Gia sư trực tuyến (Bubo dẫn buổi học) + Đấu trí (duel) + 4 cơ chế tương tác + thuật toán tâm lý. **Xây TRÊN Spec A** (`2026-12-13-companion-proactive-memory-design.md` — proactive + memory).

## 1. Mục tiêu

Spec A làm Bubo chủ động + có ký ức. Spec này biến Bubo thành **gia sư dẫn buổi học**: học sinh chỉ cần follow theo assistant là hiểu bài, tuân theo thuật toán spaced repetition (tránh nhồi), vừa học vừa chơi minigame, đấu trí ganh đua với Bubo.

1. **Buổi học 5 bước** — Khởi động → Học từ mới → Luyện → Chơi đấu trí → Chốt; thanh tiến độ "Bước x/5".
2. **Auto-pilot có chạm dừng** — Bubo tự chọn công cụ có sẵn + mở tool + giải thích, dừng ở điểm chốt chờ học sinh, comment, rồi advance.
3. **Đấu trí** — Bubo có điểm ảo chạy song song trong minigame; chốt thắng/thua cuối hoạt động; nợ trận (rematch) phiên sau.
4. **4 tương tác** — học sinh dạy Bubo (Feynman), nợ trận, cho Bubo ăn thưởng, unlock đổi thú cưng.
5. **Tâm lý** — bảng thuật toán tâm lý (Mục 8) cài vào slot của buổi học.
6. **Tránh nhồi** — chunk 4–6 từ mới/buổi, tỷ lệ ôn:mới 70:30, thuật toán SM-2 hiện có của SRS quyết định từ — spec KHÔNG đụng thuật toán SRS.

## 2. Kiến trúc tổng thể

Client-side, không đụng Firestore rules. `companionType` **đÃ** nằm trong whitelist `users/{userId}/companion/state` (CloudCompanionState) nên đổi thú cưng lưu cloud an toàn; các counter buổi học mới đặt localStorage.

**File tạo mới:**
- `src/utils/companionTutor.ts` — `buildSessionPlan()` + state buổi học (localStorage `flyers_companion_tutor_v1`) + điểm ảo Bubo + nợ trận + tease templates + mốc unlock.

**File sửa:**
- `src/components/VirtualAssistant3D.tsx` — lesson runner UI (thanh "Bước x/5", chips bước); auto-pilot gọi `executeNavOrCare()` (dòng 1555 — sẵn hỗ trợ nav targets + care actions 'feed'/'soothe'); nghe `LIVE_ACTIVITY_EVENT` để tính điểm Bubo + detect hoàn thành bước.
- `app/api/assistant/chat/route.ts` — context thêm `tutor?` (optional, backward compatible), prompt thêm mục "BUỔI HỌC HIỆN TẠI".
- `src/components/CompanionHabitatSection.tsx` — picker thú cưng sẵn có (`draftBuddyType`, dòng 213) thêm khóa/mở theo mốc.

**Không đụng:** `firestore.rules`, các game component (MemoryMatchGame, GameHub, ...), fallback GLM→Gemini, cơ chế Spec A (đắp thêm, không sửa).

**Luồng dữ liệu:**

```
[vocabSrs buildSrsReviewSummary · companion readLearningSignals · poolItems]
        → companionTutor.buildSessionPlan()
        → TutorSessionState {plan 5 bước, ôn:mới 70:30} (localStorage flyers_companion_tutor_v1)
        → VirtualAssistant3D: lesson runner + auto-pilot (executeNavOrCare)
        → LIVE_ACTIVITY_EVENT (score/outcome/win/lose) → buboVirtualScore → chốt đấu
        → grantPetCareRewards() sau mỗi bước xong
        → completedSessions++ → mốc 3/7 → unlock companionType
```

## 3. Buổi học 5 bước — `companionTutor.ts`

Một key localStorage duy nhất: `flyers_companion_tutor_v1`.

```ts
interface TutorSessionState {
  version: 1;
  plan: SessionPlan | null;        // null = đang không có buổi
  stepIndex: number;               // 0..4 (bước đang đứng)
  completedSessions: number;       // tổng buổi hoàn thành 5 bước (đếm unlock)
  duelDebtOwedAt: number | null;   // thua Bubo → timestamp nợ; trả nợ xong → null
  lastCompletedAt: number;
}

interface SessionPlan {
  warmup: { word: VocabItem };      // Bước 1: 1 từ due có recallPercent thấp nhất
  newWords: VocabItem[];            // Bước 2: 4–6 từ mới (chưa có trong SRS)
  practice: { tool: 'dictation' | 'part1'; wordKeys: string[] }; // Bước 3
  duel: { tool: 'minigame' };       // Bước 4
  review: { weakWords: VocabItem[] }; // Bước 5 (Chốt): từ sai trong buổi + top yếu
  createdAt: number;
}
```

**Chọn từ (tránh nhồi):**
- Nguồn: `buildSrsReviewSummary({uid, poolItems, masteryMap, learningSignals})` — `dueEntries` có `priorityScore`/`recallPercent`/`card.lapses`; `readLearningSignals()` có `wrongCount`/`correctCount` per word (storage `flyers_learning_signals_v1_<uid>`).
- **Ôn (≈70% số từ trong plan):** `dueEntries` sort `priorityScore` giảm dần (priorityScore = (isDue?1000:0) + overdueHours×4 + lapses×35 + (100−recallPercent)).
- **Mới (≈30%):** `poolItems` chưa có trong SRS — lấy 4–6 từ theo thứ tự lesson. **Chunk cứng: tối đa 6 từ mới/buổi.**
- Lịch ôn do SM-2 hiện có (`applySm2Step`, `nextReviewAt`) xếp — spec chỉ ĐỌC SRS.
- Xong đủ 5 bước → `completedSessions++`, `plan = null`. Thoát giữa buổi → giữ state, phiên sau Bubo nhắc tiếp (Zeigarnik, Mục 8).

## 4. Auto-pilot có chạm dừng

Bubo dẫn, học sinh follow:

| Bước | Bubo làm (auto) | Chạm dừng (chờ user) |
|---|---|---|
| 1 Khởi động | chào + warmed-up với 1 từ due yếu nhất: "'backyard' — nhớ không nè?" | user trả lời chips ("nhớ!", "quên rồi") |
| 2 Học từ mới | mở flashcards (`executeNavOrCare('flashcards')`), đọc nghĩa + ví dụ từng từ | user bấm chip "tiếp" / gõ |
| 3 Luyện | mở dictation hoặc part1, giải thích đề | user LÀM bài — detect qua LIVE_ACTIVITY_EVENT (exit/win/lose) |
| 4 Chơi đấu trí | mở minigame, tuyên bố cách tính điểm, câu khiêu khích (tease) | user chơi — Bubo điểm ảo chạy song song |
| 5 Chốt | tổng kết thắng/thua đấu + từ sai hôm nay + cho ăn + khen | user chọn chip "học tiếp buổi mới" / "nghỉ" |

- Auto-select tool qua `executeNavOrCare()` — không thêm API mới.
- Comment giữa bước: template canned (Mục 7), không gọi LLM.
- **Chỉ advance khi:** completion event đến HOẶC user bấm chip. Không tự skip bước.
- **Autonomy (Mục 8):** cuối bước 2 Bubo hỏi "muốn Luyện trước hay Chơi luôn?" — chip tráo bước 3↔4 theo lựa chọn.
- User mở tool khác ngoài plan → Bubo comment "công cụ đó cũng hay, mà buổi học của mình đang dở nè" (1 lần/buổi) rồi im, không ép.

## 5. Đấu trí (Duel)

- **Điểm Bubo ảo:** VirtualAssistant3D nghe `LIVE_ACTIVITY_EVENT` → `companionTutor` cộng dồn `buboVirtualScore` theo mỗi round của user: Bubo "trả lời đúng" với xác suất seed theo level Bubo (khoảng 60–75%, hằng số `BUBO_ACCURACY_MIN/MAX`). Hiển thị cạnh điểm user trong bubble/chat panel.
- **Chốt thắng/thua cuối hoạt động** (đã duyệt): so điểm khi nhận exit/win/lose → Bubo tuyên bố bằng template (kèm tease Mục 7).
- **Nợ trận:** thua Bubo → `duelDebtOwedAt = now`. Phiên sau, trigger `welcome-back`/`check-in` (Spec A) thấy nợ → Bubo rủ: "còn nợ mình 1 trận đó, giờ trả nợ không?". Chốt thắng user ở buổi sau → `duelDebtOwedAt = null`.
- Không sửa game component — điểm Bubo chỉ nằm trong bubble/chat panel.

## 6. Bốn cơ chế tương tác

### 6a. Học sinh dạy Bubo (Feynman)
- Biến thể bước 3, kích khi `completedSessions % 3 === 2` (buổi thứ 3, 6, 9...): Bubo "giả quên" 1 từ từ SRS yếu ngẫu nhiên — "ui, 'backyard' nghĩa gì nhỉ, cậu dạy mình với?" + chips gợi ý nghĩa. Trả lời đúng → Bubo khen template. Không gọi LLM.

### 6b. Nợ trận — xem Mục 5.

### 6c. Cho Bubo ăn thưởng (Reciprocity)
- Mỗi bước xong → `grantPetCareRewards({treats: 1, happinessDelta: +5, satietyDelta: +3, caption: template})` (hàm sẵn `petBridge.ts`). Variable reward nhân đôi theo Mục 8.

### 6d. Unlock đổi thú cưng
- Mốc theo `completedSessions`: **3 buổi → mở fox (Pip)**, **7 buổi → mở dragon (Draco)** (hằng số `UNLOCK_FOX_SESSIONS`/`UNLOCK_DRAGON_SESSIONS`). Owl (Bubo) sẵn.
- `CompanionHabitatSection` picker sẵn (`draftBuddyType`) thêm lock/badge mốc; chọn species đã mở lưu qua path hiện có — `companionType` đã whitelist Firestore.

## 7. Chọc ghẹo (Tease) — template canned

Bucket theo hành vi, no-LLM, random trong bucket:

| Bucket | Kích hoạt | Ví dụ |
|---|---|---|
| hoàn thành | bước 3/4 xong (win) | "Xong nhanh thế? Cậu làm mình hơi bị áp lực đó nha 😤" |
| học mãi không thuộc | cùng từ sai ≥3 lần (`wrongCount`) | "Lại 'beautiful' hả... Thôi mình đọc chậm cho nè: beau-ti-ful~" |
| sai | outcome miss/danger | "Ai nha, cậu cố tình nhường mình đúng không đó?" |
| thắng Bubo | chốt user thắng | "Được lắm! Mình xin thua... Lần sau MÌNH sẽ thắng đó!" |
| thua Bubo | chốt Bubo thắng | "Hê hê mình thắng rồi nè! Nhưng cho cậu 1 cơ hội trả nợ đó 😏" |

**Cap ≤2 tease/buổi** (quá nhiều → phiền).

## 8. Bảng tâm lý (đã duyệt)

| Nguyên lý | Cài ở đâu |
|---|---|
| Endowed progress | Mở buổi: "Bước 1/5 — coi như cậu đã đi được 20% rồi nè!" (khởi động = quà sẵn) |
| Goal gradient | Thanh "Bước x/5" luôn hiển thị; bước 4 xong → "sắp đến rồi, chỉ còn chốt!" |
| Variable reward | Sau bước 2/3: base 1 bánh, xác suất ~20% ×2 (2 bánh) |
| Reciprocity | Cho Bubo ăn sau mỗi bước (6c) — Bubo "vui/no" phản hồi thật qua pet mood |
| Autonomy | Chips tráo bước 3↔4 (Mục 4) |
| Peak-end | Bước 5 luôn kết bằng thắng/thua dramatized + khen + unlock/XP nếu có |
| Zeigarnik + curiosity | Buổi dở → welcome-back nhắc "buổi trước còn 2 bước chưa xong đó"; mở buổi teaser: "hôm nay có 1 từ cậu hay sai đó, thử không?" |

**Đạo đức:** khuyến khích học thật, không guilt-trip, không streak-shaming. Mọi nudge tuân theo volume cap Spec A (~6 proactive/giờ).

## 9. Chat Route — `route.ts` (mở rộng Spec A)

**`AssistantContextPayload` thêm (optional, thiếu → prompt bỏ mục, backward compatible):**

```ts
tutor?: {
  lessonStep?: string;   // "Khởi động" | "Học từ mới" | "Luyện" | "Chơi đấu trí" | "Chốt"
  stepProgress?: string; // "Bước 2/5"
  currentWords?: { en: string; vi: string }[];
  duel?: { userScore: number; buboScore: number };
};
```

**Prompt thêm mục (ghép dưới context màn hình + KÝ ỨC của Spec A):**

```
BUỔI HỌC HIỆN TẠI: {stepProgress} — {lessonStep}. Từ đang học: {currentWords}. Tỷ số đấu: cậu {userScore} — mình {buboScore}.
```

**Rule hành vi thêm:** giữ vai gia sư xưng "mình"; tham chiếu từ trong plan khi user hỏi; điểm đấu do client tính — model chỉ diễn giải kết quả, không tự bịa tỷ số.

7 field cũ + `memoryNote` (Spec A) + cơ chế fallback GLM→Gemini **không đổi**.

## 10. Lỗi & Kiểm thử

**Lỗi:**
- localStorage đầy/hỏng → try/catch toàn bộ, trả default (mẫu `readPetStatus()`), buổi mới — không crash.
- LIVE_ACTIVITY_EVENT không đến (user không chơi bước 4) → timeout mềm 10 phút → Bubo hỏi chip "chơi tiếp không?".
- SRS rỗng (user mới) → plan chỉ từ mới 4–6, bỏ phần ôn.
- Route thiếu `tutor` → prompt bỏ mục, vẫn 200.

**Vitest (node env):**
1. `companionTutor`: `buildSessionPlan` (tỷ lệ 70:30, chunk cap 6, sort priorityScore); `buboVirtualScore` nằm khoảng 60–75% accuracy; nợ trận save/clear; tease bucket random + cap 2/buổi; unlock mốc 3/7; storage hỏng → default.
2. Route test thêm (file `route.test.ts` có sẵn): thiếu `tutor` context vẫn 200; sanitize field tutor.
3. Thủ công: follow trọn 1 buổi 5 bước; tráo bước 3↔4 qua chips; thua → phiên sau Bubo rủ trả nợ; đủ 3 buổi → fox mở khóa trong picker; mute = im lặng, bubble vẫn hiện.

## 11. Ngoài phạm vi (YAGNI)

- Voice input trả lời quiz (mic) — chips + gõ đủ.
- LLM sinh câu tease động — template canned đủ.
- PvP thật giữa 2 user.
- Sửa thuật toán SM-2 / SRS.
- Rig 3D mới theo species — dùng `Companion3DRig` hiện có.
- Lưu buổi học lên Firestore (whitelist rules chặn field mới — nâng cấp sau nếu constraint bỏ).
