'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { Homework, HomeworkSubmission } from '@/lib/types';
import {
  listHomeworks,
  saveHomework,
  deleteHomework,
  submitHomeworkSolution,
  gradeHomeworkSubmission,
  createNotification,
  readFileAsDataUrl,
  triggerFileDownload,
} from '@/lib/firestore-service';
import {
  BookOpen,
  PlusCircle,
  FileText,
  CheckCircle2,
  Clock,
  Download,
  Upload,
  Trash2,
  Edit2,
  X,
  Search,
  BellRing,
} from 'lucide-react';

interface HomeworkPortalProps {
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
}

export const HomeworkPortal: React.FC<HomeworkPortalProps> = ({
  isAddModalOpen = false,
  onCloseAddModal,
}) => {
  const { t, user, linkedStudent, settings, setNotifyMessage } = useApp();

  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [classFilter, setClassFilter] = useState('all');
  const [deadlineFilter, setDeadlineFilter] = useState<'all' | 'upcoming' | 'overdue'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const classes = settings.classes || [];
  const batches = settings.batches || [];

  // Modals
  const [showFormModal, setShowFormModal] = useState(isAddModalOpen);
  const [editingHwId, setEditingHwId] = useState<string | null>(null);
  const [submittingHw, setSubmittingHw] = useState<Homework | null>(null);
  const [reviewingHw, setReviewingHw] = useState<Homework | null>(null);

  const getDefaultForm = useCallback(
    () => ({
      title: '',
      subject: 'Mathematics',
      classId: classes[0]?.id || 'class-10',
      className: classes[0]?.name || 'Class 10th - Board Foundation',
      batchId: batches[0]?.id || 'batch-morning',
      batchName: batches[0]?.name || 'Morning Batch A',
      description: '',
      assignedDate: new Date().toISOString().slice(0, 10),
      dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      attachmentName: '',
      attachmentType: '',
      attachmentSize: '',
      attachmentDataUrl: '',
    }),
    [classes, batches]
  );

  const [hwForm, setHwForm] = useState(getDefaultForm);

  // Student Submission Form
  const [submitNotes, setSubmitNotes] = useState('');
  const [submitFileName, setSubmitFileName] = useState('');
  const [submitDataUrl, setSubmitDataUrl] = useState('');

  // Grading Form
  const [gradeData, setGradeData] = useState({
    studentId: '',
    grade: 'A+',
    feedback: 'Well solved with clear steps.',
  });

  useEffect(() => {
    if (isAddModalOpen) {
      setEditingHwId(null);
      setHwForm(getDefaultForm());
      setShowFormModal(true);
    }
  }, [isAddModalOpen, getDefaultForm]);

  const loadHomeworks = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const list = await listHomeworks(user.role, linkedStudent?.id || user.studentId || user.uid);
      const safeList = [...(list || [])];
      safeList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setHomeworks(safeList);
    } catch (err) {
      console.error('Failed to load homeworks', err);
      setNotifyMessage({ type: 'error', text: 'Failed to load homework assignments' });
    } finally {
      setLoading(false);
    }
  }, [user, linkedStudent, setNotifyMessage]);

  useEffect(() => {
    loadHomeworks();
  }, [loadHomeworks]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const visibleHomeworks = homeworks.filter((hw) => {
    if (user?.role === 'admin') {
      if (classFilter !== 'all' && hw.classId !== classFilter) return false;
    } else if (linkedStudent?.classId) {
      if (hw.classId !== linkedStudent.classId) return false;
    }
    if (deadlineFilter === 'upcoming' && hw.dueDate < todayIso) return false;
    if (deadlineFilter === 'overdue' && hw.dueDate >= todayIso) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        hw.title.toLowerCase().includes(q) ||
        hw.subject.toLowerCase().includes(q) ||
        hw.className.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleHwFileSelect = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 350000);
      setHwForm((prev) => ({
        ...prev,
        attachmentName: file.name,
        attachmentType: file.type || 'document',
        attachmentSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
        attachmentDataUrl: dataUrl,
      }));
      setNotifyMessage({ type: 'success', text: `Attached ${file.name}` });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'File exceeds 340KB limit' });
    }
  };

  const handleSubmissionFileSelect = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 350000);
      setSubmitFileName(file.name);
      setSubmitDataUrl(dataUrl);
      setNotifyMessage({ type: 'success', text: `Attached solution: ${file.name}` });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'File exceeds 340KB limit' });
    }
  };

  const handleSaveHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      setSaving(true);
      await saveHomework(
        {
          ...hwForm,
          createdBy: user.name,
        },
        editingHwId || undefined
      );
      setNotifyMessage({
        type: 'success',
        text: editingHwId ? 'Homework assignment updated!' : 'Homework assigned and notified to students!',
      });
      setShowFormModal(false);
      setEditingHwId(null);
      if (onCloseAddModal) onCloseAddModal();
      await loadHomeworks();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error saving homework' });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenEdit = (hw: Homework) => {
    setEditingHwId(hw.id);
    setHwForm({
      title: hw.title,
      subject: hw.subject,
      classId: hw.classId,
      className: hw.className,
      batchId: hw.batchId || batches[0]?.id || '',
      batchName: hw.batchName || '',
      description: hw.description,
      assignedDate: hw.assignedDate || new Date().toISOString().slice(0, 10),
      dueDate: hw.dueDate,
      attachmentName: hw.attachmentName || '',
      attachmentType: hw.attachmentType || '',
      attachmentSize: hw.attachmentSize || '',
      attachmentDataUrl: hw.attachmentDataUrl || '',
    });
    setShowFormModal(true);
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !submittingHw) return;
    try {
      setSaving(true);
      const stuId = linkedStudent?.id || user.studentId || user.uid;
      await submitHomeworkSolution(submittingHw.id, {
        studentId: stuId,
        studentUid: user.uid,
        studentName: linkedStudent?.name || user.name,
        studentEmail: user.email,
        parentEmail: linkedStudent?.parentEmail || '',
        notes: submitNotes,
        attachmentName: submitFileName || `${linkedStudent?.name || user.name}_Solution.txt`,
        attachmentDataUrl: submitDataUrl,
      });
      setNotifyMessage({ type: 'success', text: 'Homework solution submitted permanently!' });
      setSubmittingHw(null);
      setSubmitNotes('');
      setSubmitFileName('');
      setSubmitDataUrl('');
      await loadHomeworks();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error submitting homework' });
    } finally {
      setSaving(false);
    }
  };

  const handleGradeSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingHw || !gradeData.studentId) return;
    try {
      setSaving(true);
      await gradeHomeworkSubmission(reviewingHw.id, gradeData.studentId, gradeData.grade, gradeData.feedback);
      setNotifyMessage({ type: 'success', text: 'Grade and feedback saved!' });
      setReviewingHw(null);
      await loadHomeworks();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error grading submission' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHomework = async (id: string) => {
    try {
      await deleteHomework(id);
      setNotifyMessage({ type: 'success', text: 'Homework permanently deleted' });
      await loadHomeworks();
    } catch {
      setNotifyMessage({ type: 'error', text: 'Error deleting homework' });
    }
  };

  const handleSendDueReminder = async (hw: Homework) => {
    try {
      await createNotification({
        recipientRole: 'students',
        recipientEmail: '',
        title: `Homework Reminder: ${hw.subject}`,
        message: `"${hw.title}" (${hw.className}) is due on ${hw.dueDate}. Please upload your completed work.`,
        type: 'homework',
      });
      setNotifyMessage({ type: 'success', text: `Due-date reminder broadcasted to students for "${hw.title}"` });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to send homework reminder' });
    }
  };

  const handleExportSubmissionsCsv = (hw: Homework) => {
    const subs = hw.submissions || [];
    const header = 'Student ID,Student Name,Status,Grade,Submitted At,Notes,Feedback\n';
    const lines = subs
      .map(
        (s) =>
          `"${s.studentId}","${s.studentName}","${s.status}","${s.grade || ''}","${s.submittedAt || ''}","${(s.notes || '').replace(/"/g, '""')}","${(s.feedback || '').replace(/"/g, '""')}"`
      )
      .join('\n');
    triggerFileDownload(
      `${hw.subject}_${hw.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_Submissions.csv`,
      '',
      header + lines
    );
    setNotifyMessage({ type: 'success', text: `Exported ${subs.length} submission row(s)` });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>{t.homeworkTitle}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              {visibleHomeworks.length} Assignments
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Upload question PDFs/images, download attachments, submit solutions, and review grades
          </p>
        </div>

        {user?.role === 'admin' && (
          <button
            onClick={() => {
              setEditingHwId(null);
              setHwForm(getDefaultForm());
              setShowFormModal(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-orange-600/20 shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.createHomework}</span>
          </button>
        )}
      </div>

      {/* Search, Deadline Status & Class Filter Toolbar */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search assignment title or subject..."
            className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs font-bold shrink-0">
          {(['all', 'upcoming', 'overdue'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setDeadlineFilter(status)}
              className={`px-3 py-1.5 capitalize ${
                deadlineFilter === status ? 'bg-orange-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {user?.role === 'admin' && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="py-1.5 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-white"
          >
            <option value="all">{t.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Homework Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 py-12 text-center text-slate-400">{t.loading}</div>
        ) : visibleHomeworks.length === 0 ? (
          <div className="col-span-2 py-12 text-center bg-white rounded-2xl border border-slate-200 p-8 text-slate-400">
            <BookOpen className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium">No homework assignments posted yet.</p>
          </div>
        ) : (
          visibleHomeworks.map((hw) => {
            const submission = hw.mySubmission;
            const isSubmitted = !!submission;
            const isReviewed = submission?.status === 'Reviewed';

            return (
              <div
                key={hw.id}
                className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 uppercase">
                      {hw.subject}
                    </span>
                    <span className="text-[11px] text-slate-500 flex items-center gap-1 font-medium">
                      <Clock className="w-3 h-3 text-orange-500" />
                      Due: {hw.dueDate}
                    </span>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-slate-900">{hw.title}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {hw.className} {hw.batchName ? `• ${hw.batchName}` : ''} • Assigned by {hw.createdBy}
                  </p>

                  <p className="text-xs text-slate-600 mt-3 bg-slate-50 p-3 rounded-xl border border-slate-100 whitespace-pre-line">
                    {hw.description}
                  </p>

                  {hw.attachmentName && (
                    <div className="mt-3">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Attachment:</span>
                      <div className="flex items-center justify-between p-2 rounded-lg border border-slate-200 bg-white text-xs">
                        <div className="flex items-center gap-2 truncate">
                          <FileText className="w-4 h-4 text-orange-500 shrink-0" />
                          <span className="font-semibold text-slate-800 truncate">{hw.attachmentName}</span>
                          {hw.attachmentSize && <span className="text-[10px] text-slate-400">({hw.attachmentSize})</span>}
                        </div>
                        <button
                          onClick={() =>
                            triggerFileDownload(
                              hw.attachmentName || `${hw.subject}_Homework.txt`,
                              hw.attachmentDataUrl || '',
                              `HOMEWORK: ${hw.title}\nSubject: ${hw.subject}\nClass: ${hw.className}\nDue Date: ${hw.dueDate}\n\nInstructions:\n${hw.description}`
                            )
                          }
                          className="px-2 py-1 rounded bg-orange-50 hover:bg-orange-100 text-orange-700 font-bold flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {(user?.role === 'student' || user?.role === 'parent') && (
                    <div className="mt-4 pt-3 border-t border-slate-100">
                      {isSubmitted ? (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-emerald-800 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              {isReviewed ? 'Graded & Reviewed' : 'Submitted'}
                            </span>
                            {submission.grade && (
                              <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-black text-xs">
                                Grade: {submission.grade}
                              </span>
                            )}
                          </div>
                          {submission.feedback && (
                            <p className="text-[11px] text-emerald-700 italic">
                              Feedback: &quot;{submission.feedback}&quot;
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between text-xs text-amber-700 bg-amber-50 p-2.5 rounded-xl border border-amber-200">
                          <span className="font-semibold flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-amber-600" /> Pending Submission
                          </span>
                          <span className="text-[11px]">Due {hw.dueDate}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Bottom Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  {user?.role === 'admin' ? (
                    <>
                      <div className="text-xs font-semibold text-slate-600">
                        Submissions: <span className="font-bold text-orange-600">{hw.submissions?.length || 0}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleSendDueReminder(hw)}
                          className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600"
                          title="Send Due Date Reminder to Students"
                        >
                          <BellRing className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setReviewingHw(hw);
                            if (hw.submissions && hw.submissions.length > 0) {
                              setGradeData({
                                studentId: hw.submissions[0].studentId,
                                grade: hw.submissions[0].grade || 'A+',
                                feedback: hw.submissions[0].feedback || 'Well solved.',
                              });
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold"
                        >
                          Review & Grade
                        </button>
                        <button
                          onClick={() => handleOpenEdit(hw)}
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600"
                          title="Edit Homework"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteHomework(hw.id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"
                          title="Delete Homework"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  ) : user?.role === 'student' ? (
                    <div className="w-full text-right">
                      <button
                        onClick={() => {
                          setSubmittingHw(hw);
                          setSubmitNotes(hw.mySubmission?.notes || '');
                          setSubmitFileName(hw.mySubmission?.attachmentName || '');
                          setSubmitDataUrl(hw.mySubmission?.attachmentDataUrl || '');
                        }}
                        className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5 ml-auto"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{isSubmitted ? 'Update Submission' : 'Submit Homework'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">Parent Monitoring View (Read-Only)</div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CREATE / EDIT HOMEWORK MODAL */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                {editingHwId ? 'Edit Homework Assignment' : t.createHomework}
              </h3>
              <button
                onClick={() => {
                  setShowFormModal(false);
                  if (onCloseAddModal) onCloseAddModal();
                }}
                className="p-1 rounded hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveHomework} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Homework Title *</label>
                <input
                  type="text"
                  required
                  value={hwForm.title}
                  onChange={(e) => setHwForm({ ...hwForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                  <input
                    type="text"
                    required
                    value={hwForm.subject}
                    onChange={(e) => setHwForm({ ...hwForm, subject: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Class *</label>
                  <select
                    value={hwForm.classId}
                    onChange={(e) => {
                      const cls = classes.find((c) => c.id === e.target.value);
                      setHwForm({ ...hwForm, classId: e.target.value, className: cls?.name || e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Batch</label>
                  <select
                    value={hwForm.batchId}
                    onChange={(e) => {
                      const b = batches.find((item) => item.id === e.target.value);
                      setHwForm({ ...hwForm, batchId: e.target.value, batchName: b?.name || '' });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="all">All Batches</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Submission Deadline *</label>
                  <input
                    type="date"
                    required
                    value={hwForm.dueDate}
                    onChange={(e) => setHwForm({ ...hwForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Instructions / Detailed Tasks *</label>
                <textarea
                  rows={3}
                  required
                  value={hwForm.description}
                  onChange={(e) => setHwForm({ ...hwForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="block font-semibold text-slate-700">Upload Worksheet / PDF / Image (max 340KB)</label>
                <div className="flex items-center gap-3">
                  <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer font-semibold inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-orange-600" />
                    <span>Choose File</span>
                    <input
                      type="file"
                      accept=".pdf,image/*,.doc,.docx,.txt"
                      onChange={(e) => handleHwFileSelect(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  <span className="text-slate-600 truncate">
                    {hwForm.attachmentName || 'No file attached'}
                  </span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowFormModal(false);
                    if (onCloseAddModal) onCloseAddModal();
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingHwId ? 'Update Homework' : 'Publish Homework'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STUDENT SUBMISSION MODAL */}
      {submittingHw && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Submit Homework</h3>
              <button onClick={() => setSubmittingHw(null)} className="p-1 rounded text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStudentSubmit} className="space-y-3 mt-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                <p className="font-bold text-slate-900">{submittingHw.title}</p>
                <p className="text-slate-500 text-[11px]">{submittingHw.subject} • Due: {submittingHw.dueDate}</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <label className="block font-semibold text-slate-700">Upload Solved PDF / Image (max 340KB)</label>
                <div className="flex items-center gap-3">
                  <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 cursor-pointer font-semibold inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-orange-600" />
                    <span>Select File</span>
                    <input
                      type="file"
                      accept=".pdf,image/*,.doc,.docx,.txt"
                      onChange={(e) => handleSubmissionFileSelect(e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                  <span className="truncate text-slate-600">{submitFileName || 'Optional file'}</span>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Student Notes / Answers</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Write summary or notes on your solved work..."
                  value={submitNotes}
                  onChange={(e) => setSubmitNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSubmittingHw(null)}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Submitting...' : 'Confirm Submission'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TEACHER REVIEW & GRADING MODAL */}
      {reviewingHw && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Review Student Submissions</h3>
                <p className="text-xs text-slate-500">{reviewingHw.title}</p>
              </div>
              <div className="flex items-center gap-2">
                {reviewingHw.submissions && reviewingHw.submissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleExportSubmissionsCsv(reviewingHw)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" /> Export CSV
                  </button>
                )}
                <button onClick={() => setReviewingHw(null)} className="p-1 rounded text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {!reviewingHw.submissions || reviewingHw.submissions.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No student submissions uploaded yet</p>
            ) : (
              <form onSubmit={handleGradeSubmission} className="space-y-4 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Student Submission *</label>
                  <select
                    value={gradeData.studentId}
                    onChange={(e) => {
                      const sub = reviewingHw.submissions?.find((s) => s.studentId === e.target.value);
                      setGradeData({
                        studentId: e.target.value,
                        grade: sub?.grade || 'A+',
                        feedback: sub?.feedback || 'Well solved.',
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {reviewingHw.submissions.map((sub: HomeworkSubmission) => (
                      <option key={sub.studentId} value={sub.studentId}>
                        {sub.studentName} ({sub.status})
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const activeSub = reviewingHw.submissions?.find((s) => s.studentId === gradeData.studentId);
                  if (!activeSub) return null;
                  return (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-slate-700">
                        <strong>Notes:</strong> {activeSub.notes || 'None'}
                      </p>
                      {activeSub.attachmentName && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerFileDownload(
                              activeSub.attachmentName || 'solution.txt',
                              activeSub.attachmentDataUrl || '',
                              activeSub.notes || ''
                            )
                          }
                          className="text-orange-600 font-bold hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Download {activeSub.attachmentName}
                        </button>
                      )}
                    </div>
                  );
                })()}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Award Grade</label>
                  <select
                    value={gradeData.grade}
                    onChange={(e) => setGradeData({ ...gradeData, grade: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="A+">A+ (Outstanding)</option>
                    <option value="A">A (Very Good)</option>
                    <option value="B+">B+ (Good)</option>
                    <option value="B">B (Satisfactory)</option>
                    <option value="Needs Work">Needs Work</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Teacher Feedback</label>
                  <textarea
                    rows={2}
                    value={gradeData.feedback}
                    onChange={(e) => setGradeData({ ...gradeData, feedback: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setReviewingHw(null)}
                    className="px-3 py-2 rounded-lg border border-slate-300"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Submit Grade & Feedback'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
