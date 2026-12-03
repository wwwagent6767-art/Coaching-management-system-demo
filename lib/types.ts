export type UserRole = 'admin' | 'student' | 'parent' | 'pending';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  studentId?: string;
  inviteId?: string;
  phone?: string;
  photoUrl?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface RoleInvite {
  id: string;
  email: string;
  role: 'admin' | 'student' | 'parent';
  studentId?: string;
  studentName?: string;
  createdBy: string;
  createdAt?: any;
}

export interface Student {
  id: string; // e.g., EEP-2026-1001
  rollNumber: string;
  name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup: string;
  classId: string;
  className: string;
  batchId: string;
  batchName: string;
  phone: string;
  email: string;
  address: string;
  admissionDate: string;
  status: 'Active' | 'Inactive' | 'Alumni';
  photoUrl: string;
  emergencyContact: string;
  fatherName: string;
  motherName: string;
  parentPhone: string;
  parentEmail: string;
  parentOccupation: string;
  academicSession: string;
  counselorNotes?: string;
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ClassOption {
  id: string;
  name: string;
}

export interface BatchOption {
  id: string;
  name: string;
}

export interface FeeStructure {
  id: string;
  classId: string;
  className: string;
  tuitionFeeMonthly: number;
  examFee: number;
  studyMaterialFee: number;
  admissionFee: number;
}

export interface InstituteSettings {
  name: string;
  tagline: string;
  logoUrl: string;
  registrationNo: string;
  phone: string;
  altPhone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  website: string;
  currentSession: string;
  feeDeadlineDay: number;
  currencySymbol: string;
  smsGatewayEnabled: boolean;
  whatsappAlertsEnabled: boolean;
  emailAlertsEnabled: boolean;
  principalName: string;
  defaultLanguage: 'en' | 'hi';
  classes: ClassOption[];
  batches: BatchOption[];
  feeStructures: FeeStructure[];
  updatedAt?: any;
}

export interface FeeRecord {
  id: string;
  receiptNumber: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  parentEmail?: string;
  classId?: string;
  className: string;
  batchName: string;
  title: string;
  feeFrequency?: 'Monthly' | 'Quarterly' | 'Custom';
  month: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  discountAmount?: number;
  pendingAmount: number;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Partial';
  paymentDate?: string;
  paymentMode?: 'Cash' | 'UPI' | 'NetBanking' | 'Cheque' | 'Card' | 'Pending';
  transactionRef?: string;
  tuitionFee?: number;
  examFee?: number;
  studyMaterialFee?: number;
  otherCharges?: number;
  notes?: string;
  collectedBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  studentId: string;
  studentName: string;
  studentEmail?: string;
  parentEmail?: string;
  classId: string;
  batchId: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused';
  remarks?: string;
  markedBy: string;
  parentNotified: boolean;
  notifiedAt?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface HomeworkSubmission {
  studentId: string;
  studentUid: string;
  studentName: string;
  studentEmail?: string;
  parentEmail?: string;
  submittedAt: any;
  notes?: string;
  attachmentName?: string;
  attachmentDataUrl?: string;
  status: 'Submitted' | 'Reviewed';
  grade?: string;
  feedback?: string;
  updatedAt?: any;
}

export interface Homework {
  id: string;
  title: string;
  subject: string;
  classId: string;
  className: string;
  batchId: string;
  batchName: string;
  description: string;
  assignedDate: string;
  dueDate: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentSize?: string;
  attachmentDataUrl?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
  mySubmission?: HomeworkSubmission | null;
  submissions?: HomeworkSubmission[];
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: 'General' | 'Exam' | 'Holiday' | 'Urgent' | 'Academic';
  targetRole: 'all' | 'students' | 'parents';
  priority: 'High' | 'Normal' | 'Urgent';
  pinned?: boolean;
  publishedBy: string;
  publishedAt: any;
  updatedAt?: any;
}

export interface StudyMaterial {
  id: string;
  title: string;
  subject: string;
  classId: string;
  className: string;
  chapter: string;
  resourceType: 'PDF Notes' | 'Classwork' | 'Learning Resource';
  description: string;
  fileName: string;
  fileType: string;
  fileSize: string;
  downloadDataUrl?: string;
  uploadedAt: string;
  uploadedBy?: string;
  createdAt?: any;
}

export interface QuizQuestion {
  id: number;
  question: string;
  options: string[];
  correctOption: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  studentId: string;
  studentUid: string;
  studentName: string;
  studentEmail?: string;
  parentEmail?: string;
  score: number;
  totalMarks: number;
  percentage: number;
  passed: boolean;
  selectedAnswers: number[];
  submittedAt: any;
}

export interface OnlineQuiz {
  id: string;
  title: string;
  subject: string;
  classId: string;
  className: string;
  durationMinutes: number;
  totalMarks: number;
  passingMarks: number;
  questions: QuizQuestion[];
  createdBy?: string;
  createdAt?: any;
  myAttempt?: QuizAttempt | null;
  attempts?: QuizAttempt[];
}

export interface SubjectMark {
  subject: string;
  maxMarks: number;
  obtainedMarks: number;
  grade: string;
}

export interface ExamResult {
  id: string;
  examName: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  parentEmail?: string;
  rollNumber: string;
  classId: string;
  className: string;
  date: string;
  subjects: SubjectMark[];
  totalMaxMarks: number;
  totalObtainedMarks: number;
  percentage: number;
  grade: string;
  rank: number;
  remarks: string;
  createdAt?: any;
}

export interface TimetableSlot {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  time: string;
  subject: string;
  teacher: string;
  room: string;
}

export interface ClassTimetable {
  classId: string;
  className: string;
  slots: TimetableSlot[];
  updatedAt?: any;
}

export interface InAppNotification {
  id: string;
  recipientRole: 'all' | 'admin' | 'students' | 'parents' | 'direct';
  recipientEmail?: string;
  title: string;
  message: string;
  type: 'fee' | 'attendance' | 'homework' | 'exam' | 'announcement' | 'system';
  read: boolean;
  requesterUid?: string;
  requesterEmail?: string;
  requesterName?: string;
  attemptId?: string;
  actionStatus?: 'pending' | 'allowed_student' | 'allowed_parent' | 'allowed_admin';
  createdAt: any;
}

export interface ActivityLog {
  id: string;
  type: 'student' | 'fee' | 'attendance' | 'homework' | 'announcement' | 'system';
  title: string;
  detail: string;
  actorName: string;
  createdAt: any;
}

export interface BackupRecord {
  id: string;
  filename: string;
  createdBy: string;
  sizeBytes: number;
  recordCounts: {
    students: number;
    fees: number;
    attendance: number;
    homeworks: number;
    announcements: number;
    quizzes: number;
  };
  createdAt: any;
}

export interface LoginAttempt {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  outcome: 'admin' | 'admin_via_id' | 'student' | 'parent' | 'pending';
  attemptedAdminId: boolean;
  adminIdValid: boolean;
  createdAt: any;
}

export interface InstituteTask {
  id: string;
  title: string;
  category: 'Follow-Up' | 'Academics' | 'Fees' | 'Admin';
  dueDate?: string;
  status: 'Pending' | 'Completed';
  assignedBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface StudentDoubt {
  id: string;
  studentId: string;
  studentUid: string;
  studentName: string;
  studentEmail?: string;
  classId: string;
  subject: string;
  question: string;
  status: 'Open' | 'Resolved';
  reply?: string;
  repliedBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface PtmRequest {
  id: string;
  parentUid: string;
  parentName: string;
  parentEmail: string;
  studentId: string;
  studentName: string;
  preferredDate: string;
  mode: 'In-Person' | 'Phone Call' | 'Video Call';
  topic: string;
  status: 'Pending' | 'Confirmed' | 'Completed';
  adminNotes?: string;
  createdAt?: any;
  updatedAt?: any;
}

