# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Master Admin Authority**: Only verified `shalinidubey.in@gmail.com` or UIDs explicitly listed in `/admins/{uid}` can create, update, or permanently delete student records, fee records, attendance registers, homework assignments, announcements, study materials, quizzes, exam results, timetables, or institute settings.
2. **No Self-Assigned Roles**: A newly authenticated user creating `/users/{uid}` cannot assign themselves `admin`, `student`, or `parent` unless verified via a matching `/invites/{inviteId}` document (created by Admin) or the bootstrapped admin email. Otherwise, they are restricted to `role: 'pending'`.
3. **Strict PII Isolation**: Student personal details (`/students/{studentId}`), user profiles (`/users/{userId}`), fee records (`/fees/{feeId}`), attendance logs (`/attendance/{recordId}`), and exam results (`/examResults/{resultId}`) can only be read by an Admin or the specific student/parent whose verified email matches `email` or `parentEmail` on the document.
4. **Homework & Quiz Subcollection Isolation**: Student homework submissions (`/homeworks/{homeworkId}/submissions/{studentId}`) and quiz attempts (`/quizzes/{quizId}/attempts/{attemptId}`) validate `studentUid == request.auth.uid` on creation and prevent students from tampering with `grade` or `feedback` fields.
5. **Permanent Deletion Integrity**: Admin `delete` operations on `/students/{studentId}` (and related records) permanently remove the document from Firestore.
6. **Temporal Integrity & Strict Schema Keys**: All `createdAt` and `updatedAt` fields must match `request.time` (`serverTimestamp()`), all document IDs must match `^[a-zA-Z0-9_\-]+$`, and all writes must pass `hasOnly` / `hasAll` key checks with bounded string and array sizes.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Privilege Escalation on Signup**: Non-admin user tries to create `/users/{uid}` with `{ role: 'admin' }`. -> **DENIED**.
2. **Self-Role Tampering on Update**: Student tries to update `/users/{uid}` changing `role` from `'student'` to `'admin'`. -> **DENIED**.
3. **Ghost / Shadow Field Injection**: Authenticated user injects `{ isVerified: true, extraBypass: 1 }` into `/users/{uid}` or `/homeworks/{id}/submissions/{sid}`. -> **DENIED** by `keys().hasOnly(...)`.
4. **Email Spoofing (Unverified Email)**: User with `email_verified: false` attempts to read or write `/students/{id}` or `/admins/{uid}`. -> **DENIED**.
5. **PII Blanket Scraping**: Student A attempts `getDocs(collection(db, 'students'))` without filtering to their own email, or attempts `getDoc(doc(db, 'students', 'other_student'))`. -> **DENIED**.
6. **Unauthorized Student Deletion**: Non-admin (student or parent) attempts `deleteDoc(doc(db, 'students', 'EEP-2026-1001'))`. -> **DENIED**.
7. **Homework Grade Tampering**: Student updates `/homeworks/{hwId}/submissions/{studentId}` attempting to set `status: 'Reviewed'` and `grade: 'A+'`. -> **DENIED** by `affectedKeys().hasOnly(['notes', 'attachmentName', 'attachmentDataUrl', 'updatedAt'])`.
8. **Fake Announcement Injection**: Student or Parent attempts to `setDoc` on `/announcements/{id}` or delete an announcement. -> **DENIED**.
9. **ID Poisoning / Resource Exhaustion**: Attacker attempts to write a document with ID exceeding 128 chars or containing invalid symbols (`../admin`), or a string exceeding `maxLength`. -> **DENIED** by `isValidId()` and `.size()` checks.
10. **Parent Fee Manipulation**: Parent attempts to update `/fees/{feeId}` changing `totalAmount` from `3000` to `1` instead of only updating payment fields. -> **DENIED**.
11. **Forged Timestamp Backdating**: Client attempts to create `/students/{id}` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`. -> **DENIED**.
12. **Admin Record Creation by Non-Admin**: Non-admin attempts to create `/admins/{uid}` to elevate themselves. -> **DENIED**.
