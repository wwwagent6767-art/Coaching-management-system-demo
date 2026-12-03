'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import {
  Student,
  OnlineQuiz,
  StudyMaterial,
  ExamResult,
  TimetableSlot,
  QuizQuestion,
  SubjectMark,
  StudentDoubt,
} from '@/lib/types';
import {
  listStudents,
  listStudyMaterials,
  createStudyMaterial,
  deleteStudyMaterial,
  listQuizzes,
  createQuiz,
  deleteQuiz,
  submitQuizAttempt,
  listExamResults,
  createExamResult,
  deleteExamResult,
  getTimetable,
  saveTimetable,
  listAttendance,
  listStudentDoubts,
  createStudentDoubt,
  replyToStudentDoubt,
  deleteStudentDoubt,
  readFileAsDataUrl,
  triggerFileDownload,
} from '@/lib/firestore-service';
import {
  Calendar,
  FileText,
  Clock,
  Award,
  HelpCircle,
  Download,
  IdCard,
  Play,
  Sparkles,
  Printer,
  ChevronRight,
  PlusCircle,
  Trash2,
  Upload,
  X,
  Save,
  MessageSquare,
  Search,
  CheckCircle2,
  TrendingUp,
  Send,
} from 'lucide-react';

interface StudentLearningPortalProps {
  onOpenIdCard: (student: Student) => void;
  onNavigateToHomework: () => void;
}

