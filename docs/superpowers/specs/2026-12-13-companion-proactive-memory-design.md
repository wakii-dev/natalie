# Bubo Chủ Động + Có Ký Ức — Design Spec

- **Ngày:** 2026-12-13
- **Trạng thái:** Đã duyệt qua brainstorming (5/5 mục được user OK)
- **Phạm vi:** Phase 1 (Chủ động đồng hành) + Phase 2 (Memory) của yêu cầu "biến Bubo thành bạn đồng hành"

## 1. Mục tiêu

Trợ lý 3D Bubo hiện chỉ trả lời khi được hỏi. Spec này làm Bubo:

1. **Chủ động** — tự chào khi quay lại, nhắc từ SRS đến hạn, bình luận khi chơi game, nhắc chăm pet/streak, hỏi han định kỳ, kiểm tra từ vựng, cứu streak.
2. **Có ký ức** — nhớ tên gọi, sở thích, chuyện đã kể, tiến độ SRS/yếu; dùng ký ức trong hội thoại.
3. **Nói được** — mọi lời mới của Bubo được đọc thành tiếng (TTS tiếng Việt + câu Anh mẫu).
4. **Chỉ chủ động khi user thật sự đang dùng app** — window focus + có di chuột/bàn phím gần đây.

## 2. Kiến trúc tổng thể

Toàn bộ **client-side**, không đụng Firestore (rules có whitelist field hard-code tại `users/{userId}/companion/state` — thêm field memory phải sửa `firestore.rules`, ngoài phạm vi). Fallback GLM→Gemini trong chat route **không đổi cơ chế**.

**File tạo mới:**
- `src/utils/companionMemory.ts` — đọc/ghi memory localStorage + parse `memoryNote`.
- `src/utils/companionProactivity.ts` — engine đánh giá trigger + cooldown + focus gate.

**File sửa:**
- `src/components/VirtualAssistant3D.tsx` — nghe event proactive → bubble + TTS; gửi memory/journey trong chat context.
- `app/api/assistant/chat/route.ts` — prompt thêm mục "Ký ức"/"Lộ trình học"; contract JSON thêm field optional `memoryNote`.
- `src/utils/vocabSrs.ts` — chỉ đọc; thêm pure read helper nếu còn thiếu.

**Không đụng:** `firestore.rules`, `firebase-applet-config.json`, `metadata.json`, `firebase-blueprint.json`, cơ chế fallback cc-driver→Gemini.

**Luồng dữ liệu:**

```
[SRS localStorage · companion/state · pet mood · companionMemory]
        → companionProactivity (đánh giá trigger + focus gate + cooldown)
        → CustomEvent PROACTIVE_MESSAGE_EVENT
        → VirtualAssistant3D: bubble + TTS + chips

[companionMemory + SRS/progress snapshot]
        → chat request context (memory, journey)
        → route.ts prompt
        → JSON out (7 field cũ + memoryNote)
        → client parse → writeCompanionMemory
```

## 3. Module Memory — `companionMemory.ts`

Một key localStorage duy nhất: `flyers_companion_memory_v1`.

```ts
interface CompanionMemory {
  version: 1;
  nickname: string;        // "" = chưa biết tên
  preferences: string[];   // tối đa 5, ví dụ "thích game Word Rain"
  chatDigest: string[];    // tối đa 12 dòng nén hội thoại cũ
  lastSession: { endedAt: number; excerpt: string }; // 12 tin nhắn phiên trước, nối "Người dùng: ... | Bubo: ..."
  updatedAt: number;
}
```

**Nạp memory từ hội thoại:**
- Contract JSON chat thêm field `memoryNote` (optional, ≤120 ký tự, "" nếu không có gì): model điền khi user bộc lộ fact lâu dài ("gọi mình là Nam", "em thích rồng").
- Client parse: khớp "gọi mình là X" → `nickname`; còn lại → push `preferences` (cap 5, không trùng).
- Model để trống → fallback regex phía client trên tin nhắn user hiện tại (tìm "gọi mình là X", "tên mình là X").
- Phiên chat đầu với `nickname === ""` → system prompt bảo Bubo tự nhiên hỏi tên 1 lần.

