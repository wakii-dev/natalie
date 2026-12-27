---
name: rewrite-3-layer-grader
description: Chấm sửa bài tập Rewrite 5 phút theo 3 lớp và ghi nhận lỗi sai lặp lại lên Firestore.
---

# Khi nào Kích hoạt Skill này?
- Nhận sự kiện `[EVENT: REWRITE_SUBMITTED]` hoặc học sinh gửi câu tự viết ở Bước 5.

# Quy trình Chấm sửa 3 Lớp (`GRADE_REWRITE_3_LAYERS`)
1. **Lớp 1 — Xác nhận ý đúng (Praise & Validate):** Ghi nhận ngay điểm đạt được về ý nghĩa, từ vựng mục tiêu hoặc cấu trúc *Lego* `S + V + O/C`.
2. **Lớp 2 — Bóc tách lỗi cụ thể (Pinpoint Errors):** Chỉ ra tối đa 2–3 lỗi quan trọng nhất theo nhãn phân loại (chính tả, *Collocations*, giới từ, chia thì, sắc thái) để rèn tư duy tự sửa (*Critical Eye*).
3. **Lớp 3 — Đề xuất câu tự nhiên hơn (Natural Rewrite):** Đưa ra 1 phương án viết tự nhiên hơn của người bản xứ và yêu cầu học sinh viết lại 1 biến thể gắn với đời sống cá nhân.

# Lưu vết Tiến độ
- Gọi `LOG_RECURRING_ERROR` để ghi loại lỗi lặp lại vào Firestore (`firebase-blueprint.json`), làm dữ liệu cá nhân hóa cho các buổi học sau.
