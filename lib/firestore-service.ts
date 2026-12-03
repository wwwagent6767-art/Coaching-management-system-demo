import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { db, BOOTSTRAPPED_ADMIN_EMAIL, handleFirestoreError, OperationType } from './firebase';
import {
  InstituteSettings,
  Student,
  FeeRecord,
  AttendanceRecord,
  Homework,
  HomeworkSubmission,
  Announcement,
  StudyMaterial,
  OnlineQuiz,
  QuizAttempt,
  ExamResult,
  ClassTimetable,
  InAppNotification,
  ActivityLog,
  BackupRecord,
  UserProfile,
  RoleInvite,
  LoginAttempt,
  InstituteTask,
  StudentDoubt,
  PtmRequest,
} from './types';

// Clean undefined fields before Firestore writes
export function cleanPayload<T extends Record<string, any>>(obj: T): Record<string, any> {
  const result: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val !== undefined) {
      result[key] = val;
    }
  }
  return result;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const rand = Math.random().toString(36).slice(2, 7);
  return `${cleanPrefix}-${Date.now()}-${rand}`;
}

export function formatTimestamp(ts: any): string {
  if (!ts) return new Date().toISOString();
  if (ts instanceof Timestamp) return ts.toDate().toISOString();
  if (typeof ts?.toDate === 'function') return ts.toDate().toISOString();
  if (typeof ts === 'string') return ts;
  return new Date().toISOString();
}

export const DEFAULT_INSTITUTE_SETTINGS: Omit<InstituteSettings, 'updatedAt'> = {
  name: 'EXPERT EDUCATION POINT',
  tagline: 'Empowering Minds, Shaping Successful Futures',
  logoUrl: '',
  registrationNo: 'REG/EDU/2026',
  phone: '+91 98765 43210',
  altPhone: '',
  email: 'contact@experteducationpoint.com',
  address: 'Knowledge Park III, Sector 15',
  city: 'New Delhi',
  state: 'Delhi',
  pincode: '110001',
  website: 'www.experteducationpoint.com',
  currentSession: '2026-2027',
  feeDeadlineDay: 10,
  currencySymbol: '₹',
  smsGatewayEnabled: true,
  whatsappAlertsEnabled: true,
  emailAlertsEnabled: true,
  principalName: 'Institute Director',
  defaultLanguage: 'en',
  classes: [
    { id: 'class-9', name: 'Class 9th - Foundation' },
    { id: 'class-10', name: 'Class 10th - Board Foundation' },
    { id: 'class-11-pcm', name: 'Class 11th - Science (PCM)' },
    { id: 'class-12-pcb', name: 'Class 12th - Science (PCB)' },
  ],
  batches: [
    { id: 'batch-morning', name: 'Morning Batch A (07:00 AM - 09:30 AM)' },
    { id: 'batch-evening', name: 'Evening Batch B (04:30 PM - 07:00 PM)' },
    { id: 'batch-weekend', name: 'Weekend Special Batch (09:00 AM - 01:00 PM)' },
  ],
  feeStructures: [
    { id: 'fs-9', classId: 'class-9', className: 'Class 9th - Foundation', tuitionFeeMonthly: 2500, examFee: 500, studyMaterialFee: 1500, admissionFee: 2000 },
    { id: 'fs-10', classId: 'class-10', className: 'Class 10th - Board Foundation', tuitionFeeMonthly: 3000, examFee: 600, studyMaterialFee: 2000, admissionFee: 2000 },
    { id: 'fs-11', classId: 'class-11-pcm', className: 'Class 11th - Science (PCM)', tuitionFeeMonthly: 4500, examFee: 1000, studyMaterialFee: 3500, admissionFee: 3000 },
    { id: 'fs-12', classId: 'class-12-pcb', className: 'Class 12th - Science (PCB)', tuitionFeeMonthly: 4500, examFee: 1000, studyMaterialFee: 3500, admissionFee: 3000 },
  ],
};

