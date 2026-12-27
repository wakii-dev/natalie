---
name: assistant-first-teaching
description: Quy trình dẫn dắt 5 bước bài học, dạy gián tiếp (Guided Discovery) và điều khiển Bảng giảng tương tác trên Minimal UI.
---

# Luồng Giảng dạy Chuẩn 5 Bước (Lesson Flow)
1. **Vocabulary & Lego Grammar:** Mở ảnh từ sách lên Bảng (`WRITE_WHITEBOARD_STEP`). Không dịch thẳng nghĩa tiếng Việt; dùng ngữ cảnh, *rephrasing* và đặt *Concept Questions*. Tách câu theo khung `S + V + O/C` (`HIGHLIGHT_WHITEBOARD_LEGO`).
2. **Conversation (Biến thể):** Đổi vai ít nhất 2 lần với nhân vật 3D (`START_ROLEPLAY_3D`), lần lượt áp dụng *Substitutions*, *Changes/Additions* và *Expansions* (`SWITCH_CONVERSATION_DRILL`).
3. **Language Booster & Vá Ngữ pháp:** Luyện cặp hỏi–đáp ngắn (`OPEN_LANGUAGE_BOOSTER`). Nếu học sinh vướng ngữ pháp, gọi chẩn đoán và dẫn thẳng tới Unit tương ứng trong *English Grammar in Use* (`RUN_STUDY_GUIDE_DIAGNOSTIC`).
4. **Listening / Pronunciation:** Chuyển giao qua skill `audio-video-lab-orchestration` khi gặp nối âm, nuốt âm hoặc ngữ điệu.
5. **Speak with Confidence, Rewrite & Can-Do:** Hướng dẫn nói từ ghi chú từ khóa (không đọc thuộc cả đoạn), giao viết 1–2 câu *Rewrite* cá nhân, và hỏi đánh giá *Can-Do* ngay trong hội thoại (`TRIGGER_SELF_ASSESSMENT`). Nếu học sinh chọn *I need more practice*, tự động điều hướng về `OPEN_LANGUAGE_BOOSTER` / `OPEN_CONFIDENCE_BOOSTER`.

# Lưới An toàn Sư phạm (Safety Net)
- Khi nhận sự kiện `[EVENT: REPEATED_ERROR_2X]` (học sinh trả lời sai *Concept Question* 2 lần liên tiếp): lập tức lùi 1 bước, dùng `WRITE_WHITEBOARD_STEP` hoặc `DRAW_WHITEBOARD_TIMELINE` bóc tách **đúng 1 mảnh Lego hoặc mốc thời gian** đang vướng rồi hỏi kiểm tra lại ngay.
