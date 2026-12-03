'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import {
  InstituteSettings,
  BackupRecord,
  UserProfile,
  Student,
  RoleInvite,
  LoginAttempt,
  ActivityLog,
} from '@/lib/types';
import {
  getOrInitSettings,
  saveSettings,
  listAllUsers,
  updateUserPermissions,
  listStudents,
  listFees,
  listAttendance,
  listBackups,
  createBackupSnapshot,
  exportFullDatabaseJson,
  restoreFromBackupJson,
  optimizeImageAsDataUrl,
  triggerFileDownload,
  formatTimestamp,
  DEFAULT_INSTITUTE_SETTINGS,
  listRoleInvites,
  reserveEmailAddress,
  approvePendingLoginRequest,
  deleteRoleInvite,
  listLoginAttempts,
  deleteLoginAttempt,
  getActivityLogs,
  deleteActivityLog,
} from '@/lib/firestore-service';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '@/lib/firebase';
import {
  Database,
  Building,
  Save,
  Download,
  Upload,
  CheckCircle2,
  ShieldCheck,
  Server,
  Layers,
  Users,
  Plus,
  Trash2,
  Languages,
  AlertTriangle,
  X,
  MailPlus,
  Activity,
  Search,
  History,
} from 'lucide-react';

export const AdminSettings: React.FC = () => {
  const {
    t,
    user,
    refreshSettings,
    setNotifyMessage,
    setLanguage,
  } = useApp();

  const [formSettings, setFormSettings] = useState<InstituteSettings>({
    ...DEFAULT_INSTITUTE_SETTINGS,
    updatedAt: '',
  });
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [studentsList, setStudentsList] = useState<Student[]>([]);
  const [invites, setInvites] = useState<RoleInvite[]>([]);
  const [loginAttempts, setLoginAttempts] = useState<LoginAttempt[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'pending' | 'student' | 'parent' | 'admin'>('all');
  const [attemptOutcomeFilter, setAttemptOutcomeFilter] = useState<'all' | 'pending' | 'allowed'>('all');
  const [activityTypeFilter, setActivityTypeFilter] = useState<'all' | ActivityLog['type']>('all');
  const [storageStats, setStorageStats] = useState({
    totalStudents: 0,
    totalFeeRecords: 0,
    totalAttendance: 0,
  });

  // Email Reservation Form
  const [reserveEmail, setReserveEmail] = useState('');
  const [reserveRole, setReserveRole] = useState<'admin' | 'student' | 'parent'>('student');
  const [reserveStudentId, setReserveStudentId] = useState('');
  const [reservingEmail, setReservingEmail] = useState(false);
  const [attemptRoles, setAttemptRoles] = useState<Record<string, 'admin' | 'student' | 'parent'>>({});
  const [approvingAttemptId, setApprovingAttemptId] = useState<string | null>(null);
  const [promotingUserUid, setPromotingUserUid] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [restoringBackup, setRestoringBackup] = useState(false);

  // Add class / batch inputs
  const [newClassName, setNewClassName] = useState('');
  const [newBatchName, setNewBatchName] = useState('');

  // Pending JSON restore confirmation modal (no window.confirm)
  const [pendingRestorePayload, setPendingRestorePayload] = useState<{
    filename: string;
    parsed: any;
  } | null>(null);

  const loadSettingsData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      setLoading(true);
      const [loadedSettings, allUsers, stuList, feeList, attList, backupList, inviteList, attemptList, logsList] =
        await Promise.all([
          getOrInitSettings(true),
          listAllUsers().catch(() => [] as UserProfile[]),
          listStudents('admin', user.email),
          listFees('admin', user.email),
          listAttendance('admin', user.email),
          listBackups().catch(() => [] as BackupRecord[]),
          listRoleInvites().catch(() => [] as RoleInvite[]),
          listLoginAttempts().catch(() => [] as LoginAttempt[]),
          getActivityLogs().catch(() => [] as ActivityLog[]),
        ]);

      setFormSettings({
        ...DEFAULT_INSTITUTE_SETTINGS,
        ...loadedSettings,
        classes: loadedSettings.classes || DEFAULT_INSTITUTE_SETTINGS.classes,
        batches: loadedSettings.batches || DEFAULT_INSTITUTE_SETTINGS.batches,
        feeStructures:
          loadedSettings.feeStructures || DEFAULT_INSTITUTE_SETTINGS.feeStructures,
      });
      setUsersList(allUsers || []);
      setStudentsList(stuList || []);
      setInvites(inviteList || []);
      setLoginAttempts(attemptList || []);
      setActivityLogs(logsList || []);
      setStorageStats({
        totalStudents: (stuList || []).length,
        totalFeeRecords: (feeList || []).length,
        totalAttendance: (attList || []).length,
      });
      setBackups(backupList || []);
    } catch (err) {
      console.error('Failed to load admin settings', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadSettingsData();
  }, [loadSettingsData]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await optimizeImageAsDataUrl(file, 5 * 1024 * 1024, 780000);
      setFormSettings((prev) => ({ ...prev, logoUrl: dataUrl }));
      setNotifyMessage({ type: 'success', text: 'Institute logo uploaded (click Save Changes to persist)' });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Logo image could not be processed (max 5MB)' });
    }
  };

  const handleAddClass = () => {
    const trimmed = newClassName.trim();
    if (!trimmed) return;
    const classId = `class-${Date.now().toString(36)}`;
    const newClass = { id: classId, name: trimmed };
    const newFeeStructure = {
      id: `fs-${Date.now().toString(36)}`,
      classId,
      className: trimmed,
      tuitionFeeMonthly: 3000,
      examFee: 500,
      studyMaterialFee: 1500,
      admissionFee: 2000,
    };
    setFormSettings((prev) => ({
      ...prev,
      classes: [...prev.classes, newClass],
      feeStructures: [...prev.feeStructures, newFeeStructure],
    }));
    setNewClassName('');
  };

  const handleRemoveClass = (classId: string) => {
    if (formSettings.classes.length <= 1) {
      setNotifyMessage({ type: 'error', text: 'At least one class must remain configured.' });
      return;
    }
    setFormSettings((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== classId),
      feeStructures: prev.feeStructures.filter((fs) => fs.classId !== classId),
    }));
  };

  const handleAddBatch = () => {
    const trimmed = newBatchName.trim();
    if (!trimmed) return;
    const batchId = `batch-${Date.now().toString(36)}`;
    setFormSettings((prev) => ({
      ...prev,
      batches: [...prev.batches, { id: batchId, name: trimmed }],
    }));
    setNewBatchName('');
  };

  const handleRemoveBatch = (batchId: string) => {
    if (formSettings.batches.length <= 1) {
      setNotifyMessage({ type: 'error', text: 'At least one batch must remain configured.' });
      return;
    }
    setFormSettings((prev) => ({
      ...prev,
      batches: prev.batches.filter((b) => b.id !== batchId),
    }));
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      await saveSettings(formSettings);
      await refreshSettings();
      if (formSettings.defaultLanguage) {
        setLanguage(formSettings.defaultLanguage);
      }
      setNotifyMessage({ type: 'success', text: 'Institute settings saved permanently to Firestore!' });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error saving settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUserPermissionChange = async (
    targetUser: UserProfile,
    newRole: UserProfile['role'],
    studentId: string
  ) => {
    if (!user) return;
    if (targetUser.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
      setNotifyMessage({ type: 'error', text: 'Primary owner account role cannot be modified.' });
      return;
    }
    const cleanStudentId = newRole === 'admin' ? '' : studentId;
    try {
      await updateUserPermissions(targetUser, newRole, cleanStudentId, user.uid);
      setUsersList((prev) =>
        prev.map((u) => (u.uid === targetUser.uid ? { ...u, role: newRole, studentId: cleanStudentId } : u))
      );
      setNotifyMessage({
        type: 'success',
        text: `Updated permissions for ${targetUser.name} (${newRole.toUpperCase()})`,
      });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to update permissions' });
    }
  };

  const handleReserveEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reserveEmail.trim()) return;
    try {
      setReservingEmail(true);
      const linkedStu = studentsList.find((s) => s.id === reserveStudentId);
      await reserveEmailAddress({
        email: reserveEmail,
        role: reserveRole,
        studentId: reserveStudentId,
        studentName: linkedStu?.name || '',
        actorUid: user.uid,
        actorName: user.name,
      });
      setNotifyMessage({
        type: 'success',
        text: `Reserved ${reserveEmail.trim().toLowerCase()} as ${reserveRole.toUpperCase()} for automatic login!`,
      });
      setReserveEmail('');
      setReserveStudentId('');
      await loadSettingsData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to reserve email' });
    } finally {
      setReservingEmail(false);
    }
  };

  const handleAllowAttempt = async (
    att: LoginAttempt,
    overrideRole?: 'admin' | 'student' | 'parent'
  ) => {
    if (!user) return;
    const chosenRole = overrideRole || attemptRoles[att.id] || 'student';
    try {
      setApprovingAttemptId(att.id);
      await approvePendingLoginRequest({
        uid: att.uid,
        email: att.email,
        displayName: att.displayName,
        role: chosenRole,
        attemptId: att.id,
        actorUid: user.uid,
        actorName: user.name,
      });
      setNotifyMessage({
        type: 'success',
        text: `Allowed ${att.email} as ${chosenRole.toUpperCase()}! They can now enter the portal.`,
      });
      await loadSettingsData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to allow user' });
    } finally {
      setApprovingAttemptId(null);
    }
  };

  const handleAllowUserAsAdmin = async (targetUser: UserProfile) => {
    if (!user) return;
    try {
      setPromotingUserUid(targetUser.uid);
      await approvePendingLoginRequest({
        uid: targetUser.uid,
        email: targetUser.email,
        displayName: targetUser.name,
        role: 'admin',
        actorUid: user.uid,
        actorName: user.name,
      });
      setNotifyMessage({
        type: 'success',
        text: `${targetUser.name} (${targetUser.email}) admitted as Institute Admin!`,
      });
      await loadSettingsData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to admit user as Admin' });
    } finally {
      setPromotingUserUid(null);
    }
  };

  const handleDeleteAttempt = async (attemptId: string) => {
    try {
      await deleteLoginAttempt(attemptId);
      setLoginAttempts((prev) => prev.filter((a) => a.id !== attemptId));
      setNotifyMessage({ type: 'info', text: 'Login attempt log deleted.' });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to delete login attempt' });
    }
  };

  const handleDeleteActivity = async (logId: string) => {
    try {
      await deleteActivityLog(logId);
      setActivityLogs((prev) => prev.filter((l) => l.id !== logId));
      setNotifyMessage({ type: 'info', text: 'Audit log entry deleted.' });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to delete audit log' });
    }
  };

  const handleExportUsersCsv = () => {
    const header = 'UID,Name,Email,Role,Linked Student ID\n';
    const rows = usersList
      .map((u) => `"${u.uid}","${u.name}","${u.email}","${u.role}","${u.studentId || ''}"`)
      .join('\n');
    triggerFileDownload(`portal_users_${new Date().toISOString().slice(0, 10)}.csv`, '', header + rows);
    setNotifyMessage({ type: 'success', text: `Exported ${usersList.length} portal user(s) to CSV` });
  };

  const handleExportAuditCsv = () => {
    const header = 'ID,Type,Title,Detail,Actor,Timestamp\n';
    const rows = filteredActivityLogs
      .map(
        (l) =>
          `"${l.id}","${l.type}","${l.title.replace(/"/g, '""')}","${l.detail.replace(/"/g, '""')}","${l.actorName}","${formatTimestamp(l.createdAt)}"`
      )
      .join('\n');
    triggerFileDownload(`audit_logs_${new Date().toISOString().slice(0, 10)}.csv`, '', header + rows);
    setNotifyMessage({ type: 'success', text: `Exported ${filteredActivityLogs.length} audit log row(s)` });
  };

  const handleDeleteInvite = async (inviteId: string) => {
    try {
      await deleteRoleInvite(inviteId);
      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
      setNotifyMessage({ type: 'info', text: 'Email reservation removed.' });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to remove reservation' });
    }
  };

  const handleCreateBackup = async () => {
    if (!user) return;
    try {
      setCreatingBackup(true);
      await createBackupSnapshot(user.name);
      setNotifyMessage({ type: 'success', text: t.backupSuccess });
      await loadSettingsData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error creating backup snapshot' });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const { json } = await exportFullDatabaseJson();
      const filename = `eep_firestore_backup_${new Date().toISOString().slice(0, 10)}.json`;
      const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
      triggerFileDownload(filename, dataUrl);
      setNotifyMessage({ type: 'success', text: `Downloaded full database backup (${filename})` });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to export database JSON' });
    }
  };

  const handleJsonFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result || ''));
        setPendingRestorePayload({ filename: file.name, parsed });
      } catch {
        setNotifyMessage({ type: 'error', text: 'Invalid JSON backup file format' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestorePayload || !user) return;
    try {
      setRestoringBackup(true);
      await restoreFromBackupJson(pendingRestorePayload.parsed, user.uid);
      setPendingRestorePayload(null);
      await refreshSettings();
      await loadSettingsData();
      setNotifyMessage({ type: 'success', text: t.restoreSuccess });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error restoring JSON backup' });
    } finally {
      setRestoringBackup(false);
    }
  };

  const filteredUsers = usersList.filter((u) => {
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    }
    return true;
  });

  const filteredLoginAttempts = loginAttempts.filter((att) => {
    if (attemptOutcomeFilter === 'pending' && att.outcome !== 'pending') return false;
    if (attemptOutcomeFilter === 'allowed' && att.outcome === 'pending') return false;
    return true;
  });

  const filteredActivityLogs = activityLogs.filter(
    (l) => activityTypeFilter === 'all' || l.type === activityTypeFilter
  );

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200">
        {t.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>{t.instituteSettings}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              Cloud Firestore Active
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure institute branding, classes, batches, fee structures, user permissions, and database backups
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCreateBackup}
            disabled={creatingBackup}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow transition-all disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5 text-orange-400" />
            <span>{creatingBackup ? 'Creating Snapshot...' : t.createBackupButton}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="px-3.5 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download DB (.json)</span>
          </button>
        </div>
      </div>

      {/* Database Engine Status Banner */}
      <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-md">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/20 text-orange-400 border border-orange-500/30 flex items-center justify-center font-bold">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Live & Persistent Firebase Firestore DB
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 max-w-2xl">
                All student admissions, permanent deletions, fees, attendance registers, homework submissions, and settings persist permanently in Cloud Firestore across logouts and restarts.
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-4 text-xs font-mono text-slate-300 bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
            <div>
              <span className="text-slate-500 text-[10px] block">Students</span>
              <span className="font-bold text-white">{storageStats.totalStudents}</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] block">Fees</span>
              <span className="font-bold text-white">{storageStats.totalFeeRecords}</span>
            </div>
            <div>
              <span className="text-slate-500 text-[10px] block">Attendance</span>
              <span className="font-bold text-white">{storageStats.totalAttendance}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Settings Form */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Section 1: Institute Branding & Logo */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Building className="w-4 h-4 text-orange-500" />
            {t.instituteProfile}
          </h3>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 mb-5">
            {formSettings.logoUrl ? (
              <img
                src={formSettings.logoUrl}
                alt="Institute Logo"
                className="w-16 h-16 rounded-xl object-cover border-2 border-orange-500 bg-white"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-slate-900 text-orange-400 flex items-center justify-center font-black text-lg border border-slate-700">
                EEP
              </div>
            )}
            <div className="flex-1 space-y-1.5">
              <p className="text-xs font-bold text-slate-800">Official Institute Logo</p>
              <p className="text-[11px] text-slate-500">
                Displayed on the Header, Digital Student ID Cards, Fee Receipts, and Marksheets (PNG/JPG, max 5MB).
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                  <span>Upload Logo</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
                {formSettings.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setFormSettings((prev) => ({ ...prev, logoUrl: '' }))}
                    className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
                  >
                    Remove Logo
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Institute Name</label>
              <input
                type="text"
                required
                value={formSettings.name}
                onChange={(e) => setFormSettings({ ...formSettings, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tagline / Motto</label>
              <input
                type="text"
                value={formSettings.tagline}
                onChange={(e) => setFormSettings({ ...formSettings, tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Director / Principal Name</label>
              <input
                type="text"
                value={formSettings.principalName}
                onChange={(e) => setFormSettings({ ...formSettings, principalName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Registration Number</label>
              <input
                type="text"
                value={formSettings.registrationNo}
                onChange={(e) => setFormSettings({ ...formSettings, registrationNo: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Helpline Phone</label>
              <input
                type="text"
                value={formSettings.phone}
                onChange={(e) => setFormSettings({ ...formSettings, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Alternate Phone</label>
              <input
                type="text"
                value={formSettings.altPhone}
                onChange={(e) => setFormSettings({ ...formSettings, altPhone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Official Email</label>
              <input
                type="email"
                value={formSettings.email}
                onChange={(e) => setFormSettings({ ...formSettings, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Academic Session</label>
              <input
                type="text"
                required
                value={formSettings.currentSession}
                onChange={(e) => setFormSettings({ ...formSettings, currentSession: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold text-orange-600"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Monthly Fee Deadline (Day)</label>
              <input
                type="number"
                min={1}
                max={31}
                value={formSettings.feeDeadlineDay}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, feeDeadlineDay: Number(e.target.value) || 10 })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Languages className="w-3.5 h-3.5 text-orange-500" /> Default App Language
              </label>
              <select
                value={formSettings.defaultLanguage}
                onChange={(e) =>
                  setFormSettings({
                    ...formSettings,
                    defaultLanguage: e.target.value as 'en' | 'hi',
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
              >
                <option value="en">English (Primary)</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={formSettings.city}
                onChange={(e) => setFormSettings({ ...formSettings, city: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Website</label>
              <input
                type="text"
                value={formSettings.website}
                onChange={(e) => setFormSettings({ ...formSettings, website: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">Institute Campus Address</label>
              <input
                type="text"
                value={formSettings.address}
                onChange={(e) => setFormSettings({ ...formSettings, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap gap-6 text-xs">
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={formSettings.whatsappAlertsEnabled}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, whatsappAlertsEnabled: e.target.checked })
                }
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Enable WhatsApp Quick Reminders</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={formSettings.smsGatewayEnabled}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, smsGatewayEnabled: e.target.checked })
                }
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Enable SMS Dispatch Triggers</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={formSettings.emailAlertsEnabled}
                onChange={(e) =>
                  setFormSettings({ ...formSettings, emailAlertsEnabled: e.target.checked })
                }
                className="rounded border-slate-300 text-orange-600 focus:ring-orange-500"
              />
              <span>Enable Email Notification Links</span>
            </label>
          </div>
        </div>

        {/* Section 2: Classes & Batches Management */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-orange-500" />
              Manage Institute Classes
            </h3>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g., Class 12th - Commerce"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={handleAddClass}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" /> Add Class
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {formSettings.classes.map((cls) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="font-semibold text-slate-800">{cls.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveClass(cls.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    title="Remove Class"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4 text-orange-500" />
              Manage Coaching Batches
            </h3>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g., Afternoon Batch C (02:00 PM - 04:00 PM)"
                value={newBatchName}
                onChange={(e) => setNewBatchName(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={handleAddBatch}
                className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" /> Add Batch
              </button>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {formSettings.batches.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                >
                  <span className="font-semibold text-slate-800">{b.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBatch(b.id)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    title="Remove Batch"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Section 3: Fee Structures by Class */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
            <Layers className="w-4 h-4 text-orange-500" />
            Class-wise Fee Structures
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">Class Name</th>
                  <th className="py-2.5 px-3">Monthly Tuition ({formSettings.currencySymbol})</th>
                  <th className="py-2.5 px-3">Exam / Test Series ({formSettings.currencySymbol})</th>
                  <th className="py-2.5 px-3">Study Material ({formSettings.currencySymbol})</th>
                  <th className="py-2.5 px-3">Admission Fee ({formSettings.currencySymbol})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {formSettings.feeStructures.map((fs, idx) => (
                  <tr key={fs.id}>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{fs.className}</td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={fs.tuitionFeeMonthly}
                        onChange={(e) => {
                          const updated = [...formSettings.feeStructures];
                          updated[idx] = { ...updated[idx], tuitionFeeMonthly: Number(e.target.value) };
                          setFormSettings({ ...formSettings, feeStructures: updated });
                        }}
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-bold text-orange-600"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={fs.examFee}
                        onChange={(e) => {
                          const updated = [...formSettings.feeStructures];
                          updated[idx] = { ...updated[idx], examFee: Number(e.target.value) };
                          setFormSettings({ ...formSettings, feeStructures: updated });
                        }}
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-medium"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={fs.studyMaterialFee}
                        onChange={(e) => {
                          const updated = [...formSettings.feeStructures];
                          updated[idx] = { ...updated[idx], studyMaterialFee: Number(e.target.value) };
                          setFormSettings({ ...formSettings, feeStructures: updated });
                        }}
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-medium"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="number"
                        min={0}
                        value={fs.admissionFee}
                        onChange={(e) => {
                          const updated = [...formSettings.feeStructures];
                          updated[idx] = { ...updated[idx], admissionFee: Number(e.target.value) };
                          setFormSettings({ ...formSettings, feeStructures: updated });
                        }}
                        className="w-24 px-2 py-1 rounded border border-slate-300 font-medium"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg shadow-orange-600/20 transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Saving Settings...' : t.save}</span>
          </button>
        </div>
      </form>

      {/* Section 4: User Permissions & Role Assignment */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
        <div className="mb-4 pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-orange-500" />
              User Permissions & Role Access Control
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Approve pending Google logins, admit new Admins in one click, or link accounts to Student IDs
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportUsersCsv}
            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 self-start sm:self-center"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" /> Export Users CSV
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4 text-xs">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search user name or email..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <select
            value={userRoleFilter}
            onChange={(e) => setUserRoleFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
          >
            <option value="all">Filter Role: All ({usersList.length})</option>
            <option value="pending">Pending Approval</option>
            <option value="admin">Admins</option>
            <option value="student">Students</option>
            <option value="parent">Parents</option>
          </select>
        </div>

        {filteredUsers.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No matching user accounts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">User Name & Email</th>
                  <th className="py-2.5 px-3">Role Permission</th>
                  <th className="py-2.5 px-3">Linked Student Record</th>
                  <th className="py-2.5 px-3 text-right">Quick Admit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const isOwner = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>{u.name}</span>
                          {isOwner && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-700 text-[9px] font-black uppercase">
                              Owner
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-mono">{u.email}</p>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={isOwner}
                          value={u.role}
                          onChange={(e) =>
                            handleUserPermissionChange(
                              u,
                              e.target.value as UserProfile['role'],
                              u.studentId || ''
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-xs disabled:opacity-60"
                        >
                          <option value="pending">Pending Approval</option>
                          <option value="student">Student</option>
                          <option value="parent">Parent</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={isOwner || u.role === 'admin'}
                          value={u.studentId || ''}
                          onChange={(e) =>
                            handleUserPermissionChange(u, u.role, e.target.value)
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs max-w-xs disabled:opacity-50"
                        >
                          <option value="">-- No Student Linked --</option>
                          {studentsList.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.id})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {u.role !== 'admin' ? (
                          <button
                            type="button"
                            disabled={promotingUserUid === u.uid}
                            onClick={() => handleAllowUserAsAdmin(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-sm disabled:opacity-50"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{promotingUserUid === u.uid ? 'Admitting...' : 'Allow as Admin'}</span>
                          </button>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 text-[10px] font-bold uppercase">
                            Admin Active
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 4B: Reserve Email Address (Auto-Login Without Admin Approval) */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200 space-y-5">
        <div className="pb-3 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <MailPlus className="w-4 h-4 text-orange-500" />
            Reserve Email Address (Instant Admin / Student / Parent Auto-Login)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Pre-reserve any email address as Admin (enters without Admin ID), Student, or Parent. Users signing in with that email enter immediately without waiting for approval.
          </p>
        </div>

        <form onSubmit={handleReserveEmailSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="sm:col-span-4">
            <label className="block font-semibold text-slate-700 mb-1">Email Address *</label>
            <input
              type="email"
              required
              placeholder="user@gmail.com"
              value={reserveEmail}
              onChange={(e) => setReserveEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">Auto-Assign Role *</label>
            <select
              value={reserveRole}
              onChange={(e) => {
                const nextRole = e.target.value as 'admin' | 'student' | 'parent';
                setReserveRole(nextRole);
                if (nextRole === 'admin') {
                  setReserveStudentId('');
                }
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-bold"
            >
              <option value="student">Student</option>
              <option value="parent">Parent</option>
              <option value="admin">Admin (No Admin ID Needed)</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block font-semibold text-slate-700 mb-1">Link Student (Optional)</label>
            <select
              disabled={reserveRole === 'admin'}
              value={reserveStudentId}
              onChange={(e) => setReserveStudentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white disabled:opacity-50"
            >
              <option value="">{reserveRole === 'admin' ? '-- Not applicable for Admin --' : '-- Optional --'}</option>
              {studentsList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.id})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={reservingEmail}
              className="w-full py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold flex items-center justify-center gap-1.5 shadow disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{reservingEmail ? 'Saving...' : 'Reserve'}</span>
            </button>
          </div>
        </form>

        {invites.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No reserved email addresses yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">Reserved Email</th>
                  <th className="py-2.5 px-3">Auto Role</th>
                  <th className="py-2.5 px-3">Linked Student</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invites.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{inv.email}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          inv.role === 'admin'
                            ? 'bg-orange-100 text-orange-700'
                            : inv.role === 'student'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {inv.role}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {inv.role === 'admin'
                        ? 'Full Admin Access'
                        : inv.studentName
                        ? `${inv.studentName} (${inv.studentId})`
                        : inv.studentId || 'Unlinked'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteInvite(inv.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        title="Remove Reservation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 4C: Login Tries Monitor */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
        <div className="mb-4 pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Activity className="w-4 h-4 text-orange-500" />
              Login Attempts & Admin Alerts Log
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Every sign-in try notifies Admins in real time and allows instant approval or Admin admission
            </p>
          </div>
          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs font-bold shrink-0">
            {(['all', 'pending', 'allowed'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setAttemptOutcomeFilter(status)}
                className={`px-3 py-1.5 capitalize ${
                  attemptOutcomeFilter === status ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {filteredLoginAttempts.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No login attempts matching filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">User & Email</th>
                  <th className="py-2.5 px-3">Outcome</th>
                  <th className="py-2.5 px-3">Admin ID Tried</th>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3 text-right">Approve / Allow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLoginAttempts.map((att) => (
                  <tr key={att.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{att.displayName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{att.email}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          att.outcome === 'admin' || att.outcome === 'admin_via_id'
                            ? 'bg-orange-100 text-orange-700'
                            : att.outcome === 'student'
                            ? 'bg-blue-100 text-blue-700'
                            : att.outcome === 'parent'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {att.outcome.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      {att.attemptedAdminId ? (
                        att.adminIdValid ? (
                          <span className="text-emerald-600 font-bold">Valid Admin ID</span>
                        ) : (
                          <span className="text-red-600 font-bold">Invalid ID</span>
                        )
                      ) : (
                        <span className="text-slate-400">No</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-500">
                      {new Date(formatTimestamp(att.createdAt)).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {att.outcome === 'pending' && (
                          <>
                            <select
                              value={attemptRoles[att.id] || 'student'}
                              onChange={(e) =>
                                setAttemptRoles((prev) => ({
                                  ...prev,
                                  [att.id]: e.target.value as 'student' | 'parent' | 'admin',
                                }))
                              }
                              disabled={approvingAttemptId === att.id}
                              className="px-2 py-1 rounded border border-slate-300 bg-white text-[10px] font-bold"
                            >
                              <option value="student">Student</option>
                              <option value="parent">Parent</option>
                              <option value="admin">Admin</option>
                            </select>
                            <button
                              type="button"
                              disabled={approvingAttemptId === att.id}
                              onClick={() => handleAllowAttempt(att)}
                              className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold disabled:opacity-50"
                            >
                              {approvingAttemptId === att.id ? 'Allowing...' : 'Allow'}
                            </button>
                          </>
                        )}
                        {att.outcome !== 'admin' && att.outcome !== 'admin_via_id' && (
                          <button
                            type="button"
                            disabled={approvingAttemptId === att.id}
                            onClick={() => handleAllowAttempt(att, 'admin')}
                            className="px-2.5 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[10px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>{approvingAttemptId === att.id ? 'Admitting...' : 'Allow as Admin'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteAttempt(att.id)}
                          className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"
                          title="Delete Attempt Log"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 4D: Live Activity Audit Trail */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
        <div className="mb-4 pb-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <History className="w-4 h-4 text-orange-500" />
              Live Institute Activity Audit Trail
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Immutable Firestore audit log of admissions, fee invoices, announcements, and admin actions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={activityTypeFilter}
              onChange={(e) => setActivityTypeFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
            >
              <option value="all">All Categories ({activityLogs.length})</option>
              <option value="student">Admissions</option>
              <option value="fee">Fees</option>
              <option value="attendance">Attendance</option>
              <option value="homework">Homework</option>
              <option value="announcement">Notices</option>
              <option value="system">System</option>
            </select>
            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-orange-400" /> Export CSV
            </button>
          </div>
        </div>

        {filteredActivityLogs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No audit logs recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {filteredActivityLogs.slice(0, 50).map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold uppercase">
                      {log.type}
                    </span>
                    <span className="font-bold text-slate-900 truncate">{log.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {log.detail} • <span className="text-slate-400">{log.actorName} • {new Date(formatTimestamp(log.createdAt)).toLocaleString()}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteActivity(log.id)}
                  className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                  title="Delete Log Entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 5: Database Backups & Snapshots History */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Database className="w-4 h-4 text-orange-500" />
              {t.databaseBackups}
            </h3>
            <p className="text-xs text-slate-500">
              Export full Firestore JSON backups, restore from backup files, and audit snapshot history
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Restore from JSON File</span>
              <input type="file" accept=".json" onChange={handleJsonFilePick} className="hidden" />
            </label>
          </div>
        </div>

        <div className="space-y-3">
          {backups.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">
              No snapshot logs recorded yet. Click &quot;{t.createBackupButton}&quot; above to record one.
            </p>
          ) : (
            backups.map((bk) => (
              <div
                key={bk.id}
                className="p-3.5 rounded-xl border border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{bk.filename}</span>
                    <span className="text-[10px] text-slate-400">
                      ({Math.max(1, Math.round(bk.sizeBytes / 1024))} KB)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Created: {new Date(formatTimestamp(bk.createdAt)).toLocaleString()} by {bk.createdBy} • Students:{' '}
                    {bk.recordCounts?.students || 0} • Fees: {bk.recordCounts?.fees || 0} • Attendance:{' '}
                    {bk.recordCounts?.attendance || 0}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 self-start sm:self-center"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400" />
                  <span>Export Live JSON</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Restore JSON Confirmation Modal */}
      {pendingRestorePayload && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-600">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="text-base font-bold text-slate-900">Confirm JSON Database Restore</h3>
              </div>
              <button
                onClick={() => setPendingRestorePayload(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              You are about to import records from <strong className="font-mono">{pendingRestorePayload.filename}</strong> into Cloud Firestore. Existing documents with matching IDs will be updated.
            </p>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPendingRestorePayload(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={restoringBackup}
                onClick={handleConfirmRestore}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {restoringBackup ? 'Restoring...' : 'Confirm & Restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
