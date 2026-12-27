---
name: lesson-kit-packaging
description: Chuẩn hóa dữ liệu BoardStep, ưu tiên ảnh sách và đóng gói bài học vào tools/lesson-kit (dành cho /admin và Teacher flow).
---

# Quy tắc Nạp Học liệu & Ảnh Minh họa
Khi đóng gói bài học mới vào `tools/lesson-kit` (hoặc chuyển đổi từ `SCAN_WHITEBOARD_OCR`):
1. **Thứ tự ưu tiên nguồn ảnh cục bộ (`public/assets/lessons/...`):**
   - Ưu tiên 1: Ảnh phần *Preview* của *English in Action*.
   - Ưu tiên 2: Ảnh phần *Vocabulary* trong *Speak Now 1–4 SB*.
   - Ưu tiên 3: Tranh tình huống trong *English Grammar in Use*.
2. **Cấu trúc `BoardStep`:** Mỗi bước giảng phải khai báo rõ `step_id`, `asset_path` (nếu có), `lego_segments` (tách `S`, `V`, `O/C`, phần mở rộng), `board_cues` (nối âm/timeline), và `concept_question` đi kèm.
3. **Xuất bản Đa kênh (`/admin`):** Sau khi gọi `GENERATE_LESSON_KIT`, tự động tạo đồng thời **Short Link** (cho học sinh ôn cùng Trợ lý 3D) và **Worksheet Print Layout** (`EXPORT_WORKSHEET_PRINT`) để giáo viên in phát tại lớp.