export const StudentLearningPortal: React.FC<StudentLearningPortalProps> = ({
  onOpenIdCard,
  onNavigateToHomework,
}) => {
  const { t, user, linkedStudent, settings, setNotifyMessage } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'timetable' | 'materials' | 'quizzes' | 'results' | 'doubts'>('overview');
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(linkedStudent?.id || '');
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(linkedStudent);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    linkedStudent?.classId || settings.classes[0]?.id || 'class-10'
  );

  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [resourceFilter, setResourceFilter] = useState<'all' | 'PDF Notes' | 'Classwork' | 'Learning Resource'>('all');
  const [materialSearch, setMaterialSearch] = useState('');
  const [studiedMaterialIds, setStudiedMaterialIds] = useState<string[]>([]);
  const [quizzes, setQuizzes] = useState<OnlineQuiz[]>([]);
  const [results, setResults] = useState<ExamResult[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [doubts, setDoubts] = useState<StudentDoubt[]>([]);
  const [doubtSubject, setDoubtSubject] = useState('Mathematics');
  const [doubtQuestion, setDoubtQuestion] = useState('');
  const [doubtReplies, setDoubtReplies] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const selectedStudentIdRef = React.useRef(selectedStudentId);
  const selectedClassIdRef = React.useRef(selectedClassId);
  useEffect(() => {
    selectedStudentIdRef.current = selectedStudentId;
    selectedClassIdRef.current = selectedClassId;
  }, [selectedStudentId, selectedClassId]);

  // Admin Modals
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [matForm, setMatForm] = useState({
    title: '',
    subject: 'Mathematics',
    classId: settings.classes[0]?.id || 'class-10',
    chapter: '',
    resourceType: 'PDF Notes' as StudyMaterial['resourceType'],
    description: '',
    fileName: '',
    fileType: 'PDF',
    fileSize: '',
    downloadDataUrl: '',
  });

  const [showQuizModal, setShowQuizModal] = useState(false);
  const [quizForm, setQuizForm] = useState({
    title: '',
    subject: 'Mathematics',
    classId: settings.classes[0]?.id || 'class-10',
    durationMinutes: 15,
    passingMarks: 5,
    questions: [
      { id: 1, question: '', options: ['', '', '', ''], correctOption: 0, explanation: '' },
    ] as QuizQuestion[],
  });

  const [showResultModal, setShowResultModal] = useState(false);
  const [resultForm, setResultForm] = useState({
    examName: '',
    studentId: '',
    date: new Date().toISOString().slice(0, 10),
    rank: 1,
    remarks: 'Good performance',
    subjects: [{ subject: 'Mathematics', maxMarks: 100, obtainedMarks: 85, grade: 'A' }] as SubjectMark[],
  });

  const [newSlot, setNewSlot] = useState<TimetableSlot>({
    day: 'Monday',
    time: '04:30 PM - 05:30 PM',
    subject: 'Mathematics',
    teacher: 'Faculty',
    room: 'Room 101',
  });

  // Quiz Player State
  const [activeQuiz, setActiveQuiz] = useState<OnlineQuiz | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<number[]>([]);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizScoreView, setQuizScoreView] = useState<{ score: number; total: number; pct: number; passed: boolean } | null>(null);

  // Printable Marksheet
  const [selectedExamResult, setSelectedExamResult] = useState<ExamResult | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const [stuList, matList, quizList, resList, attList, doubtList] = await Promise.all([
        listStudents(user.role, user.email),
        listStudyMaterials(),
        listQuizzes(user.role, user.email, user.uid),
        listExamResults(user.role, user.email),
        listAttendance(user.role, user.email),
        listStudentDoubts(user.role, user.email).catch(() => [] as StudentDoubt[]),
      ]);

      setStudents(stuList);
      const currentStuId = selectedStudentIdRef.current;
      const activeStu =
        (currentStuId && stuList.find((s) => s.id === currentStuId)) ||
        (linkedStudent && stuList.find((s) => s.id === linkedStudent.id)) ||
        stuList[0] ||
        null;
      setSelectedStudent(activeStu);
      if (activeStu && activeStu.id !== currentStuId) {
        setSelectedStudentId(activeStu.id);
      }

      const clsId =
        user.role === 'admin'
          ? selectedClassIdRef.current
          : activeStu?.classId || settings.classes[0]?.id || 'class-10';
      if (activeStu && user.role !== 'admin') {
        setSelectedClassId(activeStu.classId);
      }

      const tt = await getTimetable(clsId);
      setTimetable(tt?.slots || []);
      setMaterials(matList || []);
      setQuizzes(quizList || []);
      setResults(resList || []);
      setAttendanceRecords(attList || []);
      setDoubts(
        [...(doubtList || [])].sort((a, b) => (a.status === 'Open' ? -1 : 1) - (b.status === 'Open' ? -1 : 1))
      );

      if (stuList.length > 0) {
        setResultForm((prev) => (prev.studentId ? prev : { ...prev, studentId: stuList[0].id }));
      }
    } catch (err) {
      console.error('Failed to load learning portal:', err);
    } finally {
      setLoading(false);
    }
  }, [user, linkedStudent?.id]);

  useEffect(() => {
    if (!user?.uid) return;
    try {
      const saved = window.localStorage.getItem(`eep_studied_${user.uid}`);
      if (saved) setStudiedMaterialIds(JSON.parse(saved));
    } catch {
      // ignore localStorage errors
    }
  }, [user?.uid]);

  const toggleStudiedMaterial = (matId: string) => {
    setStudiedMaterialIds((prev) => {
      const next = prev.includes(matId) ? prev.filter((id) => id !== matId) : [...prev, matId];
      if (user?.uid) {
        try {
          window.localStorage.setItem(`eep_studied_${user.uid}`, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!user || !selectedClassId) return;
    let cancelled = false;
    getTimetable(selectedClassId)
      .then((tt) => {
        if (!cancelled) setTimetable(tt?.slots || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, selectedClassId]);

  const attendancePct = React.useMemo(() => {
    const stuAtt = selectedStudent ? attendanceRecords.filter((a) => a.studentId === selectedStudent.id) : [];
    const pres = stuAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length;
    return stuAtt.length > 0 ? Math.round((pres / stuAtt.length) * 100) : 0;
  }, [attendanceRecords, selectedStudent]);

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      setSaving(true);
      const cls = settings.classes.find((c) => c.id === matForm.classId);
      await createStudyMaterial({
        title: matForm.title,
        subject: matForm.subject,
        classId: matForm.classId,
        className: cls?.name || matForm.classId,
        chapter: matForm.chapter,
        resourceType: matForm.resourceType,
        description: matForm.description,
        fileName: matForm.fileName || `${matForm.title}.txt`,
        fileType: matForm.fileType,
        fileSize: matForm.fileSize || 'Text',
        downloadDataUrl: matForm.downloadDataUrl,
        uploadedAt: new Date().toISOString().slice(0, 10),
        uploadedBy: user.name,
      });
      setNotifyMessage({ type: 'success', text: 'Study material / classwork published!' });
      setShowMaterialModal(false);
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error uploading material' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTimetable = async (updatedSlots: TimetableSlot[]) => {
    try {
      setSaving(true);
      const cls = settings.classes.find((c) => c.id === selectedClassId);
      await saveTimetable({
        classId: selectedClassId,
        className: cls?.name || selectedClassId,
        slots: updatedSlots,
      });
      setTimetable(updatedSlots);
      setNotifyMessage({ type: 'success', text: 'Class timetable saved permanently!' });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to save timetable' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      setSaving(true);
      const cls = settings.classes.find((c) => c.id === quizForm.classId);
      await createQuiz({
        title: quizForm.title,
        subject: quizForm.subject,
        classId: quizForm.classId,
        className: cls?.name || quizForm.classId,
        durationMinutes: Number(quizForm.durationMinutes),
        totalMarks: quizForm.questions.length * 5,
        passingMarks: Number(quizForm.passingMarks),
        questions: quizForm.questions,
        createdBy: user.name,
      });
      setNotifyMessage({ type: 'success', text: 'Online quiz published!' });
      setShowQuizModal(false);
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to publish quiz' });
    } finally {
      setSaving(false);
    }
  };

  const handlePublishResult = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === resultForm.studentId);
    if (!stu) return;
    try {
      setSaving(true);
      const totalMax = resultForm.subjects.reduce((s, item) => s + Number(item.maxMarks), 0);
      const totalObtained = resultForm.subjects.reduce((s, item) => s + Number(item.obtainedMarks), 0);
      const pct = totalMax > 0 ? Math.round((totalObtained / totalMax) * 100) : 0;
      const grade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 45 ? 'C' : 'Needs Improvement';
      await createExamResult({
        examName: resultForm.examName,
        studentId: stu.id,
        studentName: stu.name,
        studentEmail: stu.email || '',
        parentEmail: stu.parentEmail || '',
        rollNumber: stu.rollNumber,
        classId: stu.classId,
        className: stu.className,
        date: resultForm.date,
        subjects: resultForm.subjects,
        totalMaxMarks: totalMax,
        totalObtainedMarks: totalObtained,
        percentage: pct,
        grade,
        rank: Number(resultForm.rank),
        remarks: resultForm.remarks,
      });
      setNotifyMessage({ type: 'success', text: 'Examination marksheet published!' });
      setShowResultModal(false);
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error publishing result' });
    } finally {
      setSaving(false);
    }
  };

  const startQuiz = (quiz: OnlineQuiz) => {
    setActiveQuiz(quiz);
    setCurrentQuestionIndex(0);
    setSelectedAnswers(new Array(quiz.questions.length).fill(-1));
    setQuizSubmitted(false);
    setQuizScoreView(null);
  };

  const handleSubmitQuiz = async () => {
    if (!user || !activeQuiz) return;
    try {
      setSaving(true);
      const perQuestionMarks = activeQuiz.totalMarks / activeQuiz.questions.length;
      let correctCount = 0;
      activeQuiz.questions.forEach((q, idx) => {
        if (selectedAnswers[idx] === q.correctOption) correctCount++;
      });
      const score = Math.round(correctCount * perQuestionMarks);
      const pct = Math.round((score / activeQuiz.totalMarks) * 100);
      const passed = score >= activeQuiz.passingMarks;

      await submitQuizAttempt({
        quizId: activeQuiz.id,
        studentId: selectedStudent?.id || user.uid,
        studentUid: user.uid,
        studentName: selectedStudent?.name || user.name,
        studentEmail: user.email,
        parentEmail: selectedStudent?.parentEmail || '',
        score,
        totalMarks: activeQuiz.totalMarks,
        percentage: pct,
        passed,
        selectedAnswers,
      });

      setQuizSubmitted(true);
      setQuizScoreView({ score, total: activeQuiz.totalMarks, pct, passed });
      setNotifyMessage({ type: 'success', text: `Test submitted! Score: ${score}/${activeQuiz.totalMarks}` });
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error submitting quiz' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDoubt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !doubtQuestion.trim()) return;
    try {
      setSaving(true);
      await createStudentDoubt({
        studentId: selectedStudent?.id || user.studentId || user.uid,
        studentUid: user.uid,
        studentName: selectedStudent?.name || user.name,
        studentEmail: user.email,
        classId: selectedStudent?.classId || selectedClassId,
        subject: doubtSubject,
        question: doubtQuestion,
      });
      setDoubtQuestion('');
      setNotifyMessage({ type: 'success', text: 'Doubt submitted to faculty desk!' });
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to submit doubt' });
    } finally {
      setSaving(false);
    }
  };

  const handleReplyDoubt = async (doubtId: string) => {
    if (!user) return;
    const text = (doubtReplies[doubtId] || '').trim();
    if (!text) return;
    try {
      setSaving(true);
      await replyToStudentDoubt(doubtId, text, user.name);
      setDoubtReplies((prev) => ({ ...prev, [doubtId]: '' }));
      setNotifyMessage({ type: 'success', text: 'Reply posted & doubt marked resolved!' });
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to reply to doubt' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDoubt = async (doubtId: string) => {
    try {
      await deleteStudentDoubt(doubtId);
      setDoubts((prev) => prev.filter((d) => d.id !== doubtId));
      setNotifyMessage({ type: 'info', text: 'Doubt entry deleted' });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to delete doubt' });
    }
  };

  const filteredMaterials = materials.filter((m) => {
    if (resourceFilter !== 'all' && m.resourceType !== resourceFilter) return false;
    if (user?.role === 'admin') {
      if (m.classId !== selectedClassId && selectedClassId !== 'all') return false;
    } else if (selectedStudent?.classId && m.classId !== selectedStudent.classId) {
      return false;
    }
    if (materialSearch.trim()) {
      const q = materialSearch.toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        (m.chapter || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredQuizzes = quizzes.filter((q) => {
    if (user?.role === 'admin') return q.classId === selectedClassId || selectedClassId === 'all';
    if (selectedStudent?.classId) return q.classId === selectedStudent.classId;
    return true;
  });

  const filteredResults = results.filter((r) =>
    user?.role === 'admin' && selectedStudent ? r.studentId === selectedStudent.id : true
  );

  const quizAttempts = filteredQuizzes.map((q) => q.myAttempt).filter(Boolean);
  const avgQuizPct =
    quizAttempts.length > 0
      ? Math.round(quizAttempts.reduce((acc, a) => acc + (a?.percentage || 0), 0) / quizAttempts.length)
      : 0;
  const avgExamPct =
    filteredResults.length > 0
      ? Math.round(filteredResults.reduce((acc, r) => acc + (r.percentage || 0), 0) / filteredResults.length)
      : 0;
  const openDoubtCount = doubts.filter((d) => d.status === 'Open').length;

  return (
    <div className="space-y-6">
      {/* Admin Switcher Bar */}
      {user?.role === 'admin' && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-bold text-slate-500 uppercase">Admin Portal Controls:</span>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
            >
              {settings.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            {students.length > 0 && (
              <select
                value={selectedStudent?.id || ''}
                onChange={(e) => {
                  const found = students.find((s) => s.id === e.target.value) || null;
                  setSelectedStudentId(found?.id || '');
                  setSelectedStudent(found);
                  if (found) setSelectedClassId(found.classId);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                ))}
              </select>
            )}
          </div>
          <span className="text-[11px] font-semibold text-orange-600">Manage study content, quizzes, timetable & results</span>
        </div>
      )}

      {/* Student Profile Hero */}
      {selectedStudent ? (
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-950 rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              {selectedStudent.photoUrl ? (
                <img
                  src={selectedStudent.photoUrl}
                  alt={selectedStudent.name}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-orange-500 shadow-xl shrink-0"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-orange-600 text-white font-black text-2xl flex items-center justify-center border-2 border-orange-400 shrink-0">
                  {selectedStudent.name.charAt(0)}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30 font-mono">
                    {selectedStudent.id}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Roll: {selectedStudent.rollNumber}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                    Attendance: {attendancePct}%
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-white">{selectedStudent.name}</h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  {selectedStudent.className} • {selectedStudent.batchName}
                </p>
              </div>
            </div>

            <button
              onClick={() => onOpenIdCard(selectedStudent)}
              className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shrink-0"
            >
              <IdCard className="w-4 h-4" />
              <span>{t.digitalIdCard}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
          No student record linked yet. Enroll a student in Student Directory to view personal academic metrics.
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200">
        {[
          { id: 'overview', label: 'Academic Overview', icon: Sparkles },
          { id: 'timetable', label: t.myTimetable, icon: Calendar },
          { id: 'materials', label: 'Notes & Resources', icon: FileText },
          { id: 'quizzes', label: t.onlineQuizzes, icon: HelpCircle },
          { id: 'results', label: t.myExamResults, icon: Award },
          { id: 'doubts', label: `Doubt Q&A (${openDoubtCount})`, icon: MessageSquare },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${
                activeSubTab === tab.id
                  ? 'bg-orange-600 text-white shadow-md'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {activeSubTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase">Attendance Health</span>
                <span className="text-xs font-black text-emerald-600">{attendancePct}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden mb-2">
                <div className="bg-emerald-500 h-2 rounded-full" style={{ width: `${attendancePct}%` }} />
              </div>
              <p className="text-[11px] text-slate-500">Minimum 75% attendance required for board eligibility.</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase">Performance Analytics</span>
                <TrendingUp className="w-4 h-4 text-orange-600" />
              </div>
              <p className="text-xl font-black text-slate-900">
                {filteredResults.length > 0 ? `${avgExamPct}%` : `${avgQuizPct}%`}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Quiz Avg: <strong>{avgQuizPct}%</strong> ({quizAttempts.length} taken) • Studied:{' '}
                <strong>{studiedMaterialIds.length}</strong> note(s)
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase">Online Tests & Quizzes</span>
                <span className="text-xs font-bold text-orange-600">{filteredQuizzes.length} Available</span>
              </div>
              <p className="text-xs text-slate-600 mb-3">Practice timed quizzes with instant automated grading.</p>
              <button
                onClick={() => setActiveSubTab('quizzes')}
                className="text-xs font-bold text-orange-600 hover:underline flex items-center gap-1"
              >
                Open Quizzes <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase">Homework & Doubts</span>
                <span className="text-xs font-bold text-blue-600">{openDoubtCount} Open Doubts</span>
              </div>
              <p className="text-xs text-slate-600 mb-3">Submit homework or ask faculty questions directly.</p>
              <div className="flex items-center gap-3">
                <button
                  onClick={onNavigateToHomework}
                  className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                >
                  Homework <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setActiveSubTab('doubts')}
                  className="text-xs font-bold text-orange-600 hover:underline flex items-center gap-1"
                >
                  Ask Doubt <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TIMETABLE */}
      {activeSubTab === 'timetable' && (
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">{t.myTimetable}</h3>
              <p className="text-xs text-slate-500">Weekly schedule persisted in Firestore</p>
            </div>
            {user?.role === 'admin' && (
              <button
                onClick={() => handleSaveTimetable(timetable)}
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save Timetable
              </button>
            )}
          </div>

          {user?.role === 'admin' && (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <select
                value={newSlot.day}
                onChange={(e) => setNewSlot({ ...newSlot, day: e.target.value as TimetableSlot['day'] })}
                className="px-2 py-1.5 rounded border border-slate-300 bg-white"
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Time"
                value={newSlot.time}
                onChange={(e) => setNewSlot({ ...newSlot, time: e.target.value })}
                className="px-2 py-1.5 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Subject"
                value={newSlot.subject}
                onChange={(e) => setNewSlot({ ...newSlot, subject: e.target.value })}
                className="px-2 py-1.5 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Teacher"
                value={newSlot.teacher}
                onChange={(e) => setNewSlot({ ...newSlot, teacher: e.target.value })}
                className="px-2 py-1.5 rounded border border-slate-300"
              />
              <input
                type="text"
                placeholder="Room"
                value={newSlot.room}
                onChange={(e) => setNewSlot({ ...newSlot, room: e.target.value })}
                className="px-2 py-1.5 rounded border border-slate-300"
              />
              <button
                type="button"
                onClick={() => handleSaveTimetable([...timetable, newSlot])}
                className="px-3 py-1.5 rounded bg-slate-900 text-white font-bold"
              >
                + Add Slot
              </button>
            </div>
          )}

          {timetable.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No timetable slots configured for this class yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px]">
                  <tr>
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Subject</th>
                    <th className="py-3 px-4">Faculty</th>
                    <th className="py-3 px-4">Room</th>
                    {user?.role === 'admin' && <th className="py-3 px-4 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {timetable.map((slot, idx) => (
                    <tr key={idx}>
                      <td className="py-3 px-4 font-bold">{slot.day}</td>
                      <td className="py-3 px-4 text-orange-600 font-mono font-semibold">{slot.time}</td>
                      <td className="py-3 px-4 font-semibold">{slot.subject}</td>
                      <td className="py-3 px-4 text-slate-600">{slot.teacher}</td>
                      <td className="py-3 px-4"><span className="px-2 py-0.5 rounded bg-slate-100 font-mono">{slot.room}</span></td>
                      {user?.role === 'admin' && (
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleSaveTimetable(timetable.filter((_, i) => i !== idx))}
                            className="p-1 text-red-500 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STUDY MATERIALS, CLASSWORK & RESOURCES */}
      {activeSubTab === 'materials' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">PDF Notes, Classwork & Learning Resources</h3>
                <p className="text-xs text-slate-500">
                  Studied {studiedMaterialIds.length} of {filteredMaterials.length} visible resource(s)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'PDF Notes', 'Classwork', 'Learning Resource'] as const).map((rt) => (
                  <button
                    key={rt}
                    onClick={() => setResourceFilter(rt)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      resourceFilter === rt ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {rt === 'all' ? 'All' : rt}
                  </button>
                ))}
                {user?.role === 'admin' && (
                  <button
                    onClick={() => setShowMaterialModal(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Upload Resource
                  </button>
                )}
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={materialSearch}
                onChange={(e) => setMaterialSearch(e.target.value)}
                placeholder="Search notes by title, subject, or chapter..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              No study materials or classwork matched your filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMaterials.map((mat) => {
                const isStudied = studiedMaterialIds.includes(mat.id);
                return (
                  <div
                    key={mat.id}
                    className={`bg-white rounded-2xl p-5 shadow-sm border flex flex-col justify-between ${
                      isStudied ? 'border-emerald-200 bg-emerald-50/20' : 'border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 uppercase">
                            {mat.subject}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                            {mat.resourceType}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleStudiedMaterial(mat.id)}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 border ${
                            isStudied
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {isStudied ? 'Studied' : 'Mark Studied'}
                        </button>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{mat.title}</h4>
                      <p className="text-[11px] font-semibold text-orange-600 mt-0.5">
                        {mat.chapter} • {mat.fileSize}
                      </p>
                      <p className="text-xs text-slate-600 mt-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {mat.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">Uploaded: {mat.uploadedAt}</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            triggerFileDownload(
                              mat.fileName || `${mat.title}.txt`,
                              mat.downloadDataUrl || '',
                              `${mat.title}\nSubject: ${mat.subject}\nChapter: ${mat.chapter}\n\n${mat.description}`
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                        {user?.role === 'admin' && (
                          <button
                            onClick={async () => {
                              await deleteStudyMaterial(mat.id);
                              setNotifyMessage({ type: 'success', text: 'Material deleted' });
                              loadData();
                            }}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ONLINE QUIZZES */}
      {activeSubTab === 'quizzes' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">{t.onlineQuizzes}</h3>
              <p className="text-xs text-slate-500">Timed multiple-choice tests stored in Cloud Firestore</p>
            </div>
            {user?.role === 'admin' && (
              <button
                onClick={() => setShowQuizModal(true)}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" /> Create Quiz
              </button>
            )}
          </div>

          {filteredQuizzes.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              No online quizzes published yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredQuizzes.map((quiz) => (
                <div key={quiz.id} className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 uppercase">
                        {quiz.subject}
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-orange-500" />
                        {quiz.durationMinutes} mins • {quiz.questions.length} MCQs
                      </span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-slate-900">{quiz.title}</h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Total Marks: {quiz.totalMarks} • Passing: {quiz.passingMarks}
                    </p>
                    {quiz.myAttempt && (
                      <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                        <span>
                          Score: <strong>{quiz.myAttempt.score}/{quiz.myAttempt.totalMarks}</strong> ({quiz.myAttempt.percentage}%)
                        </span>
                        <span className={`px-2 py-0.5 rounded font-bold ${quiz.myAttempt.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {quiz.myAttempt.passed ? 'Passed' : 'Needs Practice'}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] text-slate-400">{quiz.className}</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => startQuiz(quiz)}
                        className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        <span>{quiz.myAttempt ? 'Retake Test' : t.startQuiz}</span>
                      </button>
                      {user?.role === 'admin' && (
                        <button
                          onClick={async () => {
                            await deleteQuiz(quiz.id);
                            setNotifyMessage({ type: 'success', text: 'Quiz deleted' });
                            loadData();
                          }}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* EXAMINATION RESULTS */}
      {activeSubTab === 'results' && (
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">{t.myExamResults}</h3>
              <p className="text-xs text-slate-500">Official term marksheets and rank cards</p>
            </div>
            {user?.role === 'admin' && (
              <button
                onClick={() => setShowResultModal(true)}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <PlusCircle className="w-4 h-4" /> Publish Result
              </button>
            )}
          </div>

          {filteredResults.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-xs text-slate-400">
              No examination results published yet.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredResults.map((res) => (
                <div key={res.id} className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                    <div>
                      <span className="text-[10px] font-black uppercase text-orange-600 bg-orange-50 px-2 py-0.5 rounded">
                        Official Marksheet
                      </span>
                      <h4 className="text-base font-bold text-slate-900 mt-1">{res.examName}</h4>
                      <p className="text-xs text-slate-400">
                        {res.studentName} ({res.studentId}) • {res.className} • {res.date}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-xl font-black text-slate-900">{res.percentage}%</span>
                        <span className="text-xs font-bold text-emerald-600 block">
                          Grade {res.grade} • Rank #{res.rank}
                        </span>
                      </div>
                      <button
                        onClick={() => setSelectedExamResult(res)}
                        className="px-3.5 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold flex items-center gap-1.5"
                      >
                        <Printer className="w-4 h-4" /> {t.printReportCard}
                      </button>
                      {user?.role === 'admin' && (
                        <button
                          onClick={async () => {
                            await deleteExamResult(res.id);
                            setNotifyMessage({ type: 'success', text: 'Result deleted' });
                            loadData();
                          }}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACADEMIC DOUBT & FACULTY Q&A DESK */}
      {activeSubTab === 'doubts' && (
        <div className="space-y-4">
          {user?.role !== 'admin' && (
            <form
              onSubmit={handleSubmitDoubt}
              className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-3 text-xs"
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">Ask an Academic Doubt</h3>
                <p className="text-xs text-slate-500">
                  Post subject questions directly to institute faculty and receive answers in Firestore
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={doubtSubject}
                  onChange={(e) => setDoubtSubject(e.target.value)}
                  placeholder="Subject (e.g. Physics)"
                  className="px-3 py-2 rounded-lg border border-slate-300 font-semibold"
                />
                <input
                  type="text"
                  required
                  value={doubtQuestion}
                  onChange={(e) => setDoubtQuestion(e.target.value)}
                  placeholder="Describe your question or chapter topic..."
                  className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" /> Submit Doubt
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Doubt & Faculty Q&A Thread</h3>
              <span className="text-xs text-slate-400">{doubts.length} Total</span>
            </div>
            {doubts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No academic doubts posted yet.</p>
            ) : (
              <div className="space-y-3">
                {doubts.map((d) => (
                  <div key={d.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-bold text-[10px]">
                          {d.subject}
                        </span>
                        <span className="font-bold text-slate-800">{d.studentName}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            d.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {d.status}
                        </span>
                      </div>
                      {(user?.role === 'admin' || d.studentUid === user?.uid) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDoubt(d.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Delete Doubt"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-slate-900 font-medium">{d.question}</p>
                    {d.reply ? (
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                          Faculty Reply ({d.repliedBy || 'Faculty'}):
                        </span>
                        <p className="mt-0.5">{d.reply}</p>
                      </div>
                    ) : user?.role === 'admin' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={doubtReplies[d.id] || ''}
                          onChange={(e) => setDoubtReplies((prev) => ({ ...prev, [d.id]: e.target.value }))}
                          placeholder="Write faculty answer & mark resolved..."
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyDoubt(d.id)}
                          disabled={saving}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                        >
                          Reply & Resolve
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 italic">Awaiting faculty response...</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADMIN UPLOAD STUDY MATERIAL MODAL */}
      {showMaterialModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Upload Notes / Classwork / Resource</h3>
              <button onClick={() => setShowMaterialModal(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleUploadMaterial} className="space-y-3 mt-4 text-xs">
              <input
                type="text"
                required
                placeholder="Resource Title *"
                value={matForm.title}
                onChange={(e) => setMatForm({ ...matForm, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={matForm.subject}
                  onChange={(e) => setMatForm({ ...matForm, subject: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                />
                <select
                  value={matForm.resourceType}
                  onChange={(e) => setMatForm({ ...matForm, resourceType: e.target.value as StudyMaterial['resourceType'] })}
                  className="px-2 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="PDF Notes">PDF Notes</option>
                  <option value="Classwork">Classwork</option>
                  <option value="Learning Resource">Learning Resource</option>
                </select>
                <select
                  value={matForm.classId}
                  onChange={(e) => setMatForm({ ...matForm, classId: e.target.value })}
                  className="px-2 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {settings.classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="Chapter / Topic"
                value={matForm.chapter}
                onChange={(e) => setMatForm({ ...matForm, chapter: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <textarea
                rows={3}
                placeholder="Description or classwork notes..."
                value={matForm.description}
                onChange={(e) => setMatForm({ ...matForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 cursor-pointer font-semibold">
                <Upload className="w-4 h-4 text-orange-600" />
                <span>{matForm.fileName || 'Attach File (max 340KB)'}</span>
                <input
                  type="file"
                  accept=".pdf,image/*,.doc,.docx,.txt"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const url = await readFileAsDataUrl(file, 350000);
                      setMatForm((p) => ({
                        ...p,
                        fileName: file.name,
                        fileSize: `${Math.max(1, Math.round(file.size / 1024))} KB`,
                        downloadDataUrl: url,
                      }));
                    } catch (err: any) {
                      setNotifyMessage({ type: 'error', text: err.message });
                    }
                  }}
                  className="hidden"
                />
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowMaterialModal(false)} className="px-3 py-2 rounded-lg border border-slate-300">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold">
                  {saving ? 'Uploading...' : 'Publish Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN CREATE QUIZ MODAL */}
      {showQuizModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Create Online MCQ Quiz</h3>
              <button onClick={() => setShowQuizModal(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleCreateQuiz} className="space-y-3 mt-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Quiz Title *"
                  value={quizForm.title}
                  onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  required
                  placeholder="Subject *"
                  value={quizForm.subject}
                  onChange={(e) => setQuizForm({ ...quizForm, subject: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                />
                <select
                  value={quizForm.classId}
                  onChange={(e) => setQuizForm({ ...quizForm, classId: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {settings.classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    placeholder="Mins"
                    value={quizForm.durationMinutes}
                    onChange={(e) => setQuizForm({ ...quizForm, durationMinutes: Number(e.target.value) })}
                    className="px-2 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Pass Marks"
                    value={quizForm.passingMarks}
                    onChange={(e) => setQuizForm({ ...quizForm, passingMarks: Number(e.target.value) })}
                    className="px-2 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {quizForm.questions.map((q, qIdx) => (
                <div key={qIdx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <p className="font-bold">Question {qIdx + 1} (5 marks)</p>
                  <input
                    type="text"
                    required
                    placeholder="Question text"
                    value={q.question}
                    onChange={(e) => {
                      const next = [...quizForm.questions];
                      next[qIdx].question = e.target.value;
                      setQuizForm({ ...quizForm, questions: next });
                    }}
                    className="w-full px-3 py-1.5 rounded border border-slate-300"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {q.options.map((opt, oIdx) => (
                      <input
                        key={oIdx}
                        type="text"
                        required
                        placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                        value={opt}
                        onChange={(e) => {
                          const next = [...quizForm.questions];
                          next[qIdx].options[oIdx] = e.target.value;
                          setQuizForm({ ...quizForm, questions: next });
                        }}
                        className="px-2 py-1.5 rounded border border-slate-300"
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={q.correctOption}
                      onChange={(e) => {
                        const next = [...quizForm.questions];
                        next[qIdx].correctOption = Number(e.target.value);
                        setQuizForm({ ...quizForm, questions: next });
                      }}
                      className="px-2 py-1.5 rounded border border-slate-300 bg-white"
                    >
                      <option value={0}>Correct: Option A</option>
                      <option value={1}>Correct: Option B</option>
                      <option value={2}>Correct: Option C</option>
                      <option value={3}>Correct: Option D</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Solution explanation"
                      value={q.explanation}
                      onChange={(e) => {
                        const next = [...quizForm.questions];
                        next[qIdx].explanation = e.target.value;
                        setQuizForm({ ...quizForm, questions: next });
                      }}
                      className="px-2 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setQuizForm({
                    ...quizForm,
                    questions: [
                      ...quizForm.questions,
                      { id: quizForm.questions.length + 1, question: '', options: ['', '', '', ''], correctOption: 0, explanation: '' },
                    ],
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-slate-100 font-bold text-slate-700"
              >
                + Add Question
              </button>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowQuizModal(false)} className="px-3 py-2 rounded-lg border border-slate-300">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold">
                  {saving ? 'Saving...' : 'Publish Quiz'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADMIN PUBLISH EXAM RESULT MODAL */}
      {showResultModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Publish Examination Result</h3>
              <button onClick={() => setShowResultModal(false)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handlePublishResult} className="space-y-3 mt-4 text-xs">
              <select
                required
                value={resultForm.studentId}
                onChange={(e) => setResultForm({ ...resultForm, studentId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
              >
                <option value="">-- Select Student --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Exam Name *"
                  value={resultForm.examName}
                  onChange={(e) => setResultForm({ ...resultForm, examName: e.target.value })}
                  className="col-span-2 px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Rank"
                  value={resultForm.rank}
                  onChange={(e) => setResultForm({ ...resultForm, rank: Number(e.target.value) })}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              {resultForm.subjects.map((sub, idx) => (
                <div key={idx} className="grid grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Subject"
                    value={sub.subject}
                    onChange={(e) => {
                      const next = [...resultForm.subjects];
                      next[idx].subject = e.target.value;
                      setResultForm({ ...resultForm, subjects: next });
                    }}
                    className="col-span-2 px-2 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Max"
                    value={sub.maxMarks}
                    onChange={(e) => {
                      const next = [...resultForm.subjects];
                      next[idx].maxMarks = Number(e.target.value);
                      setResultForm({ ...resultForm, subjects: next });
                    }}
                    className="px-2 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Obtained"
                    value={sub.obtainedMarks}
                    onChange={(e) => {
                      const next = [...resultForm.subjects];
                      next[idx].obtainedMarks = Number(e.target.value);
                      const p = next[idx].maxMarks > 0 ? (next[idx].obtainedMarks / next[idx].maxMarks) * 100 : 0;
                      next[idx].grade = p >= 90 ? 'A+' : p >= 80 ? 'A' : p >= 70 ? 'B+' : p >= 60 ? 'B' : 'C';
                      setResultForm({ ...resultForm, subjects: next });
                    }}
                    className="px-2 py-1.5 rounded border border-slate-300 font-bold"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setResultForm({
                    ...resultForm,
                    subjects: [...resultForm.subjects, { subject: 'Physics', maxMarks: 100, obtainedMarks: 80, grade: 'A' }],
                  })
                }
                className="px-3 py-1 rounded bg-slate-100 font-bold"
              >
                + Add Subject
              </button>
              <input
                type="text"
                placeholder="Teacher Remarks"
                value={resultForm.remarks}
                onChange={(e) => setResultForm({ ...resultForm, remarks: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setShowResultModal(false)} className="px-3 py-2 rounded-lg border border-slate-300">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold">
                  {saving ? 'Publishing...' : 'Publish Result'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUIZ PLAYER MODAL */}
      {activeQuiz && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-200 my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold uppercase text-orange-600 bg-orange-50 px-2 py-0.5 rounded">{activeQuiz.subject}</span>
                <h3 className="text-base font-bold text-slate-900 mt-1">{activeQuiz.title}</h3>
              </div>
              <button onClick={() => setActiveQuiz(null)} className="px-3 py-1 rounded-lg border border-slate-200 text-xs font-semibold">Exit</button>
            </div>

            {!quizSubmitted ? (
              <div className="mt-4 space-y-4">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Question {currentQuestionIndex + 1} of {activeQuiz.questions.length}</span>
                  <span className="font-mono font-bold text-orange-600">{activeQuiz.durationMinutes} mins</span>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 font-bold text-slate-900">
                  {activeQuiz.questions[currentQuestionIndex].question}
                </div>
                <div className="space-y-2">
                  {activeQuiz.questions[currentQuestionIndex].options.map((opt, optIdx) => {
                    const isSel = selectedAnswers[currentQuestionIndex] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => {
                          const next = [...selectedAnswers];
                          next[currentQuestionIndex] = optIdx;
                          setSelectedAnswers(next);
                        }}
                        className={`w-full text-left p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-3 ${
                          isSel ? 'bg-orange-50 border-orange-500 text-orange-950' : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${isSel ? 'bg-orange-600 text-white' : 'bg-slate-100'}`}>
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-between pt-4 border-t border-slate-100">
                  <button
                    disabled={currentQuestionIndex === 0}
                    onClick={() => setCurrentQuestionIndex((p) => p - 1)}
                    className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-bold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  {currentQuestionIndex < activeQuiz.questions.length - 1 ? (
                    <button
                      onClick={() => setCurrentQuestionIndex((p) => p + 1)}
                      className="px-5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold"
                    >
                      Next
                    </button>
                  ) : (
                    <button
                      disabled={saving}
                      onClick={handleSubmitQuiz}
                      className="px-6 py-2 rounded-lg bg-orange-600 text-white text-xs font-bold"
                    >
                      {saving ? 'Grading...' : t.submitQuiz}
                    </button>
                  )}
                </div>
              </div>
            ) : quizScoreView && (
              <div className="mt-4 space-y-4">
                <div className={`p-5 rounded-2xl text-center border ${quizScoreView.passed ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
                  <span className="text-3xl font-black block">{quizScoreView.score} / {quizScoreView.total}</span>
                  <p className="text-sm font-bold mt-1">{quizScoreView.passed ? 'Congratulations! Passed' : 'Keep Practicing'}</p>
                  <p className="text-xs text-slate-600">{quizScoreView.pct}%</p>
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {activeQuiz.questions.map((q, idx) => {
                    const correct = selectedAnswers[idx] === q.correctOption;
                    return (
                      <div key={idx} className={`p-3 rounded-xl border text-xs ${correct ? 'bg-emerald-50/50 border-emerald-200' : 'bg-red-50/50 border-red-200'}`}>
                        <p className="font-bold">Q{idx + 1}: {q.question}</p>
                        <p className={correct ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                          Correct Answer: {q.options[q.correctOption]}
                        </p>
                        {q.explanation && <p className="text-[11px] text-slate-600 mt-1">{q.explanation}</p>}
                      </div>
                    );
                  })}
                </div>
                <div className="text-right">
                  <button onClick={() => setActiveQuiz(null)} className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold">Done</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PRINTABLE MARKSHEET MODAL */}
      {selectedExamResult && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 my-8">
            <div className="no-print flex justify-between items-center pb-4 mb-4 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-500 uppercase">Official Marksheet</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Marksheet
                </button>
                <button onClick={() => setSelectedExamResult(null)} className="p-1 text-slate-400"><X className="w-5 h-5" /></button>
              </div>
            </div>

            <div className="printable-area border-2 border-slate-800 rounded-xl p-6 bg-white text-slate-900">
              <div className="text-center border-b-2 border-slate-800 pb-4">
                <h1 className="text-xl font-black font-serif">{settings?.name || 'EXPERT EDUCATION POINT'}</h1>
                <p className="text-xs font-bold text-orange-600">ACADEMIC REPORT CARD • {settings?.currentSession}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 py-4 border-b border-slate-200 text-xs">
                <div>
                  <p>Candidate: <strong>{selectedExamResult.studentName}</strong></p>
                  <p>Student ID: <strong className="font-mono">{selectedExamResult.studentId}</strong></p>
                </div>
                <div className="text-right">
                  <p>Roll No: <strong>{selectedExamResult.rollNumber}</strong></p>
                  <p>Exam: <strong>{selectedExamResult.examName}</strong></p>
                </div>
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
                  {selectedExamResult.subjects.map((sub, idx) => (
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
                    <td className="py-2">Grand Total ({selectedExamResult.percentage}%)</td>
                    <td className="py-2 text-center">{selectedExamResult.totalMaxMarks}</td>
                    <td className="py-2 text-center text-orange-600">{selectedExamResult.totalObtainedMarks}</td>
                    <td className="py-2 text-center text-emerald-800">{selectedExamResult.grade}</td>
                  </tr>
                </tfoot>
              </table>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                <p><strong>Class Rank:</strong> #{selectedExamResult.rank} • <strong>Remarks:</strong> &quot;{selectedExamResult.remarks}&quot;</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
