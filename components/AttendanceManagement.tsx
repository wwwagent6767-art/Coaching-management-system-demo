'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { Student, AttendanceRecord } from '@/lib/types';
import {
  listStudents,
  listAttendance,
  saveAttendanceBatch,
  markAbsenceNotified,
  createNotification,
  triggerFileDownload,
} from '@/lib/firestore-service';
import {
  CalendarCheck,
  Calendar,
  CheckCircle2,
  XCircle,
  Send,
  Save,
  Users,
  History,
  X,
  BarChart3,
  Download,
  Printer,
  AlertTriangle,
  Coffee,
} from 'lucide-react';

export const AttendanceManagement: React.FC = () => {
  const { t, user, settings, setNotifyMessage } = useApp();

  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [classFilter, setClassFilter] = useState('all');
  const [viewMode, setViewMode] = useState<'register' | 'reports'>('register');
  const [reportPeriod, setReportPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [reportMonth, setReportMonth] = useState<string>(new Date().toISOString().slice(0, 7));

  const [students, setStudents] = useState<Student[]>([]);
  const [allRecords, setAllRecords] = useState<AttendanceRecord[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, { status: AttendanceRecord['status']; remarks: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [historyStudent, setHistoryStudent] = useState<Student | null>(null);

  const classes = settings.classes || [];

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const [stuList, attList] = await Promise.all([
        listStudents(user.role, user.email),
        listAttendance(user.role, user.email),
      ]);

      const safeStuList = stuList || [];
      const safeAttList = attList || [];
      setStudents(safeStuList);
      setAllRecords(safeAttList);

      const map: Record<string, { status: AttendanceRecord['status']; remarks: string }> = {};
      safeStuList.forEach((s) => {
        const found = safeAttList.find((r) => r.studentId === s.id && r.date === date);
        map[s.id] = found
          ? { status: found.status, remarks: found.remarks || '' }
          : { status: 'Present', remarks: '' };
      });
      setAttendanceMap(map);
    } catch (err) {
      console.error('Failed to load attendance:', err);
      setNotifyMessage({ type: 'error', text: 'Failed to load attendance records' });
    } finally {
      setLoading(false);
    }
  }, [user, date, setNotifyMessage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredStudents = students.filter((s) => (classFilter === 'all' ? true : s.classId === classFilter));

  const presentCount = filteredStudents.filter((s) => attendanceMap[s.id]?.status === 'Present').length;
  const absentCount = filteredStudents.filter((s) => attendanceMap[s.id]?.status === 'Absent').length;
  const lateCount = filteredStudents.filter((s) => attendanceMap[s.id]?.status === 'Late').length;
  const excusedCount = filteredStudents.filter((s) => attendanceMap[s.id]?.status === 'Excused').length;
  const turnoutPct =
    filteredStudents.length > 0
      ? Math.round(((presentCount + lateCount) / filteredStudents.length) * 100)
      : 0;

  const handleStatusChange = (studentId: string, status: AttendanceRecord['status']) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] || { remarks: '' }), status },
    }));
  };

  const handleRemarksChange = (studentId: string, remarks: string) => {
    setAttendanceMap((prev) => ({
      ...prev,
      [studentId]: { ...(prev[studentId] || { status: 'Present' }), remarks },
    }));
  };

  const handleMarkAllPresent = () => {
    setAttendanceMap((prev) => {
      const next = { ...prev };
      filteredStudents.forEach((s) => {
        next[s.id] = { status: 'Present', remarks: prev[s.id]?.remarks || '' };
      });
      return next;
    });
    setNotifyMessage({ type: 'info', text: 'Marked all visible students Present. Click Save Register to persist.' });
  };

  const handleMarkAllExcused = () => {
    setAttendanceMap((prev) => {
      const next = { ...prev };
      filteredStudents.forEach((s) => {
        next[s.id] = { status: 'Excused', remarks: prev[s.id]?.remarks || 'Institute Holiday / Excused' };
      });
      return next;
    });
    setNotifyMessage({ type: 'info', text: 'Marked all visible students Excused (Holiday). Click Save Register to persist.' });
  };

  const handleAlertLowAttendanceParent = async (row: {
    student: Student;
    pct: number;
    total: number;
    absent: number;
  }) => {
    try {
      await createNotification({
        recipientRole: 'parents',
        recipientEmail: row.student.parentEmail || '',
        title: `Low Attendance Warning: ${row.student.name}`,
        message: `${row.student.name}'s attendance is ${row.pct}% (${row.absent} absence(s) out of ${row.total} recorded sessions). Please ensure regular batch attendance.`,
        type: 'attendance',
      });
      setNotifyMessage({ type: 'success', text: `Low-attendance warning sent to ${row.student.name}'s parent!` });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to send low-attendance alert' });
    }
  };

  const handleSaveAttendance = async () => {
    if (!user || filteredStudents.length === 0) return;
    try {
      setSaving(true);
      const entries = filteredStudents.map((s) => ({
        student: s,
        status: attendanceMap[s.id]?.status || 'Present',
        remarks: attendanceMap[s.id]?.remarks || '',
      }));
      await saveAttendanceBatch(date, entries, user.name);
      setNotifyMessage({ type: 'success', text: `Attendance for ${date} saved to Firestore!` });
      await loadData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error saving attendance' });
    } finally {
      setSaving(false);
    }
  };

  const handleNotifyParents = async () => {
    const absentsToday = allRecords.filter(
      (r) =>
        r.date === date &&
        r.status === 'Absent' &&
        (classFilter === 'all' || r.classId === classFilter)
    );
    if (absentsToday.length === 0) {
      setNotifyMessage({
        type: 'info',
        text: 'Save absent markings first before notifying parents.',
      });
      return;
    }
    try {
      await Promise.all(absentsToday.map((rec) => markAbsenceNotified(rec)));
      setNotifyMessage({ type: 'success', text: `${t.absenceAlertSent} (${absentsToday.length})` });
      await loadData();
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to dispatch absence notifications' });
    }
  };

  // Weekly & Monthly report computation
  const reportRows = React.useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const weekStartStr = cutoff.toISOString().slice(0, 10);

    return filteredStudents.map((stu) => {
      const stuLogs = allRecords.filter((r) => {
        if (r.studentId !== stu.id) return false;
        if (reportPeriod === 'weekly') return r.date >= weekStartStr;
        return r.date.startsWith(reportMonth);
      });
      const total = stuLogs.length;
      const present = stuLogs.filter((r) => r.status === 'Present' || r.status === 'Late').length;
      const absent = stuLogs.filter((r) => r.status === 'Absent').length;
      const excused = stuLogs.filter((r) => r.status === 'Excused').length;
      const pct = total > 0 ? Math.round((present / total) * 100) : 0;
      return { student: stu, total, present, absent, excused, pct };
    });
  }, [filteredStudents, allRecords, reportPeriod, reportMonth]);

  const handleExportReport = () => {
    const header = 'Student ID,Student Name,Class,Total Sessions,Present,Absent,Excused,Attendance %\n';
    const lines = reportRows
      .map(
        (r) =>
          `${r.student.id},"${r.student.name}","${r.student.className}",${r.total},${r.present},${r.absent},${r.excused},${r.pct}%`
      )
      .join('\n');
    const name = reportPeriod === 'weekly' ? `attendance_weekly_${date}.csv` : `attendance_${reportMonth}.csv`;
    triggerFileDownload(name, '', header + lines);
  };

  const historyLogs = historyStudent
    ? allRecords
        .filter((r) => r.studentId === historyStudent.id)
        .sort((a, b) => b.date.localeCompare(a.date))
    : [];
  const histPresent = historyLogs.filter((r) => r.status === 'Present' || r.status === 'Late').length;
  const histPct = historyLogs.length > 0 ? Math.round((histPresent / historyLogs.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>{t.attendanceRegister}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              {turnoutPct}% Turnout
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mark daily attendance, generate weekly/monthly percentage reports, and alert absent parents
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex rounded-xl border border-slate-200 overflow-hidden text-xs">
            <button
              onClick={() => setViewMode('register')}
              className={`px-3 py-2 font-bold ${viewMode === 'register' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              Daily Register
            </button>
            <button
              onClick={() => setViewMode('reports')}
              className={`px-3 py-2 font-bold flex items-center gap-1 ${viewMode === 'reports' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Weekly / Monthly Reports
            </button>
          </div>

          {user?.role === 'admin' && viewMode === 'register' && (
            <>
              {absentCount > 0 && (
                <button
                  onClick={handleNotifyParents}
                  className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.notifyAbsentParents}</span>
                </button>
              )}

              <button
                onClick={handleSaveAttendance}
                disabled={saving || filteredStudents.length === 0}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : t.saveAttendance}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        {viewMode === 'register' ? (
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-orange-600 shrink-0" />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full py-1.5 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 font-bold text-slate-800"
            />
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <select
              value={reportPeriod}
              onChange={(e) => setReportPeriod(e.target.value as 'weekly' | 'monthly')}
              className="py-2 px-3 text-xs rounded-lg border border-slate-200 bg-white font-bold"
            >
              <option value="weekly">Weekly Report (Last 7 Days)</option>
              <option value="monthly">Monthly Report</option>
            </select>
            {reportPeriod === 'monthly' && (
              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="py-1.5 px-2 text-xs rounded-lg border border-slate-200 font-bold"
              />
            )}
          </div>
        )}

        <div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full py-2 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 bg-white"
          >
            <option value="all">{t.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div className="no-print flex flex-wrap justify-end gap-2">
          {viewMode === 'register' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Sheet</span>
            </button>
          )}
          {viewMode === 'register' && user?.role === 'admin' ? (
            <>
              <button
                type="button"
                onClick={handleMarkAllExcused}
                className="px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>Mark Holiday</span>
              </button>
              <button
                onClick={handleMarkAllPresent}
                className="px-4 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.markAllPresent}</span>
              </button>
            </>
          ) : viewMode === 'reports' ? (
            <button
              onClick={handleExportReport}
              className="w-full sm:w-auto px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4 text-orange-400" />
              <span>Export CSV Report</span>
            </button>
          ) : null}
        </div>
      </div>

      {viewMode === 'register' ? (
        <>
          {/* Metrics Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase">Total Students</span>
                <p className="text-xl font-black text-slate-900">{filteredStudents.length}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                <Users className="w-4 h-4" />
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase">Present (+Late)</span>
                <p className="text-xl font-black text-emerald-600">{presentCount + lateCount}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase">Absent / Excused</span>
                <p className="text-xl font-black text-red-600">{absentCount} / {excusedCount}</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                <XCircle className="w-4 h-4" />
              </div>
            </div>

            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-slate-400 uppercase">Turnout %</span>
                <p className="text-xl font-black text-orange-600">{turnoutPct}%</p>
              </div>
              <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                <CalendarCheck className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Attendance Register Grid */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px] sm:text-xs">
                  <tr>
                    <th className="py-3.5 px-4">{t.studentName}</th>
                    <th className="py-3.5 px-4">{t.classAndBatch}</th>
                    <th className="py-3.5 px-4">Status on {date}</th>
                    <th className="py-3.5 px-4">Remarks</th>
                    <th className="py-3.5 px-4 text-right">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">{t.loading}</td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-400">
                        No students registered in this class yet.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student) => {
                      const currentStatus = attendanceMap[student.id]?.status || 'Present';
                      const currentRemarks = attendanceMap[student.id]?.remarks || '';
                      return (
                        <tr key={student.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              {student.photoUrl ? (
                                <img
                                  src={student.photoUrl}
                                  alt={student.name}
                                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center shrink-0 text-xs">
                                  {student.name.charAt(0)}
                                </div>
                              )}
                              <div>
                                <p className="font-bold text-slate-900">{student.name}</p>
                                <p className="text-[11px] text-slate-400 font-mono">{student.id} • Roll: {student.rollNumber}</p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-slate-600">
                            <p className="font-medium text-slate-800">{student.className}</p>
                            <p className="text-[10px] text-slate-400 truncate max-w-[180px]">{student.batchName}</p>
                          </td>

                          <td className="py-3.5 px-4">
                            {user?.role === 'admin' ? (
                              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
                                {(['Present', 'Absent', 'Late', 'Excused'] as const).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => handleStatusChange(student.id, st)}
                                    className={`px-2.5 py-1 rounded-md transition-all ${
                                      currentStatus === st
                                        ? st === 'Present'
                                          ? 'bg-emerald-600 text-white font-bold'
                                          : st === 'Absent'
                                          ? 'bg-red-600 text-white font-bold'
                                          : st === 'Late'
                                          ? 'bg-amber-600 text-white font-bold'
                                          : 'bg-blue-600 text-white font-bold'
                                        : 'text-slate-600 hover:bg-slate-200/60'
                                    }`}
                                  >
                                    {st.charAt(0)}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100">
                                {currentStatus}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            {user?.role === 'admin' ? (
                              <input
                                type="text"
                                value={currentRemarks}
                                onChange={(e) => handleRemarksChange(student.id, e.target.value)}
                                placeholder="Optional notes..."
                                className="w-full max-w-xs px-2.5 py-1 text-xs rounded border border-slate-200"
                              />
                            ) : (
                              <span className="text-xs text-slate-500">{currentRemarks || '-'}</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <button
                              onClick={() => setHistoryStudent(student)}
                              className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-bold inline-flex items-center gap-1"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>View Log</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* WEEKLY / MONTHLY ATTENDANCE REPORT TABLE + LOW ATTENDANCE RADAR */
        <div className="space-y-4">
          {user?.role === 'admin' && reportRows.some((r) => r.total > 0 && r.pct < 75) && (
            <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-black text-red-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  Low-Attendance Defaulter Radar (&lt;75%)
                </h3>
                <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-bold">
                  {reportRows.filter((r) => r.total > 0 && r.pct < 75).length} Flagged
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {reportRows
                  .filter((r) => r.total > 0 && r.pct < 75)
                  .sort((a, b) => a.pct - b.pct)
                  .map((r) => (
                    <div
                      key={r.student.id}
                      className="bg-white rounded-xl p-3 border border-red-100 flex items-center justify-between gap-2 shadow-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{r.student.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {r.student.className} • <strong className="text-red-600">{r.pct}%</strong> ({r.absent} absent)
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAlertLowAttendanceParent(r)}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold shrink-0 inline-flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" /> Alert Parent
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px] sm:text-xs">
                  <tr>
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Class</th>
                    <th className="py-3.5 px-4 text-center">Sessions Recorded</th>
                    <th className="py-3.5 px-4 text-center">Present</th>
                    <th className="py-3.5 px-4 text-center">Absent</th>
                    <th className="py-3.5 px-4 text-center">Excused</th>
                    <th className="py-3.5 px-4 text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">No students to report</td>
                    </tr>
                  ) : (
                    reportRows.map((row) => (
                      <tr key={row.student.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {row.student.name}{' '}
                          <span className="font-mono text-xs text-orange-600">({row.student.id})</span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">{row.student.className}</td>
                        <td className="py-3 px-4 text-center font-semibold">{row.total}</td>
                        <td className="py-3 px-4 text-center text-emerald-700 font-bold">{row.present}</td>
                        <td className="py-3 px-4 text-center text-red-600 font-bold">{row.absent}</td>
                        <td className="py-3 px-4 text-center text-blue-600 font-semibold">{row.excused}</td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                              row.pct >= 75
                                ? 'bg-emerald-100 text-emerald-800'
                                : row.total === 0
                                ? 'bg-slate-100 text-slate-500'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {row.total === 0 ? 'N/A' : `${row.pct}%`}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL STUDENT ATTENDANCE HISTORY MODAL */}
      {historyStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{historyStudent.name}</h3>
                <span className="text-xs font-mono font-bold text-orange-600">{historyStudent.id}</span>
              </div>
              <button onClick={() => setHistoryStudent(null)} className="p-1 rounded hover:bg-slate-100 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="my-4 p-4 rounded-xl bg-orange-50/50 border border-orange-100">
              <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                <span className="text-slate-700">Cumulative Attendance Rate</span>
                <span className="text-orange-600 text-sm font-black">{histPct}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
                <div className="bg-orange-600 h-2.5 rounded-full" style={{ width: `${Math.min(100, histPct)}%` }} />
              </div>
              <p className="text-[11px] text-slate-500 mt-2">
                Attended {histPresent} out of {historyLogs.length} recorded instructional sessions.
              </p>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {historyLogs.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No attendance history recorded yet</p>
              ) : (
                historyLogs.map((rec) => (
                  <div key={rec.id} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-800">{rec.date}</span>
                      {rec.remarks && <p className="text-[11px] text-slate-500">{rec.remarks}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      {rec.parentNotified && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                          Parent Notified
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          rec.status === 'Present'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rec.status === 'Absent'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-right">
              <button
                onClick={() => setHistoryStudent(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