**Nhật ký hội thoại nén (không gọi LLM thêm):**
- Mỗi lượt chat push 1 dòng nén (câu đầu mỗi bên, ≤80 ký tự) vào log cục bộ 24 dòng.
- Log đầy → nén nửa cũ hơn (giữ câu đầu) vào `chatDigest` (cap 12).

**`lastSession`:** đóng chat panel / tab → lưu 12 tin nhắn gần nhất của phiên.

**API:** `readCompanionMemory()` / `writeCompanionMemory(partial)` — try/catch, storage hỏng → trả default (theo mẫu `readPetStatus()` trong `petBridge.ts`). Không nhân đôi dữ liệu lộ trình — đọc live từ nguồn (SRS storage, companion state).

## 4. Giọng nói + Hỏi han + Focus Gate

### 4a. TTS

Dùng sẵn `speakVietnameseOrMixed()` (`src/utils/assistantAudio.ts:107`, Web Speech API, giọng `vi` fallback `en`) + `speakEnglish()` (`src/utils/speech.ts`). Không thêm dependency.

- Mọi lời mới của Bubo (chat reply, proactive, hỏi han): hiện bubble + gọi `speakVietnameseOrMixed(replyVi)`; xong nối `speakEnglish(englishPhrase)` qua callback `onEnd` nếu có câu Anh.
- Nút mute hiện có → truyền `muted` như cũ. TTS không hỗ trợ → im lặng, bubble vẫn hiện.
- Autoplay policy: trình duyệt chỉ cho phát audio sau gesture đầu tiên của user — khớp với focus gate (Bubo chỉ nói khi user đang tương tác).

### 4b. Hỏi han + Kiểm tra

- **Hỏi han:** im lặng 10–15 phút trong phiên → "cậu đang làm gì vậy?" / "thấy bài hôm nay khó không?" — tối đa 1 lần/15 phút.
- **Kiểm tra:** quiz từ SRS yếu ngẫu nhiên — "nhớ không, 'backyard' nghĩa là gì nè?"
- Trả lời qua quick-reply chips (2–3 gợi ý, ví dụ "dễ!", "khó quá") + gõ tự do. Chips đi qua `sendChatMessage` hiện có — **không thêm API mới**.

### 4c. Focus Gate

- Listener `mousemove`/`keydown`/`pointerdown` (throttle 2s) cập nhật `lastActivityAt`.
- Trigger chỉ bắn khi `document.hasFocus()` **và** có input trong 60 giây gần nhất.
- Trigger xảy ra khi không focus → bỏ qua, **trừ `welcome-back`** (chờ focus trở lại rồi bắn).

## 5. Engine Chủ Động — `companionProactivity.ts`

Event: `PROACTIVE_MESSAGE_EVENT = 'flyers-companion-proactive'`.

```ts
interface ProactiveMessage {
  trigger: 'welcome-back' | 'srs-due' | 'game-comment' | 'care-nudge'
         | 'check-in' | 'streak-save';
  kind: 'statement' | 'question';   // question → hiện chips
  text: string;
  englishPhrase?: string;
  emote: Assistant3DEmote;          // dùng emote hiện có
  action: string;                   // action 3D hiện có
  suggestedAction?: AssistantNavTarget;
  chips?: string[];
  priority: 1 | 2 | 3;
}
```

**Bảng trigger:**

| Trigger | Nguồn dữ liệu | Điều kiện | Ưu tiên | Cooldown |
|---|---|---|---|---|
| `welcome-back` | companion/state `lastActiveDate`+`streak` | focus đầu tiên sau nghỉ ≥4h | 1 | 1 LLM call/ngày (localStorage `lastWelcomeAt`); LLM lỗi → template tức thì |
| `srs-due` | localStorage SRS `flyers_vocab_srs_v1_*` | due ≥5 từ, lúc mở app hoặc vừa xong lesson | 2 | 1 lần/session |
| `game-comment` | `LIVE_ACTIVITY_EVENT` (win/combo/miss) | đang chơi game | 3 | 20s |
| `care-nudge` | pet mood decay (happiness/satiety <25) | pet đang tệ | 2 | 30 phút |
| `check-in` | đồng hồ phiên + focus gate | im lặng 10–15 phút | 3 | 15 phút |
| `streak-save` | streak + giờ hiện tại | <2h đến nửa đêm và chưa học hôm nay | 1 | 1 lần/ngày |

