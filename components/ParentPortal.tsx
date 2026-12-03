'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import {
  Student,
  FeeRecord,
  AttendanceRecord,
  ExamResult,
  Homework,
  Announcement,
  PtmRequest,
} from '@/lib/types';
import {
  listStudents,
  listFees,
  listAttendance,
  listExamResults,
  listHomeworks,
  listAnnouncements,
  updateFeePayment,
  listPtmRequests,
  createPtmRequest,
  updatePtmRequestStatus,
  deletePtmRequest,
  triggerFileDownload,
  formatTimestamp,
} from '@/lib/firestore-service';
import {
  CreditCard,
  BookOpen,
  Phone,
  Printer,
  ChevronRight,
  ShieldCheck,
  X,
  Bell,
  CalendarClock,
  Download,
  Send,
  Trash2,
  CalendarCheck,
} from 'lucide-react';

interface ParentPortalProps {
  onOpenIdCard: (student: Student) => void;
  onNavigateToAnnouncements: () => void;
}

export const ParentPortal: React.FC<ParentPortalProps> = ({
  onOpenIdCard,
  onNavigateToAnnouncements,
}) => {
  const { user, linkedStudent, settings, setNotifyMessage } = useApp();

  const [students, setStudents] = useState<Student[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>(linkedStudent?.id || '');
  const [child, setChild] = useState<Student | null>(linkedStudent);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [ptmRequests, setPtmRequests] = useState<PtmRequest[]>([]);
  const [ptmDate, setPtmDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [ptmMode, setPtmMode] = useState<PtmRequest['mode']>('In-Person');
  const [ptmTopic, setPtmTopic] = useState('');
  const [savingPtm, setSavingPtm] = useState(false);
  const [ptmAdminNotes, setPtmAdminNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [payFeeModal, setPayFeeModal] = useState<FeeRecord | null>(null);
  const [payMode, setPayMode] = useState<'UPI' | 'NetBanking' | 'Card'>('UPI');
  const [paying, setPaying] = useState(false);

  const [previewResult, setPreviewResult] = useState<ExamResult | null>(null);

  const loadParentDashboard = useCallback(async (overrideChildId?: string) => {
    if (!user) return;
    try {
      setLoading(true);
      const [stuList, feeList, attList, resList, annList, ptmList] = await Promise.all([
        listStudents(user.role, user.email),
        listFees(user.role, user.email),
        listAttendance(user.role, user.email),
        listExamResults(user.role, user.email),
        listAnnouncements(user.role),
        listPtmRequests(user.role, user.email).catch(() => [] as PtmRequest[]),
      ]);

      setStudents(stuList || []);
      const targetId = overrideChildId ?? selectedChildId;
      const activeChild =
        (targetId && (stuList || []).find((s) => s.id === targetId)) ||
        (linkedStudent && (stuList || []).find((s) => s.id === linkedStudent.id)) ||
        (stuList && stuList[0]) ||
        null;
      setChild(activeChild);
      if (activeChild && activeChild.id !== targetId) {
        setSelectedChildId(activeChild.id);
      }

      const childFees = activeChild ? (feeList || []).filter((f) => f.studentId === activeChild.id) : [];
      const childAtt = activeChild ? (attList || []).filter((a) => a.studentId === activeChild.id) : [];
      const childRes = activeChild ? (resList || []).filter((r) => r.studentId === activeChild.id) : [];

      setFees(childFees);
      setAttendanceRecords(childAtt);
      setExamResults(childRes);
      setPtmRequests(
        activeChild
          ? (ptmList || []).filter((p) => p.studentId === activeChild.id || user.role === 'admin')
          : ptmList || []
      );

      if (activeChild) {
        const hwList = await listHomeworks(user.role === 'admin' ? 'parent' : user.role, activeChild.id);
        setHomeworks((hwList || []).filter((h) => h.classId === activeChild.classId));
      } else {
        setHomeworks([]);
      }

      const safeAnnList = [...(annList || [])];
      safeAnnList.sort((a, b) => (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0));
      setAnnouncements(safeAnnList.slice(0, 3));
    } catch (err) {
      console.error('Failed to load parent portal data', err);
    } finally {
      setLoading(false);
    }
  }, [user, linkedStudent?.id]);

  useEffect(() => {
    loadParentDashboard();
  }, [loadParentDashboard]);

  const handlePayOnline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !payFeeModal) return;
    try {
      setPaying(true);
      const updated = await updateFeePayment(
        payFeeModal,
        payFeeModal.pendingAmount,
        payMode,
        `UPI/${Date.now().toString().slice(-7)}/ParentPortal`,
        'Paid online via Parent Portal',
        user.name
      );
      setNotifyMessage({
        type: 'success',
        text: `Payment recorded! Digital Receipt ${updated.receiptNumber} updated.`,
      });
      setPayFeeModal(null);
      await loadParentDashboard();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Payment error' });
    } finally {
      setPaying(false);
    }
  };

  const handleRequestPtm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !child || !ptmTopic.trim()) return;
    try {
      setSavingPtm(true);
      await createPtmRequest({
        parentUid: user.uid,
        parentName: user.name,
        parentEmail: user.email,
        studentId: child.id,
        studentName: child.name,
        preferredDate: ptmDate,
        mode: ptmMode,
        topic: ptmTopic,
      });
      setPtmTopic('');
      setNotifyMessage({ type: 'success', text: 'PTM / Callback request submitted!' });
      await loadParentDashboard(child.id);
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to schedule PTM request' });
    } finally {
      setSavingPtm(false);
    }
  };

  const handleUpdatePtmStatus = async (req: PtmRequest, status: PtmRequest['status']) => {
    try {
      await updatePtmRequestStatus(req.id, status, ptmAdminNotes[req.id] ?? req.adminNotes ?? '');
      setNotifyMessage({ type: 'success', text: `PTM marked as ${status}` });
      await loadParentDashboard(child?.id);
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to update PTM status' });
    }
  };

  const handleDeletePtm = async (reqId: string) => {
    try {
      await deletePtmRequest(reqId);
      setPtmRequests((prev) => prev.filter((r) => r.id !== reqId));
      setNotifyMessage({ type: 'info', text: 'PTM request removed' });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to remove PTM request' });
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayRecord = attendanceRecords.find((r) => r.date === todayStr);
  const presentCount = attendanceRecords.filter((r) => r.status === 'Present' || r.status === 'Late').length;
  const attPct = attendanceRecords.length > 0 ? Math.round((presentCount / attendanceRecords.length) * 100) : 0;
  const pendingFeeTotal = fees.reduce((acc, curr) => acc + (curr.pendingAmount || 0), 0);
  const currency = settings?.currencySymbol || '₹';

  const handleDownloadChildSummary = () => {
    if (!child) return;
    const latestExam = examResults[0];
    const lines = [
      `${settings?.name || 'EXPERT EDUCATION POINT'} - STUDENT PROGRESS & FEE SUMMARY`,
      `Generated: ${new Date().toLocaleDateString()}`,
      `--------------------------------------------------`,
      `Student: ${child.name} (${child.id}) • Roll: ${child.rollNumber}`,
      `Class & Batch: ${child.className} | ${child.batchName}`,
      `Guardian: ${child.fatherName || 'N/A'} (${child.parentPhone || child.phone})`,
      ``,
      `ATTENDANCE OVERVIEW:`,
      `Cumulative Turnout: ${attPct}% (${presentCount}/${attendanceRecords.length} sessions)`,
      `Today's Status: ${todayRecord?.status || 'Not Marked'}`,
      ``,
      `FEE CLEARANCE:`,
      `Pending Balance: ${currency}${pendingFeeTotal.toLocaleString()}`,
      `Total Invoices Recorded: ${fees.length}`,
      ``,
      `ACADEMIC PERFORMANCE:`,
      latestExam
        ? `Latest Exam (${latestExam.examName}): ${latestExam.percentage}% | Grade ${latestExam.grade} | Rank #${latestExam.rank}`
        : `No examination results published yet.`,
      child.counselorNotes ? `\nFACULTY COUNSELOR REMARKS:\n${child.counselorNotes}` : '',
    ].filter(Boolean);
    triggerFileDownload(`${child.name.replace(/[^a-zA-Z0-9_-]/g, '_')}_Progress_Summary.txt`, '', lines.join('\n'));
    setNotifyMessage({ type: 'success', text: 'Downloaded consolidated progress report!' });
  };

  return (
    <div className="space-y-6">
      {/* Admin Preview Selector */}
      {user?.role === 'admin' && students.length > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-500 uppercase">Preview Parent Portal For Child:</span>
            <select
              value={child?.id || ''}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedChildId(nextId);
                setChild(students.find((s) => s.id === nextId) || null);
                loadParentDashboard(nextId);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.id}) - Guardian: {s.fatherName}</option>
              ))}
            </select>
          </div>
          <span className="text-orange-600 font-semibold">Admin Preview Mode</span>
        </div>
      )}

      {/* Child Hero Card */}
      {loading ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
          Loading child profile...
        </div>
      ) : !child ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
          No student record is currently linked to this parent account. Contact the institute administrator to link your child&apos;s record.
        </div>
      ) : (
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-950 rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              {child.photoUrl ? (
                <img
                  src={child.photoUrl}
                  alt={child.name}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-orange-500 shadow-xl shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-orange-600 text-white font-black text-2xl flex items-center justify-center border-2 border-orange-400 shrink-0">
                  {child.name.charAt(0)}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30">
                    Child Profile
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-300 font-mono">
                    ID: {child.id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Roll: {child.rollNumber}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-white">{child.name}</h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  {child.className} • {child.batchName}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Guardian: {child.fatherName || 'N/A'} ({child.parentPhone || child.phone})
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadChildSummary}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold flex items-center gap-2"
              >
                <Download className="w-4 h-4 text-orange-400" />
                <span>Progress Report</span>
              </button>
              <button
                onClick={() => onOpenIdCard(child)}
                className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg"
              >
                <Printer className="w-4 h-4" />
                <span>View & Print ID Card</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* KPI Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">Attendance Today</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                todayRecord?.status === 'Absent'
                  ? 'bg-red-100 text-red-700'
                  : todayRecord?.status === 'Present'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {todayRecord?.status || 'Not Marked'}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl font-black text-slate-900">{attPct}%</span>
            <span className="text-xs text-slate-500">Cumulative</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2 mt-2 overflow-hidden">
            <div className={`h-2 rounded-full ${attPct >= 75 ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ width: `${attPct}%` }} />
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Attended {presentCount} of {attendanceRecords.length} sessions.
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">Fee Clearance</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${pendingFeeTotal > 0 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
              {pendingFeeTotal > 0 ? 'Dues Pending' : 'Cleared'}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-2xl font-black text-slate-900">{currency}{pendingFeeTotal.toLocaleString()}</span>
            <span className="text-xs text-slate-500">Pending Dues</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-2">
            Deadline: <strong>{settings?.feeDeadlineDay || 10}th monthly</strong>
          </p>
          {pendingFeeTotal > 0 && fees.find((f) => f.pendingAmount > 0) && (
            <button
              onClick={() => setPayFeeModal(fees.find((f) => f.pendingAmount > 0) || null)}
              className="mt-2 text-xs font-bold text-orange-600 hover:underline flex items-center gap-1"
            >
              Pay Online Now <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase text-slate-500">Latest Examination</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 uppercase">
              Results
            </span>
          </div>
          {examResults.length > 0 ? (
            <>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl font-black text-slate-900">{examResults[0].percentage}%</span>
                <span className="text-xs font-bold text-emerald-600">
                  Grade {examResults[0].grade} (Rank #{examResults[0].rank})
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-2 truncate">
                {examResults[0].examName}: &quot;{examResults[0].remarks}&quot;
              </p>
              <button
                onClick={() => setPreviewResult(examResults[0])}
                className="mt-2 text-xs font-bold text-orange-600 hover:underline flex items-center gap-1"
              >
                View Marksheet <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <p className="text-xs text-slate-400 mt-2">No exam results published yet.</p>
          )}
        </div>
      </div>

      {/* Two Column Grid: Fees & Homework */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-orange-500" /> Fee Receipts & Installments
            </h3>
            <span className="text-xs text-slate-400">Official records</span>
          </div>
          <div className="space-y-3">
            {fees.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No fee invoices recorded</p>
            ) : (
              fees.map((fee) => (
                <div key={fee.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{fee.month}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${fee.status === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {fee.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">{fee.receiptNumber} • Due: {fee.dueDate}</p>
                    <p className="text-[11px] text-slate-600 mt-1">
                      Paid: <strong className="text-emerald-700">{currency}{fee.paidAmount}</strong> / Total: {currency}{fee.totalAmount}
                    </p>
                  </div>
                  {fee.pendingAmount > 0 && (
                    <button
                      onClick={() => setPayFeeModal(fee)}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-bold"
                    >
                      Pay {currency}{fee.pendingAmount}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-orange-500" /> Child&apos;s Assigned Homework
            </h3>
            <span className="text-xs text-slate-400">{child?.className || ''}</span>
          </div>
          <div className="space-y-3">
            {homeworks.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No homework assignments found</p>
            ) : (
              homeworks.map((hw) => {
                const sub = hw.mySubmission;
                return (
                  <div key={hw.id} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50 text-xs">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-bold text-slate-900">{hw.title}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-800">{hw.subject}</span>
                    </div>
                    <p className="text-slate-500 text-[11px] line-clamp-2">{hw.description}</p>
                    <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">Deadline: {hw.dueDate}</span>
                      <span className={`font-bold ${sub ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {sub ? (sub.grade ? `Graded: ${sub.grade}` : 'Submitted') : 'Pending Submission'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent Attendance Timeline & Remarks */}
      {child && (
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-orange-500" /> Recent Attendance Timeline & Faculty Remarks
            </h3>
            <span className="text-xs text-slate-400">Latest {Math.min(10, attendanceRecords.length)} sessions</span>
          </div>
          {attendanceRecords.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">No attendance records logged yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              {[...attendanceRecords]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 10)
                .map((rec) => (
                  <div key={rec.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono font-bold text-[11px] text-slate-700">{rec.date}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                          rec.status === 'Present'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rec.status === 'Absent'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                    {rec.remarks && <p className="text-[10px] text-slate-500 mt-1 truncate">{rec.remarks}</p>}
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Parent-Teacher Meeting (PTM) / Callback Scheduler */}
      {child && (
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-orange-500" /> PTM & Faculty Callback Scheduler
              </h3>
              <p className="text-[11px] text-slate-500">
                Request an in-person review, phone callback, or video conference for {child.name}
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-bold">
              {ptmRequests.length} Requests
            </span>
          </div>

          <form onSubmit={handleRequestPtm} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
            <input
              type="date"
              required
              value={ptmDate}
              onChange={(e) => setPtmDate(e.target.value)}
              className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 font-semibold"
            />
            <select
              value={ptmMode}
              onChange={(e) => setPtmMode(e.target.value as PtmRequest['mode'])}
              className="sm:col-span-3 px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
            >
              <option value="In-Person">In-Person Meeting</option>
              <option value="Phone Call">Phone Callback</option>
              <option value="Video Call">Video Call</option>
            </select>
            <input
              type="text"
              required
              value={ptmTopic}
              onChange={(e) => setPtmTopic(e.target.value)}
              placeholder="Discussion topic (e.g. Math test prep, fee plan)..."
              className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300"
            />
            <button
              type="submit"
              disabled={savingPtm}
              className="sm:col-span-2 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> {savingPtm ? 'Saving...' : 'Request'}
            </button>
          </form>

          {ptmRequests.length > 0 && (
            <div className="space-y-2">
              {ptmRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{req.preferredDate}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                        {req.mode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          req.status === 'Confirmed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'Completed'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="text-slate-700 mt-1">{req.topic}</p>
                    {req.adminNotes && (
                      <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                        Institute Note: {req.adminNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {user?.role === 'admin' && req.status === 'Pending' && (
                      <>
                        <input
                          type="text"
                          value={ptmAdminNotes[req.id] || ''}
                          onChange={(e) => setPtmAdminNotes((p) => ({ ...p, [req.id]: e.target.value }))}
                          placeholder="Slot / note..."
                          className="px-2 py-1 rounded border border-slate-300 bg-white text-[11px] w-36"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdatePtmStatus(req, 'Confirmed')}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold"
                        >
                          Confirm
                        </button>
                      </>
                    )}
                    {user?.role === 'admin' && req.status === 'Confirmed' && (
                      <button
                        type="button"
                        onClick={() => handleUpdatePtmStatus(req, 'Completed')}
                        className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-bold"
                      >
                        Complete
                      </button>
                    )}
                    {(user?.role === 'admin' || req.parentUid === user?.uid) && (
                      <button
                        type="button"
                        onClick={() => handleDeletePtm(req.id)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                        title="Cancel Request"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recent Announcements for Parents */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-4 h-4 text-orange-500" /> Institute Announcements
          </h3>
          <button onClick={onNavigateToAnnouncements} className="text-xs font-bold text-orange-600 hover:underline">
            View All Notices
          </button>
        </div>
        {announcements.length === 0 ? (
          <p className="text-xs text-slate-400">No notices published yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {announcements.map((ann) => (
              <div key={ann.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-orange-700 bg-orange-100 px-2 py-0.5 rounded">{ann.category}</span>
                  <span className="text-[10px] text-slate-400">{new Date(formatTimestamp(ann.publishedAt)).toLocaleDateString()}</span>
                </div>
                <p className="font-bold text-slate-900 line-clamp-1">{ann.title}</p>
                <p className="text-slate-600 text-[11px] line-clamp-2 mt-1">{ann.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Helpline Card */}
      <div className="bg-gradient-to-r from-orange-50 to-amber-50 p-5 rounded-2xl border border-orange-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Phone className="w-4 h-4 text-orange-600" /> Direct Institute Helpline
          </h4>
          <p className="text-xs font-bold text-orange-950 mt-1">
            Call: {settings?.phone} • Email: {settings?.email}
          </p>
        </div>
        <button
          onClick={onNavigateToAnnouncements}
          className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold shrink-0"
        >
          View Notice Board
        </button>
      </div>

      {/* ONLINE FEE PAYMENT MODAL */}
      {payFeeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Pay Fee Online</h3>
              <button onClick={() => setPayFeeModal(null)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handlePayOnline} className="space-y-4 mt-4 text-xs">
              <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-100">
                <p className="font-bold text-slate-900 text-sm">{payFeeModal.title}</p>
                <p className="text-orange-700 font-black text-lg mt-1">Payable: {currency}{payFeeModal.pendingAmount.toLocaleString()}</p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['UPI', 'NetBanking', 'Card'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPayMode(mode)}
                    className={`p-2.5 rounded-xl border font-bold ${payMode === mode ? 'bg-orange-600 text-white border-orange-600' : 'bg-white border-slate-200'}`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <p className="flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5" /> Receipt updates immediately in Cloud Firestore
              </p>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setPayFeeModal(null)} className="px-3 py-2 rounded-lg border border-slate-300">Cancel</button>
                <button type="submit" disabled={paying} className="px-5 py-2 rounded-lg bg-orange-600 text-white font-bold">
                  {paying ? 'Processing...' : `Confirm Pay ${currency}${payFeeModal.pendingAmount}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE EXAM MARKSHEET MODAL */}
      {previewResult && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 my-8">
            <div className="no-print flex justify-between items-center pb-4 mb-4 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-500 uppercase">Student Marksheet</span>
              <div className="flex items-center gap-2">
                <button onClick={() => window.print()} className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button onClick={() => setPreviewResult(null)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
              </div>
            </div>
            <div className="printable-area border-2 border-slate-800 rounded-xl p-6 text-slate-900">
              <div className="text-center border-b-2 border-slate-800 pb-4">
                <h1 className="text-xl font-black font-serif">{settings?.name || 'EXPERT EDUCATION POINT'}</h1>
                <p className="text-xs font-bold text-orange-600">{previewResult.examName} • {settings?.currentSession}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 py-3 border-b border-slate-200 text-xs">
                <p>Student: <strong>{previewResult.studentName}</strong> ({previewResult.studentId})</p>
                <p className="text-right">Roll: <strong>{previewResult.rollNumber}</strong> • Rank: <strong>#{previewResult.rank}</strong></p>
              </div>
              <table className="w-full text-xs my-4">
                <thead className="border-b-2 border-slate-800 text-slate-600 uppercase text-[10px]">
                  <tr>
                    <th className="py-2 text-left">Subject</th>
                    <th className="py-2 text-center">Max</th>
                    <th className="py-2 text-center">Obtained</th>
                    <th className="py-2 text-center">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {previewResult.subjects.map((sub, idx) => (
                    <tr key={idx}>
                      <td className="py-2 font-medium">{sub.subject}</td>
                      <td className="py-2 text-center">{sub.maxMarks}</td>
                      <td className="py-2 text-center font-bold">{sub.obtainedMarks}</td>
                      <td className="py-2 text-center font-bold text-emerald-700">{sub.grade}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-800 font-bold bg-slate-50">
                  <tr>
                    <td className="py-2">Total ({previewResult.percentage}%)</td>
                    <td className="py-2 text-center">{previewResult.totalMaxMarks}</td>
                    <td className="py-2 text-center text-orange-600">{previewResult.totalObtainedMarks}</td>
                    <td className="py-2 text-center text-emerald-800">{previewResult.grade}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                <strong>Faculty Remarks:</strong> &quot;{previewResult.remarks}&quot;
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
