'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import {
  Student,
  FeeRecord,
  AttendanceRecord,
  Announcement,
  ActivityLog,
} from '@/lib/types';
import {
  listStudents,
  listFees,
  listAttendance,
  listAnnouncements,
  getActivityLogs,
  markAbsenceNotified,
  createNotification,
  formatTimestamp,
} from '@/lib/firestore-service';
import {
  Users,
  UserCheck,
  UserX,
  CreditCard,
  AlertCircle,
  TrendingUp,
  UserPlus,
  CalendarCheck,
  Receipt,
  BookOpen,
  Bell,
  IdCard,
  Database,
  ArrowRight,
  Send,
  CheckCircle2,
  Clock,
  Sparkles,
  BarChart3,
  RefreshCw,
} from 'lucide-react';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
  onOpenAddStudent: () => void;
  onOpenRecordFee: () => void;
  onOpenNewAnnouncement: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onNavigate,
  onOpenAddStudent,
  onOpenRecordFee,
  onOpenNewAnnouncement,
}) => {
  const { t, user, settings, setNotifyMessage } = useApp();

  const [students, setStudents] = useState<Student[]>([]);
  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);

  const todayStr = new Date().toISOString().slice(0, 10);

  const loadDashboardData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      setLoading(true);
      const [stuList, feeList, attList, annList, actList] = await Promise.all([
        listStudents('admin', user.email),
        listFees('admin', user.email),
        listAttendance('admin', user.email),
        listAnnouncements('admin'),
        getActivityLogs().catch(() => [] as ActivityLog[]),
      ]);

      setStudents(stuList || []);
      setFees(feeList || []);
      setAttendance(attList || []);
      const safeAnnList = [...(annList || [])];
      safeAnnList.sort((a, b) => (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0));
      setAnnouncements(safeAnnList.slice(0, 4));
      setActivities(actList || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setNotifyMessage({ type: 'error', text: 'Failed to load live Firestore dashboard metrics' });
    } finally {
      setLoading(false);
    }
  }, [user, setNotifyMessage]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Compute KPI metrics
  const activeStudents = students.filter((s) => s.status === 'Active');
  const todayAtt = attendance.filter((a) => a.date === todayStr);
  const presentToday = todayAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const absentTodayRecords = todayAtt.filter((a) => a.status === 'Absent');
  const absentToday = absentTodayRecords.length;

  const totalCollected = fees.reduce((sum, f) => sum + (f.paidAmount || 0), 0);
  const totalPending = fees.reduce((sum, f) => sum + (f.pendingAmount || 0), 0);
  const totalBilled = totalCollected + totalPending;
  const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  // Monthly Fee Statistics grouped by month
  const monthlyStats = React.useMemo(() => {
    const map = new Map<string, { collected: number; pending: number; count: number }>();
    for (const f of fees) {
      const key = f.month || 'Unspecified';
      const cur = map.get(key) || { collected: 0, pending: 0, count: 0 };
      cur.collected += f.paidAmount || 0;
      cur.pending += f.pendingAmount || 0;
      cur.count += 1;
      map.set(key, cur);
    }
    return Array.from(map.entries()).slice(0, 6);
  }, [fees]);

  // Class-wise enrollment breakdown
  const classBreakdown = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      const k = s.className || s.classId;
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [students]);

  const handleNotifyAbsents = async () => {
    if (absentTodayRecords.length === 0) {
      setNotifyMessage({ type: 'info', text: 'No absent students marked today.' });
      return;
    }
    try {
      const unnotified = absentTodayRecords.filter((r) => !r.parentNotified);
      const targets = unnotified.length > 0 ? unnotified : absentTodayRecords;
      await Promise.all(targets.map((rec) => markAbsenceNotified(rec)));
      setNotifyMessage({ type: 'success', text: `${t.absenceAlertSent} (${targets.length} students)` });
      loadDashboardData();
    } catch {
      setNotifyMessage({ type: 'error', text: 'Error sending absence alerts' });
    }
  };

  const handleSendFeeReminders = async () => {
    const pendingList = fees.filter((f) => f.pendingAmount > 0);
    if (pendingList.length === 0) {
      setNotifyMessage({ type: 'info', text: 'All student fees are currently cleared!' });
      return;
    }
    try {
      await Promise.all(
        pendingList.map((f) =>
          createNotification({
            recipientRole: 'parents',
            recipientEmail: f.parentEmail || '',
            title: `Fee Due Reminder (${f.month})`,
            message: `Reminder for ${f.studentName}: Pending fee ₹${f.pendingAmount.toLocaleString()} (Due ${f.dueDate}). Receipt: ${f.receiptNumber}.`,
            type: 'fee',
          })
        )
      );
      setNotifyMessage({ type: 'success', text: `${t.feeReminderSent} (${pendingList.length} pending vouchers)` });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Error dispatching fee reminders' });
    }
  };

  const currency = settings?.currencySymbol || '₹';

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-950 rounded-2xl p-6 text-white shadow-xl border border-slate-800 relative overflow-hidden">
        <div className="absolute right-0 top-0 w-80 h-full bg-gradient-to-l from-orange-600/20 to-transparent pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-500/20 text-orange-400 border border-orange-500/30">
                {t.adminPortal}
              </span>
              <span className="text-xs text-slate-400">Session {settings?.currentSession || '2026-2027'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight font-serif">
              {settings?.name || 'EXPERT EDUCATION POINT'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-xl">
              Live Cloud Firestore Control Centre. Manage admissions, track attendance, collect fees, publish notices, and supervise all student & parent portals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadDashboardData}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
              title="Refresh Dashboard"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleSendFeeReminders}
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-2 shadow-lg shadow-orange-600/20 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.sendFeeReminder}</span>
            </button>
            <button
              onClick={() => onNavigate('settings')}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold flex items-center gap-2 transition-colors"
            >
              <Database className="w-3.5 h-3.5 text-orange-400" />
              <span>{t.actionBackupNow}</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t.totalRegisteredStudents}
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">{loading ? '...' : students.length}</p>
          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
            <CheckCircle2 className="w-3 h-3" /> {activeStudents.length} Active
          </span>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t.presentToday}
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-700 mt-2">{loading ? '...' : presentToday}</p>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">{todayStr}</span>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t.absentToday}
            </span>
            <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-red-600 mt-2">{loading ? '...' : absentToday}</p>
          {absentToday > 0 ? (
            <button
              onClick={handleNotifyAbsents}
              className="text-[10px] text-orange-600 font-bold hover:underline mt-1 flex items-center gap-0.5"
            >
              Alert Parents <ArrowRight className="w-2.5 h-2.5" />
            </button>
          ) : (
            <span className="text-[11px] text-emerald-600 font-medium mt-1 block">No Absences</span>
          )}
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t.totalFeesCollected}
            </span>
            <div className="w-8 h-8 rounded-lg bg-green-50 text-green-600 flex items-center justify-center">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900 mt-2">
            {currency}{loading ? '...' : totalCollected.toLocaleString()}
          </p>
          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" /> {collectionRate}% Rate
          </span>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t.pendingFees}
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-black text-amber-600 mt-2">
            {currency}{loading ? '...' : totalPending.toLocaleString()}
          </p>
          <span className="text-[10px] text-slate-500 font-medium mt-1 block">
            Due {settings?.feeDeadlineDay || 10}th Monthly
          </span>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {t.newAdmissions}
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">{loading ? '...' : students.length}</p>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            {settings?.currentSession || '2026-2027'}
          </span>
        </div>
      </div>

      {/* Quick Action Navigation Bar */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
          {t.quickActions}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <button
            onClick={onOpenAddStudent}
            className="p-3 rounded-xl bg-orange-50 hover:bg-orange-100/80 border border-orange-200/60 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shadow">
              <UserPlus className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionAddStudent}</span>
          </button>

          <button
            onClick={() => onNavigate('attendance')}
            className="p-3 rounded-xl bg-blue-50 hover:bg-blue-100/80 border border-blue-200/60 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionMarkAttendance}</span>
          </button>

          <button
            onClick={onOpenRecordFee}
            className="p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/60 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow">
              <Receipt className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionRecordFee}</span>
          </button>

          <button
            onClick={() => onNavigate('homework')}
            className="p-3 rounded-xl bg-indigo-50 hover:bg-indigo-100/80 border border-indigo-200/60 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow">
              <BookOpen className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionNewHomework}</span>
          </button>

          <button
            onClick={onOpenNewAnnouncement}
            className="p-3 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200/60 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shadow">
              <Bell className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionPostAnnouncement}</span>
          </button>

          <button
            onClick={() => onNavigate('idcards')}
            className="p-3 rounded-xl bg-rose-50 hover:bg-rose-100/80 border border-rose-200/60 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shadow">
              <IdCard className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionGenerateId}</span>
          </button>

          <button
            onClick={() => onNavigate('settings')}
            className="p-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-left transition-all flex flex-col items-start gap-2 group"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center shadow">
              <Database className="w-4 h-4" />
            </div>
            <span className="text-xs font-bold leading-tight text-slate-900">{t.actionBackupNow}</span>
          </button>
        </div>
      </div>

      {/* Monthly Statistics & Class Enrollment Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-orange-500" />
              {t.monthlyCollectionReport}
            </h3>
            <button
              onClick={() => onNavigate('fees')}
              className="text-xs font-bold text-orange-600 hover:underline"
            >
              Open Fee Ledger
            </button>
          </div>

          {monthlyStats.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No fee collection entries recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {monthlyStats.map(([month, data]) => {
                const total = data.collected + data.pending;
                const pct = total > 0 ? Math.round((data.collected / total) * 100) : 0;
                return (
                  <div key={month} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                    <div className="flex items-center justify-between font-bold text-slate-900 mb-1">
                      <span>{month} ({data.count} receipts)</span>
                      <span className="text-emerald-700">
                        {currency}{data.collected.toLocaleString()} / {currency}{total.toLocaleString()} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-2 bg-orange-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              Class-Wise Enrollment Summary
            </h3>
            <button
              onClick={() => onNavigate('students')}
              className="text-xs font-bold text-orange-600 hover:underline"
            >
              Manage Students
            </button>
          </div>

          {classBreakdown.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No students enrolled yet. Register a student to begin.</p>
          ) : (
            <div className="space-y-2.5">
              {classBreakdown.map(([cls, count]) => (
                <div key={cls} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <span className="font-semibold text-slate-800">{cls}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                    {count} {count === 1 ? 'Student' : 'Students'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Two Column Grid: Recent Activity & Important Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-orange-500" />
              {t.recentActivity}
            </h3>
            <span className="text-xs text-slate-400">Cloud Firestore Audit</span>
          </div>

          <div className="space-y-3">
            {activities.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No recent activities logged yet</p>
            ) : (
              activities.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100"
                >
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-orange-100 text-orange-600">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">{act.title}</p>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {new Date(formatTimestamp(act.createdAt)).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 truncate mt-0.5">{act.detail}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-orange-500" />
                {t.announcementsTitle}
              </h3>
              <button
                onClick={() => onNavigate('announcements')}
                className="text-xs font-bold text-orange-600 hover:text-orange-700 flex items-center gap-1"
              >
                View all <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {announcements.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No notices published yet</p>
              ) : (
                announcements.map((ann) => (
                  <div
                    key={ann.id}
                    onClick={() => onNavigate('announcements')}
                    className="p-3 rounded-xl bg-slate-50 hover:bg-orange-50/50 border border-slate-100 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-100 text-orange-700 uppercase">
                        {ann.category}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(formatTimestamp(ann.publishedAt)).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">{ann.title}</p>
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{ann.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Fee deadline: {settings?.feeDeadlineDay || 10}th of every month</span>
            <button
              onClick={onOpenNewAnnouncement}
              className="text-xs font-bold text-orange-600 hover:underline"
            >
              + Post Notice
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