- `game-comment`: câu cảm thán canned (không gọi LLM), cụm theo outcome (great/combo/miss).
- `welcome-back`: duy nhất 1 trigger gọi LLM (tóm tắt phiên trước + streak) — fail/timeout → template tức thì, không hiện lỗi.
- `srs-due`: nêu số từ + kèm nút `next-quest`.

**Scheduler:**
- Check định kỳ 30s + event-driven (live activity, pet care sync, focus change).
- Focus gate trước mọi thứ.
- Hàng đợi ưu tiên: chỉ priority cao nhất được bắn; pri 3 chờ nếu đang hội thoại trong chat panel.
- Không cắt TTS đang đọc.
- Cooldown toàn cục 90s giữa 2 proactive bất kỳ + cooldown riêng từng loại (bảng trên).
- Trần khối lượng ~6 proactive/giờ học.

## 6. Chat Route — `route.ts`

**`AssistantContextPayload` thêm (cả 2 optional, thiếu → prompt bỏ mục đó, backward compatible):**

```ts
memory?: { nickname?: string; preferences?: string[]; digest?: string[] };
journey?: { srsDueCount?: number; weakWords?: { en: string; vi: string }[]; deckSummary?: string };
```

**Prompt thêm mục, ghép dưới context màn hình hiện tại:**

```
KÝ ỨC VỀ NGƯỜI DÙNG:
- Tên gọi: {nickname | "(chưa biết — hãy tự nhiên hỏi tên cậu ấy 1 lần)"}
- Sở thích: {preferences}
- Chuyện đã kể: {3 dòng digest gần nhất}
LỘ TRÌNH HỌC: {deckSummary}; {srsDueCount} từ sắp quên, yếu nhất: {weakWords}
```

**Rule hành vi mới trong prompt:** chủ động nhắc từ yếu khi liên quan; xưng gọi theo nickname; không kể lại chuyện cũ quá 1 lần/phiên.

**Contract JSON thêm `memoryNote` (optional ≤120 ký tự, "" nếu không có):**
- Path Gemini: thêm property vào `responseSchema`, **không** đưa vào `required`.
- Path GLM (askLLM): thêm 1 dòng mô tả vào json contract.
- `assistantReplyParser`: thiếu/"" là hợp lệ.
- `normalizeAssistantPayload`: sanitize 120 ký tự.
- 7 field cũ + cơ chế fallback GLM→Gemini **không đổi**.

## 7. Lỗi & Kiểm thử

**Xử lý lỗi:**
- localStorage đầy/hỏng → try/catch toàn bộ, default, Bubo "quên" và hỏi tên lại — không crash.
- `welcome-back` LLM fail/timeout → template tức thì, không hiện lỗi.
- TTS không hỗ trợ → im lặng, bubble vẫn hiện.
- Route thiếu `memory`/`journey` → prompt bỏ mục, vẫn 200.

**Vitest (node env):**
1. `companionMemory`: round-trip; cap preferences 5 / digest 12; parse memoryNote (nickname vs preference); storage hỏng → default.
2. `companionProactivity`: cooldown toàn cục + từng loại; focus/activity gate chặn; hàng đợi priority; trần khối lượng.
3. Route test mở rộng: sanitize `memoryNote` 120; thiếu memory/journey vẫn 200; parser chấp nhận thiếu field mới.
4. Thủ công: chat thường (GLM) → Bubo hỏi tên lần đầu → gọi nickname phiên sau; welcome-back khi quay lại; SRS due ≥5 hiện nudge; game comment hiện; mute = im lặng.

## 8. Ngoài phạm vi (YAGNI)

- Voice input (mic).
- OS notification khi tab background.
- Sync memory lên Firestore (chặn bởi rules — nâng cấp sau nếu constraint bỏ).
- Piper WASM (~50MB/giọng) — chỉ nếu chất giọng Web Speech không đạt.
- Multi-user profile trên 1 máy.
