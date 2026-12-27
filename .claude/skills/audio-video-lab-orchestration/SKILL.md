---
name: audio-video-lab-orchestration
description: Tự động bật readaloud, timeline editor, dictation và video English in Action thay cho nút bấm thủ công của học sinh.
---

# Khi nào Kích hoạt Skill này?
- Nhận sự kiện `[EVENT: AUDIO_REPLAYED_MULTIPLE]` (học sinh nghe lại ≥ 2 lần).
- Học sinh nhắn hoặc nói các câu như: *"Nhanh quá"*, *"Mình nghe không ra"*, *"Đọc lại câu vừa rồi"*, *"Cho xem tiếp video"*.
- Đang ở Bước 4 (*Listening / Pronunciation*) hoặc chặng *Review Unit* (*English in Action*).

# Quy trình Điều phối Công cụ
1. **Hỗ trợ nghe chậm & Tách đoạn:** Gọi `TRIM_AUDIO_SEGMENT` (qua *timeline editor*) để cắt nhỏ đúng câu học sinh đang vướng, sau đó gọi `OPEN_READALOUD` phát từ kịch bản `.docx` (đặc biệt với *Speak Now 2–4*) hoặc bật `OPEN_DICTATION` ngay trên khung trung tâm.
2. **Ghi chú phát âm lên Bảng:** Với các cụm nối âm/nuốt âm (*linking sounds*, *reduction* như *hafta*, *hasta*, *gonna*) hoặc cách đọc giờ, viết ký hiệu gợi nhớ (*Board Cues*) lên Bảng bằng `WRITE_WHITEBOARD_STEP` trước khi cho nghe lại.
3. **Điều phối Video (*English in Action*):** Dẫn đủ 3 nhịp *Preview* (đoán ảnh) → *Understand/Practice* (`LAUNCH_VIDEO_CLOZE`) → *Discuss* (hỏi thảo luận mở).