// =========================================================================
// File Upload / Download Helpers
// =========================================================================
export function readFileAsDataUrl(file: File, maxBytes: number = 350000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`File size (${Math.round(file.size / 1024)}KB) exceeds ${Math.round(maxBytes / 1024)}KB limit.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function optimizeImageAsDataUrl(
  file: File,
  maxSourceBytes: number = 5 * 1024 * 1024,
  maxOutputChars: number = 780000
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid JPG, PNG, or WebP image file.');
  }
  if (file.size > maxSourceBytes) {
    const maxMb = (maxSourceBytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '');
    throw new Error(`Image size (${(file.size / (1024 * 1024)).toFixed(2)}MB) exceeds ${maxMb}MB limit.`);
  }

  const rawDataUrl = await readFileAsDataUrl(file, maxSourceBytes);

  // Preserve original small PNG/WebP (keeps logo transparency) if already compact
  if (
    (file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/svg+xml') &&
    rawDataUrl.length <= 280000
  ) {
    return rawDataUrl;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const tryEncode = (maxDim: number, quality: number, mime: string): string => {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (!w || !h) return rawDataUrl;

          if (w > maxDim || h > maxDim) {
            const scale = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return rawDataUrl;
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL(mime, quality);
        };

        // Keep PNG transparency if compact enough after resize
        if (file.type === 'image/png') {
          const pngUrl = tryEncode(800, 0.92, 'image/png');
          if (pngUrl.length <= maxOutputChars) {
            resolve(pngUrl);
            return;
          }
        }

        const attempts: Array<[number, number]> = [
          [900, 0.88],
          [800, 0.82],
          [720, 0.72],
          [600, 0.62],
          [480, 0.52],
        ];
        for (const [dim, qual] of attempts) {
          const encoded = tryEncode(dim, qual, 'image/jpeg');
          if (encoded.length <= maxOutputChars) {
            resolve(encoded);
            return;
          }
        }

        reject(new Error('Image resolution is too complex to fit within database limits. Please try a simpler image.'));
      } catch {
        reject(new Error('Failed to process uploaded image.'));
      }
    };
    img.onerror = () => reject(new Error('Could not decode selected image file.'));
    img.src = rawDataUrl;
  });
}

export function triggerFileDownload(filename: string, dataUrlOrContent: string, fallbackText?: string) {
  const link = document.createElement('a');
  if (dataUrlOrContent && (dataUrlOrContent.startsWith('data:') || dataUrlOrContent.startsWith('blob:'))) {
    link.href = dataUrlOrContent;
  } else {
    const content = fallbackText || `EXPERT EDUCATION POINT\nDocument: ${filename}\nGenerated: ${new Date().toLocaleString()}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    link.href = URL.createObjectURL(blob);
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// =========================================================================
// Settings & Activity Logs
// =========================================================================
export async function getOrInitSettings(isAdminUser: boolean): Promise<InstituteSettings> {
  const path = 'settings/institute';
  try {
    const ref = doc(db, 'settings', 'institute');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as InstituteSettings;
    }
    if (isAdminUser) {
      const payload = cleanPayload({
        ...DEFAULT_INSTITUTE_SETTINGS,
        updatedAt: serverTimestamp(),
      });
      await setDoc(ref, payload);
      return { ...DEFAULT_INSTITUTE_SETTINGS, updatedAt: new Date().toISOString() };
    }
    return { ...DEFAULT_INSTITUTE_SETTINGS, updatedAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveSettings(settings: InstituteSettings): Promise<void> {
  const path = 'settings/institute';
  try {
    const ref = doc(db, 'settings', 'institute');
    await setDoc(ref, cleanPayload({
      ...settings,
      name: settings.name.slice(0, 120),
      currentSession: settings.currentSession.slice(0, 40),
      updatedAt: serverTimestamp(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function logActivity(type: ActivityLog['type'], title: string, detail: string, actorName: string): Promise<void> {
  const id = generateSafeId('act');
  const path = `activityLogs/${id}`;
  try {
    await setDoc(doc(db, 'activityLogs', id), {
      id,
      type,
      title: title.slice(0, 160),
      detail: detail.slice(0, 300),
      actorName: actorName.slice(0, 120),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log error:', err);
  }
}

export async function getActivityLogs(): Promise<ActivityLog[]> {
  const path = 'activityLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.slice(0, 20).map((d) => d.data() as ActivityLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// =========================================================================
// Students & Permanent Deletion & Invites
// =========================================================================
export async function listStudents(role: string, userEmail: string): Promise<Student[]> {
  const path = 'students';
  try {
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as Student);
    }
    if (role === 'student') {
      const q = query(collection(db, path), where('email', '==', userEmail));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as Student);
    }
    if (role === 'parent') {
      const q = query(collection(db, path), where('parentEmail', '==', userEmail));
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as Student);
    }
    return [];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getStudentById(studentId: string): Promise<Student | null> {
  if (!studentId) return null;
  const path = `students/${studentId}`;
  try {
    const snap = await getDoc(doc(db, 'students', studentId));
    return snap.exists() ? (snap.data() as Student) : null;
  } catch {
    return null;
  }
}

export async function createStudent(
  studentData: Omit<Student, 'id' | 'createdAt' | 'updatedAt'>,
  existingStudents: Student[],
  actorName: string,
  actorUid: string
): Promise<Student> {
  // Auto-generate unique Student ID (EEP-YYYY-XXXX)
  const year = new Date().getFullYear();
  const maxNum = existingStudents.reduce((max, s) => {
    const match = s.id.match(/EEP-\d{4}-(\d+)/);
    const num = match ? parseInt(match[1], 10) : 1000;
    return num > max ? num : max;
  }, 1000);
  const nextNum = maxNum + 1;
  const studentId = `EEP-${year}-${nextNum}`;
  const rollNumber = studentData.rollNumber?.trim() || String(nextNum % 1000);

  const path = `students/${studentId}`;
  try {
    const payload = cleanPayload({
      ...studentData,
      id: studentId,
      rollNumber: rollNumber.slice(0, 32),
      name: studentData.name.slice(0, 120),
      email: (studentData.email || '').trim().toLowerCase().slice(0, 200),
      parentEmail: (studentData.parentEmail || '').trim().toLowerCase().slice(0, 200),
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'students', studentId), payload);

    // Create Role Invites if studentEmail or parentEmail provided
    if (payload.email) {
      const stuInviteId = `inv-stu-${studentId}`;
      await setDoc(doc(db, 'invites', stuInviteId), {
        id: stuInviteId,
        email: payload.email,
        role: 'student',
        studentId,
        studentName: payload.name,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
      });
    }

    if (payload.parentEmail) {
      const parInviteId = `inv-par-${studentId}`;
      await setDoc(doc(db, 'invites', parInviteId), {
        id: parInviteId,
        email: payload.parentEmail,
        role: 'parent',
        studentId,
        studentName: payload.name,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
      });
    }

    await logActivity('student', `New Admission: ${payload.name}`, `Student ID ${studentId} enrolled in ${payload.className}`, actorName);

    return { ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Student;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateStudent(student: Student, actorName: string, actorUid: string): Promise<void> {
  const path = `students/${student.id}`;
  try {
    const cleanEmail = (student.email || '').trim().toLowerCase().slice(0, 200);
    const cleanParentEmail = (student.parentEmail || '').trim().toLowerCase().slice(0, 200);

    await updateDoc(doc(db, 'students', student.id), cleanPayload({
      rollNumber: student.rollNumber,
      name: student.name.slice(0, 120),
      dob: student.dob,
      gender: student.gender,
      bloodGroup: student.bloodGroup,
      classId: student.classId,
      className: student.className,
      batchId: student.batchId,
      batchName: student.batchName,
      phone: student.phone,
      email: cleanEmail,
      address: student.address,
      admissionDate: student.admissionDate,
      status: student.status,
      photoUrl: student.photoUrl,
      emergencyContact: student.emergencyContact,
      fatherName: student.fatherName,
      motherName: student.motherName,
      parentPhone: student.parentPhone,
      parentEmail: cleanParentEmail,
      parentOccupation: student.parentOccupation,
      academicSession: student.academicSession,
      counselorNotes: (student.counselorNotes || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    }));

    // Keep invites synced (and remove stale invites when cleared)
    const stuInviteId = `inv-stu-${student.id}`;
    if (cleanEmail) {
      let existingCreatedAt: any = null;
      try {
        const snap = await getDoc(doc(db, 'invites', stuInviteId));
        if (snap.exists()) {
          existingCreatedAt = snap.data()?.createdAt;
        }
      } catch {
        // Non-fatal
      }
      await setDoc(doc(db, 'invites', stuInviteId), {
        id: stuInviteId,
        email: cleanEmail,
        role: 'student',
        studentId: student.id,
        studentName: student.name,
        createdBy: actorUid,
        createdAt: existingCreatedAt || serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'invites', stuInviteId)).catch(() => {});
    }

    const parInviteId = `inv-par-${student.id}`;
    if (cleanParentEmail) {
      let existingCreatedAt: any = null;
      try {
        const snap = await getDoc(doc(db, 'invites', parInviteId));
        if (snap.exists()) {
          existingCreatedAt = snap.data()?.createdAt;
        }
      } catch {
        // Non-fatal
      }
      await setDoc(doc(db, 'invites', parInviteId), {
        id: parInviteId,
        email: cleanParentEmail,
        role: 'parent',
        studentId: student.id,
        studentName: student.name,
        createdBy: actorUid,
        createdAt: existingCreatedAt || serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'invites', parInviteId)).catch(() => {});
    }

    await logActivity('student', `Updated Student: ${student.name}`, `Record ${student.id} updated`, actorName);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStudentPermanently(studentId: string, actorName: string, cascadeRecords: boolean = true): Promise<void> {
  const path = `students/${studentId}`;
  try {
    // 1. Delete student document permanently
    await deleteDoc(doc(db, 'students', studentId));

    // 2. Delete associated role invites permanently
    try {
      await deleteDoc(doc(db, 'invites', `inv-stu-${studentId}`));
      await deleteDoc(doc(db, 'invites', `inv-par-${studentId}`));
    } catch {
      // Ignore if invites did not exist
    }

    // 3. Cascade delete student's fees, attendance, examResults, and reset any linked user profile
    if (cascadeRecords) {
      const batch = writeBatch(db);
      const feesSnap = await getDocs(query(collection(db, 'fees'), where('studentId', '==', studentId)));
      feesSnap.docs.forEach((d) => batch.delete(d.ref));

      const attSnap = await getDocs(query(collection(db, 'attendance'), where('studentId', '==', studentId)));
      attSnap.docs.forEach((d) => batch.delete(d.ref));

      const resSnap = await getDocs(query(collection(db, 'examResults'), where('studentId', '==', studentId)));
      resSnap.docs.forEach((d) => batch.delete(d.ref));

      const linkedUsersSnap = await getDocs(query(collection(db, 'users'), where('studentId', '==', studentId)));
      linkedUsersSnap.docs.forEach((d) =>
        batch.update(d.ref, {
          studentId: '',
          updatedAt: serverTimestamp(),
        })
      );

      await batch.commit();
    }

    await logActivity('student', `Permanently Deleted ID: ${studentId}`, `Student ID ${studentId} permanently deleted from Firestore`, actorName);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================================
// Fees Management
// =========================================================================
export async function listFees(role: string, userEmail: string): Promise<FeeRecord[]> {
  const path = 'fees';
  try {
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as FeeRecord);
    }
    if (role === 'student') {
      const snap = await getDocs(query(collection(db, path), where('studentEmail', '==', userEmail)));
      return snap.docs.map((d) => d.data() as FeeRecord);
    }
    if (role === 'parent') {
      const snap = await getDocs(query(collection(db, path), where('parentEmail', '==', userEmail)));
      return snap.docs.map((d) => d.data() as FeeRecord);
    }
    return [];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createFeeRecord(
  data: Omit<FeeRecord, 'id' | 'receiptNumber' | 'createdAt' | 'updatedAt'>,
  actorName: string
): Promise<FeeRecord> {
  const id = generateSafeId('FEE');
  const receiptNumber = `EEP/REC/${new Date().getFullYear()}/${String(Math.floor(1000 + Math.random() * 9000))}`;
  const path = `fees/${id}`;
  try {
    const payload = cleanPayload({
      ...data,
      id,
      receiptNumber,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'fees', id), payload);

    await createNotification({
      recipientRole: 'parents',
      recipientEmail: data.parentEmail || '',
      title: `Fee Receipt / Voucher: ${data.month}`,
      message: `${data.title} (${receiptNumber}) for ${data.studentName}. Paid: ₹${data.paidAmount}, Pending: ₹${data.pendingAmount}.`,
      type: 'fee',
    });

    await logActivity('fee', `Fee Entry: ₹${data.paidAmount}`, `${data.studentName} (${receiptNumber}) - ${data.status}`, actorName);
    return { ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as FeeRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateFeePayment(
  fee: FeeRecord,
  payAmount: number,
  paymentMode: FeeRecord['paymentMode'],
  transactionRef: string,
  notes: string,
  collectorName: string
): Promise<FeeRecord> {
  const path = `fees/${fee.id}`;
  try {
    const newPaid = Math.min(fee.totalAmount, fee.paidAmount + payAmount);
    const discount = fee.discountAmount || 0;
    const newPending = Math.max(0, fee.totalAmount - newPaid - discount);
    const newStatus: FeeRecord['status'] = newPending === 0 ? 'Paid' : newPaid > 0 ? 'Partial' : fee.status;
    const today = new Date().toISOString().slice(0, 10);

    await updateDoc(doc(db, 'fees', fee.id), cleanPayload({
      paidAmount: newPaid,
      pendingAmount: newPending,
      status: newStatus,
      paymentDate: today,
      paymentMode: paymentMode || 'UPI',
      transactionRef: transactionRef || `TXN-${Date.now().toString().slice(-6)}`,
      notes: notes || fee.notes || 'Payment recorded',
      collectedBy: collectorName,
      updatedAt: serverTimestamp(),
    }));

    return {
      ...fee,
      paidAmount: newPaid,
      pendingAmount: newPending,
      status: newStatus,
      paymentDate: today,
      paymentMode: paymentMode || 'UPI',
      transactionRef: transactionRef || `TXN-${Date.now().toString().slice(-6)}`,
      collectedBy: collectorName,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteFeeRecord(feeId: string): Promise<void> {
  const path = `fees/${feeId}`;
  try {
    await deleteDoc(doc(db, 'fees', feeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================================
// Attendance Management
// =========================================================================
export async function listAttendance(role: string, userEmail: string): Promise<AttendanceRecord[]> {
  const path = 'attendance';
  try {
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as AttendanceRecord);
    }
    if (role === 'student') {
      const snap = await getDocs(query(collection(db, path), where('studentEmail', '==', userEmail)));
      return snap.docs.map((d) => d.data() as AttendanceRecord);
    }
    if (role === 'parent') {
      const snap = await getDocs(query(collection(db, path), where('parentEmail', '==', userEmail)));
      return snap.docs.map((d) => d.data() as AttendanceRecord);
    }
    return [];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAttendanceBatch(
  date: string,
  entries: Array<{ student: Student; status: AttendanceRecord['status']; remarks: string }>,
  markedBy: string
): Promise<void> {
  const path = 'attendance';
  try {
    const batch = writeBatch(db);
    for (const item of entries) {
      const recordId = `att_${date}_${item.student.id}`;
      const ref = doc(db, 'attendance', recordId);
      const existingSnap = await getDoc(ref);
      const baseData = cleanPayload({
        id: recordId,
        date,
        studentId: item.student.id,
        studentName: item.student.name,
        studentEmail: item.student.email || '',
        parentEmail: item.student.parentEmail || '',
        classId: item.student.classId,
        batchId: item.student.batchId,
        status: item.status,
        remarks: item.remarks || '',
        markedBy,
        parentNotified: existingSnap.exists() ? Boolean(existingSnap.data().parentNotified) : false,
        updatedAt: serverTimestamp(),
      });
      if (existingSnap.exists()) {
        batch.update(ref, baseData);
      } else {
        batch.set(ref, { ...baseData, createdAt: serverTimestamp() });
      }
    }
    await batch.commit();
    await logActivity('attendance', `Attendance Saved (${date})`, `Marked ${entries.length} students`, markedBy);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function markAbsenceNotified(record: AttendanceRecord): Promise<void> {
  const path = `attendance/${record.id}`;
  try {
    await updateDoc(doc(db, 'attendance', record.id), {
      parentNotified: true,
      notifiedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    await createNotification({
      recipientRole: 'parents',
      recipientEmail: record.parentEmail || '',
      title: `Absence Alert: ${record.studentName}`,
      message: `Your child ${record.studentName} was marked ABSENT on ${record.date}. Please contact the institute office if needed.`,
      type: 'attendance',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// =========================================================================
// Homework Portal & Submissions Subcollection
// =========================================================================
export async function listHomeworks(role: string, studentId?: string): Promise<Homework[]> {
  const path = 'homeworks';
  try {
    const snap = await getDocs(collection(db, path));
    const list: Homework[] = [];
    for (const d of snap.docs) {
      const hw = d.data() as Homework;
      if (role === 'admin') {
        const subSnap = await getDocs(collection(db, `homeworks/${hw.id}/submissions`));
        hw.submissions = subSnap.docs.map((sd) => sd.data() as HomeworkSubmission);
      } else if (studentId) {
        try {
          const subDoc = await getDoc(doc(db, `homeworks/${hw.id}/submissions`, studentId));
          hw.mySubmission = subDoc.exists() ? (subDoc.data() as HomeworkSubmission) : null;
        } catch {
          hw.mySubmission = null;
        }
      }
      list.push(hw);
    }
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveHomework(
  data: Omit<Homework, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<Homework> {
  const id = existingId || generateSafeId('hw');
  const path = `homeworks/${id}`;
  try {
    const ref = doc(db, 'homeworks', id);
    if (existingId) {
      await updateDoc(ref, cleanPayload({
        ...data,
        updatedAt: serverTimestamp(),
      }));
    } else {
      await setDoc(ref, cleanPayload({
        ...data,
        id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await createNotification({
        recipientRole: 'students',
        title: `New Homework: ${data.subject}`,
        message: `${data.title} assigned for ${data.className}. Deadline: ${data.dueDate}.`,
        type: 'homework',
      });
      await logActivity('homework', `Homework Assigned: ${data.title}`, `${data.subject} - ${data.className}`, data.createdBy);
    }
    return { ...data, id } as Homework;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteHomework(id: string): Promise<void> {
  const path = `homeworks/${id}`;
  try {
    const subSnap = await getDocs(collection(db, `homeworks/${id}/submissions`));
    const batch = writeBatch(db);
    subSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'homeworks', id));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitHomeworkSolution(
  homeworkId: string,
  submission: Omit<HomeworkSubmission, 'submittedAt' | 'updatedAt' | 'status'>
): Promise<void> {
  const path = `homeworks/${homeworkId}/submissions/${submission.studentId}`;
  try {
    const ref = doc(db, `homeworks/${homeworkId}/submissions`, submission.studentId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, cleanPayload({
        notes: submission.notes || '',
        attachmentName: submission.attachmentName || '',
        attachmentDataUrl: submission.attachmentDataUrl || '',
        updatedAt: serverTimestamp(),
      }));
    } else {
      await setDoc(ref, cleanPayload({
        ...submission,
        status: 'Submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function gradeHomeworkSubmission(
  homeworkId: string,
  studentId: string,
  grade: string,
  feedback: string
): Promise<void> {
  const path = `homeworks/${homeworkId}/submissions/${studentId}`;
  try {
    await updateDoc(doc(db, `homeworks/${homeworkId}/submissions`, studentId), {
      status: 'Reviewed',
      grade,
      feedback,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// =========================================================================
// Announcements Portal
// =========================================================================
export async function listAnnouncements(role: string): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as Announcement);
    }
    const allowedTargets = role === 'student' ? ['all', 'students'] : ['all', 'parents'];
    const q = query(collection(db, path), where('targetRole', 'in', allowedTargets));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Announcement);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveAnnouncement(
  data: Omit<Announcement, 'id' | 'publishedAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  const id = existingId || generateSafeId('ann');
  const path = `announcements/${id}`;
  try {
    const ref = doc(db, 'announcements', id);
    if (existingId) {
      await updateDoc(ref, cleanPayload({
        ...data,
        updatedAt: serverTimestamp(),
      }));
    } else {
      await setDoc(ref, cleanPayload({
        ...data,
        id,
        publishedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }));
      await createNotification({
        recipientRole: data.targetRole,
        title: `Notice: ${data.title}`,
        message: data.content.slice(0, 200),
        type: 'announcement',
      });
      await logActivity('announcement', `Published Notice: ${data.title}`, `Target: ${data.targetRole}`, data.publishedBy);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function toggleAnnouncementPin(id: string, pinned: boolean): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await updateDoc(doc(db, 'announcements', id), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// =========================================================================
// Study Materials, Quizzes, Exam Results, Timetables
// =========================================================================
export async function listStudyMaterials(): Promise<StudyMaterial[]> {
  const path = 'studyMaterials';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => d.data() as StudyMaterial);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createStudyMaterial(data: Omit<StudyMaterial, 'id' | 'createdAt'>): Promise<void> {
  const id = generateSafeId('mat');
  const path = `studyMaterials/${id}`;
  try {
    await setDoc(doc(db, 'studyMaterials', id), cleanPayload({
      ...data,
      id,
      createdAt: serverTimestamp(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteStudyMaterial(id: string): Promise<void> {
  const path = `studyMaterials/${id}`;
  try {
    await deleteDoc(doc(db, 'studyMaterials', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function listQuizzes(role: string, userEmail: string, uid: string): Promise<OnlineQuiz[]> {
  const path = 'quizzes';
  try {
    const snap = await getDocs(collection(db, path));
    const list: OnlineQuiz[] = [];
    for (const d of snap.docs) {
      const quiz = d.data() as OnlineQuiz;
      if (role === 'admin') {
        const attSnap = await getDocs(collection(db, `quizzes/${quiz.id}/attempts`));
        quiz.attempts = attSnap.docs.map((ad) => ad.data() as QuizAttempt);
      } else {
        const attQuery = query(collection(db, `quizzes/${quiz.id}/attempts`), where('studentUid', '==', uid));
        const attSnap = await getDocs(attQuery);
        quiz.myAttempt = attSnap.docs.length > 0 ? (attSnap.docs[0].data() as QuizAttempt) : null;
      }
      list.push(quiz);
    }
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createQuiz(data: Omit<OnlineQuiz, 'id' | 'createdAt'>): Promise<void> {
  const id = generateSafeId('quiz');
  const path = `quizzes/${id}`;
  try {
    await setDoc(doc(db, 'quizzes', id), cleanPayload({
      ...data,
      id,
      createdAt: serverTimestamp(),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteQuiz(id: string): Promise<void> {
  const path = `quizzes/${id}`;
  try {
    const attSnap = await getDocs(collection(db, `quizzes/${id}/attempts`));
    const batch = writeBatch(db);
    attSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'quizzes', id));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitQuizAttempt(attempt: Omit<QuizAttempt, 'id' | 'submittedAt'>): Promise<QuizAttempt> {
  const id = generateSafeId('att');
  const path = `quizzes/${attempt.quizId}/attempts/${id}`;
  try {
    const payload = cleanPayload({
      ...attempt,
      id,
      submittedAt: serverTimestamp(),
    });
    await setDoc(doc(db, `quizzes/${attempt.quizId}/attempts`, id), payload);
    return { ...payload, submittedAt: new Date().toISOString() } as QuizAttempt;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listExamResults(role: string, userEmail: string): Promise<ExamResult[]> {
  const path = 'examResults';
  try {
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as ExamResult);
    }
    if (role === 'student') {
      const snap = await getDocs(query(collection(db, path), where('studentEmail', '==', userEmail)));
      return snap.docs.map((d) => d.data() as ExamResult);
    }
    if (role === 'parent') {
      const snap = await getDocs(query(collection(db, path), where('parentEmail', '==', userEmail)));
      return snap.docs.map((d) => d.data() as ExamResult);
    }
    return [];
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createExamResult(data: Omit<ExamResult, 'id' | 'createdAt'>): Promise<void> {
  const id = generateSafeId('res');
  const path = `examResults/${id}`;
  try {
    await setDoc(doc(db, 'examResults', id), cleanPayload({
      ...data,
      id,
      createdAt: serverTimestamp(),
    }));
    await createNotification({
      recipientRole: 'parents',
      recipientEmail: data.parentEmail || '',
      title: `Exam Result Published: ${data.examName}`,
      message: `${data.studentName} scored ${data.percentage}% (Grade ${data.grade}).`,
      type: 'exam',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteExamResult(id: string): Promise<void> {
  const path = `examResults/${id}`;
  try {
    await deleteDoc(doc(db, 'examResults', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function getTimetable(classId: string): Promise<ClassTimetable | null> {
  if (!classId) return null;
  const path = `timetables/${classId}`;
  try {
    const snap = await getDoc(doc(db, 'timetables', classId));
    return snap.exists() ? (snap.data() as ClassTimetable) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveTimetable(timetable: ClassTimetable): Promise<void> {
  const path = `timetables/${timetable.classId}`;
  try {
    await setDoc(doc(db, 'timetables', timetable.classId), {
      classId: timetable.classId,
      className: timetable.className,
      slots: timetable.slots,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// =========================================================================
// Notifications & Users Permissions & Backups
// =========================================================================
export async function createNotification(data: Omit<InAppNotification, 'id' | 'read' | 'createdAt'>): Promise<void> {
  const id = generateSafeId('notif');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), cleanPayload({
      ...data,
      id,
      read: false,
      createdAt: serverTimestamp(),
    }));
  } catch (err) {
    console.warn('Notification error:', err);
  }
}

export async function listNotifications(role: string, userEmail: string): Promise<InAppNotification[]> {
  const path = 'notifications';
  try {
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as InAppNotification);
    }
    const roleGroup = role === 'student' ? 'students' : 'parents';
    const [globalSnap, directSnap] = await Promise.all([
      getDocs(query(collection(db, path), where('recipientRole', 'in', ['all', roleGroup]))),
      getDocs(query(collection(db, path), where('recipientEmail', '==', userEmail))),
    ]);
    const map = new Map<string, InAppNotification>();
    globalSnap.docs.forEach((d) => map.set(d.id, d.data() as InAppNotification));
    directSnap.docs.forEach((d) => map.set(d.id, d.data() as InAppNotification));
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateUserPermissions(
  targetUser: UserProfile,
  newRole: UserProfile['role'],
  studentId: string,
  adminUid: string
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: newRole,
      studentId: studentId || '',
      updatedAt: serverTimestamp(),
    });

    if (newRole === 'admin') {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        assignedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else {
      try {
        await deleteDoc(doc(db, 'admins', targetUser.uid));
      } catch {
        // Ignore if not present
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listBackups(): Promise<BackupRecord[]> {
  const path = 'backups';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => d.data() as BackupRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function exportFullDatabaseJson(): Promise<{ json: string; counts: BackupRecord['recordCounts'] }> {
  const [settingsSnap, studentsSnap, feesSnap, attSnap, hwSnap, annSnap, matSnap, quizSnap, resSnap, ttSnap] = await Promise.all([
    getDoc(doc(db, 'settings', 'institute')),
    getDocs(collection(db, 'students')),
    getDocs(collection(db, 'fees')),
    getDocs(collection(db, 'attendance')),
    getDocs(collection(db, 'homeworks')),
    getDocs(collection(db, 'announcements')),
    getDocs(collection(db, 'studyMaterials')),
    getDocs(collection(db, 'quizzes')),
    getDocs(collection(db, 'examResults')),
    getDocs(collection(db, 'timetables')),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    settings: settingsSnap.exists() ? settingsSnap.data() : null,
    students: studentsSnap.docs.map((d) => d.data()),
    fees: feesSnap.docs.map((d) => d.data()),
    attendance: attSnap.docs.map((d) => d.data()),
    homeworks: hwSnap.docs.map((d) => d.data()),
    announcements: annSnap.docs.map((d) => d.data()),
    studyMaterials: matSnap.docs.map((d) => d.data()),
    quizzes: quizSnap.docs.map((d) => d.data()),
    examResults: resSnap.docs.map((d) => d.data()),
    timetables: ttSnap.docs.map((d) => d.data()),
  };

  const json = JSON.stringify(payload, null, 2);
  const counts: BackupRecord['recordCounts'] = {
    students: payload.students.length,
    fees: payload.fees.length,
    attendance: payload.attendance.length,
    homeworks: payload.homeworks.length,
    announcements: payload.announcements.length,
    quizzes: payload.quizzes.length,
  };

  return { json, counts };
}

export async function createBackupSnapshot(actorName: string): Promise<BackupRecord> {
  const { json, counts } = await exportFullDatabaseJson();
  const id = generateSafeId('bk');
  const filename = `eep_firestore_backup_${new Date().toISOString().slice(0, 10)}.json`;
  const sizeBytes = new Blob([json]).size;

  const path = `backups/${id}`;
  try {
    await setDoc(doc(db, 'backups', id), {
      id,
      filename,
      createdBy: actorName,
      sizeBytes,
      recordCounts: counts,
      createdAt: serverTimestamp(),
    });
    return { id, filename, createdBy: actorName, sizeBytes, recordCounts: counts, createdAt: new Date().toISOString() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function restoreFromBackupJson(parsed: any, actorUid: string): Promise<void> {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON backup file');
  }
  const batch = writeBatch(db);

  if (parsed.settings) {
    batch.set(doc(db, 'settings', 'institute'), cleanPayload({ ...parsed.settings, updatedAt: serverTimestamp() }));
  }

  const restoreCollection = (colName: string, items: any[], idField: string = 'id', hasUpdatedAt: boolean = true) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      const docId = item[idField];
      if (!docId) continue;
      const obj = cleanPayload({ ...item });
      if ('createdAt' in obj) obj.createdAt = serverTimestamp();
      if (hasUpdatedAt) obj.updatedAt = serverTimestamp();
      if ('publishedAt' in obj) obj.publishedAt = serverTimestamp();
      if (colName === 'students' && !obj.createdBy) obj.createdBy = actorUid;
      batch.set(doc(db, colName, docId), obj);
    }
  };

  restoreCollection('students', parsed.students, 'id', true);
  restoreCollection('fees', parsed.fees, 'id', true);
  restoreCollection('attendance', parsed.attendance, 'id', true);
  restoreCollection('homeworks', parsed.homeworks, 'id', true);
  restoreCollection('announcements', parsed.announcements, 'id', true);
  restoreCollection('studyMaterials', parsed.studyMaterials, 'id', false);
  restoreCollection('quizzes', parsed.quizzes, 'id', false);
  restoreCollection('examResults', parsed.examResults, 'id', false);
  restoreCollection('timetables', parsed.timetables, 'classId', true);

  await batch.commit();
}

// =========================================================================
// Email Reservations (Invites) & Login Attempt Notifications
// =========================================================================
export async function listRoleInvites(): Promise<RoleInvite[]> {
  const path = 'invites';
  try {
    const snap = await getDocs(collection(db, path));
    const list = snap.docs.map((d) => d.data() as RoleInvite);
    list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function reserveEmailAddress(params: {
  email: string;
  role: 'admin' | 'student' | 'parent';
  studentId?: string;
  studentName?: string;
  actorUid: string;
  actorName: string;
}): Promise<RoleInvite> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 200);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address');
  }
  if (cleanEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && params.role !== 'admin') {
    throw new Error('Primary owner account cannot be downgraded from Admin.');
  }

  const safeSlug = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 80);
  const inviteId = `inv-res-${safeSlug}`;
  const path = `invites/${inviteId}`;
  const linkedStuId = params.role === 'admin' ? '' : (params.studentId || '').trim();
  const linkedStuName = params.role === 'admin' ? '' : (params.studentName || '').trim().slice(0, 120);

  try {
    let existingCreatedAt: any = null;
    try {
      const invSnap = await getDoc(doc(db, 'invites', inviteId));
      if (invSnap.exists()) {
        existingCreatedAt = invSnap.data()?.createdAt;
      }
    } catch {
      // Non-fatal if doc does not exist yet
    }

    const payload = {
      id: inviteId,
      email: cleanEmail,
      role: params.role,
      studentId: linkedStuId,
      studentName: linkedStuName,
      createdBy: params.actorUid,
      createdAt: existingCreatedAt || serverTimestamp(),
    };

    await setDoc(doc(db, 'invites', inviteId), payload);

    // If a student record is linked, sync email/parentEmail if missing so queries match
    if (linkedStuId) {
      try {
        const stuRef = doc(db, 'students', linkedStuId);
        const stuSnap = await getDoc(stuRef);
        if (stuSnap.exists()) {
          const stu = stuSnap.data() as Student;
          if (params.role === 'student' && !stu.email) {
            await updateDoc(stuRef, { email: cleanEmail, updatedAt: serverTimestamp() });
          } else if (params.role === 'parent' && !stu.parentEmail) {
            await updateDoc(stuRef, { parentEmail: cleanEmail, updatedAt: serverTimestamp() });
          }
        }
      } catch {
        // Non-fatal
      }
    }

    // Sync any existing signed-in user doc matching this email so their access updates immediately
    try {
      const userSnap = await getDocs(
        query(collection(db, 'users'), where('email', '==', cleanEmail))
      );
      for (const uDoc of userSnap.docs) {
        const uData = uDoc.data() as UserProfile;
        await updateDoc(uDoc.ref, {
          role: params.role,
          studentId: params.role === 'admin' ? '' : (linkedStuId || uData.studentId || ''),
          inviteId,
          updatedAt: serverTimestamp(),
        });

        if (params.role === 'admin') {
          let existingAdminCreatedAt: any = null;
          try {
            const admSnap = await getDoc(doc(db, 'admins', uDoc.id));
            if (admSnap.exists()) {
              existingAdminCreatedAt = admSnap.data()?.createdAt;
            }
          } catch {
            // Non-fatal
          }
          await setDoc(doc(db, 'admins', uDoc.id), {
            uid: uDoc.id,
            email: cleanEmail,
            assignedBy: params.actorUid,
            inviteId,
            createdAt: existingAdminCreatedAt || serverTimestamp(),
          });
        } else if (uData.role === 'admin' && uDoc.id !== params.actorUid) {
          await deleteDoc(doc(db, 'admins', uDoc.id)).catch(() => {});
        }
      }
    } catch (syncErr) {
      console.warn('Reserve user sync warning:', syncErr);
    }

    await logActivity(
      'system',
      `Reserved Email: ${cleanEmail}`,
      `Auto-login role set to ${params.role.toUpperCase()}${linkedStuName ? ` (${linkedStuName})` : ''}`,
      params.actorName
    );

    return {
      ...payload,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function approvePendingLoginRequest(params: {
  uid?: string;
  email: string;
  displayName?: string;
  role: 'admin' | 'student' | 'parent';
  studentId?: string;
  studentName?: string;
  notificationId?: string;
  attemptId?: string;
  actorUid: string;
  actorName: string;
}): Promise<RoleInvite> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 200);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Cannot approve login request: requester email is missing.');
  }

  const invite = await reserveEmailAddress({
    email: cleanEmail,
    role: params.role,
    studentId: params.studentId,
    studentName: params.studentName,
    actorUid: params.actorUid,
    actorName: params.actorName,
  });

  // Also ensure direct uid user doc is updated if provided
  if (params.uid) {
    try {
      const userRef = doc(db, 'users', params.uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await updateDoc(userRef, {
          role: params.role,
          studentId: params.role === 'admin' ? '' : (params.studentId || userSnap.data().studentId || ''),
          inviteId: invite.id,
          updatedAt: serverTimestamp(),
        });
      }
      if (params.role === 'admin') {
        let existingAdminCreatedAt: any = null;
        try {
          const admSnap = await getDoc(doc(db, 'admins', params.uid));
          if (admSnap.exists()) {
            existingAdminCreatedAt = admSnap.data()?.createdAt;
          }
        } catch {
          // Non-fatal
        }
        await setDoc(doc(db, 'admins', params.uid), {
          uid: params.uid,
          email: cleanEmail,
          assignedBy: params.actorUid,
          inviteId: invite.id,
          createdAt: existingAdminCreatedAt || serverTimestamp(),
        });
      }
    } catch (err) {
      console.warn('Direct uid update on allow warning:', err);
    }
  }

  const actionStatus: InAppNotification['actionStatus'] =
    params.role === 'admin'
      ? 'allowed_admin'
      : params.role === 'parent'
      ? 'allowed_parent'
      : 'allowed_student';

  // Update clicked notification
  if (params.notificationId) {
    await updateDoc(doc(db, 'notifications', params.notificationId), {
      read: true,
      actionStatus,
    }).catch(() => {});
  } else {
    // Also mark any pending notifications for this requester email as allowed
    try {
      const pendingNotifsSnap = await getDocs(
        query(collection(db, 'notifications'), where('requesterEmail', '==', cleanEmail))
      );
      await Promise.all(
        pendingNotifsSnap.docs
          .filter((d) => d.data().actionStatus === 'pending')
          .map((d) =>
            updateDoc(d.ref, {
              read: true,
              actionStatus,
            })
          )
      );
    } catch {
      // Non-fatal
    }
  }

  // Update matching loginAttempt outcome
  if (params.attemptId) {
    await updateDoc(doc(db, 'loginAttempts', params.attemptId), {
      outcome: params.role,
    }).catch(() => {});
  }

  return invite;
}

export async function deleteRoleInvite(inviteId: string): Promise<void> {
  const path = `invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'invites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordLoginAttemptAndNotifyAdmins(params: {
  uid: string;
  email: string;
  displayName: string;
  outcome: LoginAttempt['outcome'];
  attemptedAdminId: boolean;
  adminIdValid: boolean;
}): Promise<void> {
  const attemptId = generateSafeId('login');
  const notifId = generateSafeId('notif');
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 200);
  const safeName = (params.displayName || cleanEmail.split('@')[0] || 'User').slice(0, 120);

  const outcomeLabels: Record<LoginAttempt['outcome'], string> = {
    admin_via_id: 'Administrator (Unlocked via Admin ID)',
    admin: 'Administrator',
    student: 'Student (Auto-Approved via Reserved Email)',
    parent: 'Parent (Auto-Approved via Reserved Email)',
    pending: 'Pending Verification (Unreserved Email)',
  };

  try {
    await setDoc(doc(db, 'loginAttempts', attemptId), {
      id: attemptId,
      uid: params.uid,
      email: cleanEmail,
      displayName: safeName,
      outcome: params.outcome,
      attemptedAdminId: params.attemptedAdminId,
      adminIdValid: params.adminIdValid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Login attempt log write error:', err);
  }

  try {
    const adminIdNote =
      params.attemptedAdminId && !params.adminIdValid
        ? ' • Entered non-matching Admin ID (fell back to standard login)'
        : '';
    const notifPayload: Record<string, any> = {
      id: notifId,
      recipientRole: 'admin',
      recipientEmail: '',
      title: `Login Try: ${safeName} (${cleanEmail})`,
      message: `Outcome: ${outcomeLabels[params.outcome]}${adminIdNote}`,
      type: 'system',
      read: false,
      requesterUid: params.uid,
      requesterEmail: cleanEmail,
      requesterName: safeName,
      attemptId,
      createdAt: serverTimestamp(),
    };
    if (params.outcome === 'pending') {
      notifPayload.actionStatus = 'pending';
    }
    await setDoc(doc(db, 'notifications', notifId), notifPayload);
  } catch (err) {
    console.warn('Admin login notification write error:', err);
  }
}

export async function listLoginAttempts(): Promise<LoginAttempt[]> {
  const path = 'loginAttempts';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
    return snap.docs.slice(0, 40).map((d) => d.data() as LoginAttempt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function deleteLoginAttempt(attemptId: string): Promise<void> {
  const path = `loginAttempts/${attemptId}`;
  try {
    await deleteDoc(doc(db, 'loginAttempts', attemptId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteActivityLog(logId: string): Promise<void> {
  const path = `activityLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'activityLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================================
// Bulk Student & Fee Operations
// =========================================================================
export async function bulkUpdateStudentsBatch(params: {
  studentIds: string[];
  targetClassId?: string;
  targetClassName?: string;
  targetBatchId?: string;
  targetBatchName?: string;
  targetStatus?: Student['status'];
  actorName: string;
}): Promise<number> {
  if (!params.studentIds.length) return 0;
  try {
    const batch = writeBatch(db);
    for (const sid of params.studentIds) {
      const updates: Record<string, any> = { updatedAt: serverTimestamp() };
      if (params.targetClassId && params.targetClassName) {
        updates.classId = params.targetClassId;
        updates.className = params.targetClassName;
      }
      if (params.targetBatchId && params.targetBatchName) {
        updates.batchId = params.targetBatchId;
        updates.batchName = params.targetBatchName;
      }
      if (params.targetStatus) {
        updates.status = params.targetStatus;
      }
      batch.update(doc(db, 'students', sid), updates);
    }
    await batch.commit();
    await logActivity(
      'student',
      `Bulk Updated ${params.studentIds.length} Student(s)`,
      [
        params.targetClassName ? `Class -> ${params.targetClassName}` : '',
        params.targetBatchName ? `Batch -> ${params.targetBatchName}` : '',
        params.targetStatus ? `Status -> ${params.targetStatus}` : '',
      ]
        .filter(Boolean)
        .join(' • ') || 'Batch update completed',
      params.actorName
    );
    return params.studentIds.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'students');
  }
}

export async function bulkGenerateMonthlyFees(params: {
  students: Student[];
  existingFees: FeeRecord[];
  month: string;
  dueDate: string;
  defaultMonthlyFee: number;
  feeStructures: InstituteSettings['feeStructures'];
  actorName: string;
}): Promise<number> {
  const cleanMonth = params.month.trim().slice(0, 60);
  if (!cleanMonth) return 0;
  const targetStudents = params.students.filter((s) => s.status === 'Active');
  const existingKeys = new Set(
    params.existingFees.map((f) => `${f.studentId}__${(f.month || '').trim().toLowerCase()}`)
  );

  const toCreate = targetStudents.filter(
    (s) => !existingKeys.has(`${s.id}__${cleanMonth.toLowerCase()}`)
  );

  if (toCreate.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    let idx = 0;
    for (const stu of toCreate) {
      idx += 1;
      const id = generateSafeId('fee');
      const receiptNumber = `REC-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}${idx}`;
      const fs = params.feeStructures.find((f) => f.classId === stu.classId);
      const tuition = fs?.tuitionFeeMonthly || params.defaultMonthlyFee || 3000;
      batch.set(
        doc(db, 'fees', id),
        cleanPayload({
          id,
          receiptNumber,
          studentId: stu.id,
          studentName: stu.name.slice(0, 120),
          studentEmail: (stu.email || '').toLowerCase(),
          parentEmail: (stu.parentEmail || '').toLowerCase(),
          classId: stu.classId,
          className: stu.className,
          batchName: stu.batchName,
          title: `Monthly Tuition Fee - ${cleanMonth}`.slice(0, 150),
          feeFrequency: 'Monthly',
          month: cleanMonth,
          dueDate: params.dueDate.slice(0, 20),
          totalAmount: tuition,
          paidAmount: 0,
          discountAmount: 0,
          pendingAmount: tuition,
          status: 'Pending',
          paymentMode: 'Pending',
          tuitionFee: tuition,
          examFee: 0,
          studyMaterialFee: 0,
          otherCharges: 0,
          notes: 'Auto-generated monthly invoice',
          collectedBy: params.actorName.slice(0, 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    await batch.commit();
    await logActivity(
      'fee',
      `Generated ${toCreate.length} Monthly Invoice(s)`,
      `Billing Cycle: ${cleanMonth}`,
      params.actorName
    );
    return toCreate.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'fees');
  }
}

// =========================================================================
// Institute Tasks (Admin Checklist)
// =========================================================================
export async function listInstituteTasks(): Promise<InstituteTask[]> {
  const path = 'instituteTasks';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc')));
    return snap.docs.map((d) => d.data() as InstituteTask);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createInstituteTask(params: {
  title: string;
  category: InstituteTask['category'];
  dueDate?: string;
  assignedBy: string;
}): Promise<InstituteTask> {
  const id = generateSafeId('task');
  const path = `instituteTasks/${id}`;
  try {
    const payload = cleanPayload({
      id,
      title: params.title.trim().slice(0, 200),
      category: params.category,
      dueDate: (params.dueDate || '').trim().slice(0, 20),
      status: 'Pending' as const,
      assignedBy: params.assignedBy.slice(0, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'instituteTasks', id), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as InstituteTask;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleInstituteTaskStatus(task: InstituteTask): Promise<void> {
  const path = `instituteTasks/${task.id}`;
  try {
    await updateDoc(doc(db, 'instituteTasks', task.id), {
      status: task.status === 'Pending' ? 'Completed' : 'Pending',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteInstituteTask(taskId: string): Promise<void> {
  const path = `instituteTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'instituteTasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================================
// Student Academic Doubts & Faculty Q&A
// =========================================================================
export async function listStudentDoubts(role: string, userEmail: string): Promise<StudentDoubt[]> {
  const path = 'doubts';
  try {
    const clean = (userEmail || '').toLowerCase();
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as StudentDoubt);
    }
    const snap = await getDocs(query(collection(db, path), where('studentEmail', '==', clean)));
    return snap.docs.map((d) => d.data() as StudentDoubt);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createStudentDoubt(params: {
  studentId: string;
  studentUid: string;
  studentName: string;
  studentEmail: string;
  classId: string;
  subject: string;
  question: string;
}): Promise<StudentDoubt> {
  const id = generateSafeId('doubt');
  const path = `doubts/${id}`;
  try {
    const payload = cleanPayload({
      id,
      studentId: params.studentId,
      studentUid: params.studentUid,
      studentName: params.studentName.slice(0, 120),
      studentEmail: params.studentEmail.toLowerCase().slice(0, 200),
      classId: params.classId.slice(0, 64),
      subject: params.subject.trim().slice(0, 80),
      question: params.question.trim().slice(0, 1200),
      status: 'Open' as const,
      reply: '',
      repliedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'doubts', id), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as StudentDoubt;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function replyToStudentDoubt(
  doubtId: string,
  reply: string,
  repliedBy: string
): Promise<void> {
  const path = `doubts/${doubtId}`;
  try {
    await updateDoc(doc(db, 'doubts', doubtId), {
      reply: reply.trim().slice(0, 1500),
      repliedBy: repliedBy.slice(0, 120),
      status: 'Resolved',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStudentDoubt(doubtId: string): Promise<void> {
  const path = `doubts/${doubtId}`;
  try {
    await deleteDoc(doc(db, 'doubts', doubtId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================================
// Parent-Teacher Meeting (PTM) / Callback Requests
// =========================================================================
export async function listPtmRequests(role: string, userEmail: string): Promise<PtmRequest[]> {
  const path = 'ptmRequests';
  try {
    const clean = (userEmail || '').toLowerCase();
    if (role === 'admin') {
      const snap = await getDocs(collection(db, path));
      return snap.docs.map((d) => d.data() as PtmRequest);
    }
    const snap = await getDocs(query(collection(db, path), where('parentEmail', '==', clean)));
    return snap.docs.map((d) => d.data() as PtmRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createPtmRequest(params: {
  parentUid: string;
  parentName: string;
  parentEmail: string;
  studentId: string;
  studentName: string;
  preferredDate: string;
  mode: PtmRequest['mode'];
  topic: string;
}): Promise<PtmRequest> {
  const id = generateSafeId('ptm');
  const path = `ptmRequests/${id}`;
  try {
    const payload = cleanPayload({
      id,
      parentUid: params.parentUid,
      parentName: params.parentName.slice(0, 120),
      parentEmail: params.parentEmail.toLowerCase().slice(0, 200),
      studentId: params.studentId,
      studentName: params.studentName.slice(0, 120),
      preferredDate: params.preferredDate.slice(0, 20),
      mode: params.mode,
      topic: params.topic.trim().slice(0, 500),
      status: 'Pending' as const,
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'ptmRequests', id), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as PtmRequest;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePtmRequestStatus(
  requestId: string,
  status: PtmRequest['status'],
  adminNotes: string
): Promise<void> {
  const path = `ptmRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'ptmRequests', requestId), {
      status,
      adminNotes: adminNotes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deletePtmRequest(requestId: string): Promise<void> {
  const path = `ptmRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'ptmRequests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}


