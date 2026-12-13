# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Owner-Only PII Isolation**: `users/{userId}` contains `email` and `photoURL`. Only `request.auth.uid == userId` may `get`, `create`, or `update` that document; `list` on `/users` is strictly denied (`false`). `/users/{userId}/companion/state` is strictly owner-only (`docId == 'state'`, bounded numeric/array fields, immutable `userId` and `createdAt`). Roster and submission records store only `studentName` and `nickname` (never email).
2. **Verified Email Mandate**: All client writes (`create`, `update`) require `request.auth != null && request.auth.token.email_verified == true`.
3. **Zero-Trust Teacher RBAC**: Teacher privilege is NEVER read from client claims or user-editable profile fields. `isTeacher()` requires verified email matching a bootstrapped teacher email (`minhnhu2610.ntmn@gmail.com`, `taikhoan759503@gmail.com`), or existence of `/teachers/{request.auth.uid}`. Only `isTeacher()` can write `/teachers/*`, `/classes/{classId}`, `/classInvites/*`, `/classes/{classId}/lessons/*`, `/classes/{classId}/worksheets/*`, or `/assignments/*`.
4. **Classroom Enrollment Gate (Master Gate)**:
   - `/classes/{classId}` cannot be listed by students, preventing scraping of `joinCode`.
   - Students can self-enroll in `/classMemberships/{classId}__{studentUid}` ONLY if the parent `/classes/{classId}` exists with `status == 'active'`, `studentId == request.auth.uid`, `status == 'active'`, and `incoming().joinCode` matches the parent classroom's `joinCode`.
   - Students cannot un-pause themselves if a teacher sets their membership `status` to `'paused'`.
5. **Class Content Isolation**:
   - Reading `/classes/{classId}/lessons/*` and `/classes/{classId}/worksheets/*` requires `isTeacher()` OR (`isActiveClassMember(classId)` AND `status == 'published'`).
   - Submitting `/classes/{classId}/worksheets/{worksheetId}/submissions/{studentUid}` requires `isOwner(studentUid)`, `isActiveClassMember(classId)`, parent worksheet `status == 'published'`, and students cannot modify `teacherFeedback` or set `status: 'reviewed'`.
   - Assignments with a specific `classId` (`!= 'all'`) restrict `get` and `submissions` writes to `isActiveClassMember(classId)`.
6. **Immutable Ownership & Timestamps**: `uid`, `userId`, `teacherId`, `studentId`, `classId`, `lessonId`/`worksheetId`/`assignmentId`, `createdAt`, and `joinedAt` cannot change after creation; timestamps must equal `request.time`.
7. **Per-Class Leaderboard Isolation**: `/classes/{classId}/leaderboard/{studentUid}` stores only non-PII ranking stats (`studentName`, `companionType`, `companionName`, `xp`, `level`, `streak`, `bestStreak`, `masteredWordsCount`). Only `isTeacher()` or `isActiveClassMember(classId)` may read (`get`/`list`) entries within that class. Writes (`create`/`update`) require `isVerifiedUser()`, `isOwner(studentUid)`, `isActiveClassMember(classId)` (or `isTeacher()`), strict numeric bounds, and `updatedAt == request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Teacher Privilege**: Student attempts to create `/teachers/{studentUid}`.
2. **Student Creating or Archiving Classroom**: Student creates or updates `/classes/{classId}`.
3. **Classroom Scraping**: Student issues `list` on `/classes` or `/classInvites` to harvest join codes.
4. **Forced Class Enrollment Without Join Code**: Student creates `/classMemberships/{classId}__{studentUid}` with a guessed or `'DIRECT'` join code not matching `/classes/{classId}.joinCode`.
5. **Self-Reactivating Paused Student**: Paused student updates `/classMemberships/{classId}__{studentUid}` setting `status: 'active'`.
6. **Non-Member Reading Class Lesson**: Student not in class `cls-a` attempts `get` or `list` on `/classes/cls-a/lessons/*`.
7. **Reading Draft Lesson or Draft Worksheet**: Enrolled student attempts `get` or `list` on a lesson/worksheet where `status == 'draft'`.
8. **Student Forging Teacher Worksheet Feedback**: Student submits `/classes/{classId}/worksheets/{wId}/submissions/{studentUid}` with `status: 'reviewed'` or `teacherFeedback: '10 điểm'`.
9. **Cross-Student Worksheet Snooping**: Student A attempts `get` or `list` on `/classes/{classId}/worksheets/{wId}/submissions/{studentB}`.
10. **Submitting Vocab Assignment to Closed or Foreign Class**: Student outside `cls-a` writes `/assignments/hw-cls-a/submissions/{studentUid}`.
11. **Shadow Field Injection on Lesson/Worksheet**: Teacher writes `/classes/{classId}/worksheets/{wId}` with extra field `bypassGrade: true`.
12. **Unverified Teacher Email Spoofing**: Request with teacher email and `email_verified: false`.
13. **Cross-Student Leaderboard Score Tampering**: Student A attempts to create or update `/classes/{classId}/leaderboard/{studentB}`.
14. **Non-Member Leaderboard Scraping**: Student outside `cls-a` attempts `get` or `list` on `/classes/cls-a/leaderboard`.
15. **Leaderboard Out-of-Bounds / Poisoned Score**: Student writes `xp: 999999999` or `bestStreak < streak` or injects `email` into `/classes/{classId}/leaderboard/{studentUid}`.
