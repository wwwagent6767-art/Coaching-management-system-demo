'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { Student } from '@/lib/types';
import {
  listStudents,
  createStudent,
  updateStudent,
  deleteStudentPermanently,
  optimizeImageAsDataUrl,
  bulkUpdateStudentsBatch,
  triggerFileDownload,
} from '@/lib/firestore-service';
import {
  Search,
  UserPlus,
  Eye,
  Edit2,
  Trash2,
  IdCard,
  Phone,
  CheckCircle,
  X,
  Upload,
  AlertTriangle,
  Users,
  Download,
  ArrowRightLeft,
} from 'lucide-react';

interface StudentManagementProps {
  onSelectStudentForIdCard: (student: Student) => void;
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
}

export const StudentManagement: React.FC<StudentManagementProps> = ({
  onSelectStudentForIdCard,
  isAddModalOpen = false,
  onCloseAddModal,
}) => {
  const { t, user, settings, setNotifyMessage } = useApp();

  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | Student['status']>('all');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkClassId, setBulkClassId] = useState('');
  const [bulkBatchId, setBulkBatchId] = useState('');
  const [bulkStatus, setBulkStatus] = useState<'' | Student['status']>('');

  // Modals
  const [showAddModal, setShowAddModal] = useState(isAddModalOpen);
  const [viewStudent, setViewStudent] = useState<Student | null>(null);
  const [editStudent, setEditStudent] = useState<Student | null>(null);
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState<Student | null>(null);
  const [createdBanner, setCreatedBanner] = useState<Student | null>(null);

  const classes = settings.classes || [];
  const batches = settings.batches || [];

  const getInitialForm = useCallback(
    () => ({
      rollNumber: '',
      name: '',
      dob: '2010-06-15',
      gender: 'Male' as Student['gender'],
      bloodGroup: 'B+',
      classId: classes[0]?.id || 'class-10',
      className: classes[0]?.name || 'Class 10th - Board Foundation',
      batchId: batches[0]?.id || 'batch-morning',
      batchName: batches[0]?.name || 'Morning Batch A (07:00 AM - 09:30 AM)',
      phone: '',
      email: '',
      address: '',
      admissionDate: new Date().toISOString().slice(0, 10),
      status: 'Active' as Student['status'],
      photoUrl: '',
      emergencyContact: '',
      fatherName: '',
      motherName: '',
      parentPhone: '',
      parentEmail: '',
      parentOccupation: 'Self-Employed',
      academicSession: settings.currentSession || '2026-2027',
    }),
    [classes, batches, settings.currentSession]
  );

  const [formData, setFormData] = useState(getInitialForm);

  useEffect(() => {
    setShowAddModal(isAddModalOpen);
  }, [isAddModalOpen]);

  const loadStudents = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const list = await listStudents(user.role, user.email);
      const safeList = [...(list || [])];
      safeList.sort((a, b) => a.id.localeCompare(b.id));
      setAllStudents(safeList);
    } catch (err) {
      console.error('Failed to load students', err);
      setNotifyMessage({ type: 'error', text: 'Failed to load student directory from Firestore' });
    } finally {
      setLoading(false);
    }
  }, [user, setNotifyMessage]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const filteredStudents = allStudents.filter((s) => {
    if (classFilter !== 'all' && s.classId !== classFilter) return false;
    if (batchFilter !== 'all' && s.batchId !== batchFilter) return false;
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.fatherName || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handlePhotoUpload = async (file: File | undefined, isEdit: boolean) => {
    if (!file) return;
    try {
      const dataUrl = await optimizeImageAsDataUrl(file, 5 * 1024 * 1024, 780000);
      if (isEdit && editStudent) {
        setEditStudent({ ...editStudent, photoUrl: dataUrl });
      } else {
        setFormData((prev) => ({ ...prev, photoUrl: dataUrl }));
      }
      setNotifyMessage({ type: 'success', text: 'Passport photograph uploaded and optimized' });
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err.message || 'Image could not be processed (max 5MB)' });
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      setSaving(true);
      const created = await createStudent(
        {
          ...formData,
          emergencyContact: formData.emergencyContact || formData.parentPhone || formData.phone,
        },
        allStudents,
        user.name,
        user.uid
      );
      setNotifyMessage({ type: 'success', text: `Admission saved permanently! ID: ${created.id}` });
      setCreatedBanner(created);
      setFormData(getInitialForm());
      setShowAddModal(false);
      if (onCloseAddModal) onCloseAddModal();
      await loadStudents();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error saving student admission' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editStudent) return;
    try {
      setSaving(true);
      await updateStudent(editStudent, user.name, user.uid);
      setNotifyMessage({ type: 'success', text: `Student ${editStudent.id} updated in Firestore` });
      setEditStudent(null);
      await loadStudents();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error updating student record' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!user || !confirmDeleteStudent) return;
    try {
      setSaving(true);
      await deleteStudentPermanently(confirmDeleteStudent.id, user.name, true);
      setNotifyMessage({
        type: 'success',
        text: `Student ID ${confirmDeleteStudent.id} permanently deleted from database`,
      });
      setConfirmDeleteStudent(null);
      await loadStudents();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to delete student permanently' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSelectStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllVisible = () => {
    const visibleIds = filteredStudents.map((s) => s.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedStudentIds.includes(id));
    setSelectedStudentIds(allSelected ? [] : visibleIds);
  };

  const handleApplyBulkUpdate = async () => {
    if (!user || selectedStudentIds.length === 0) return;
    if (!bulkClassId && !bulkBatchId && !bulkStatus) {
      setNotifyMessage({ type: 'info', text: 'Choose a target class, batch, or status first.' });
      return;
    }
    try {
      setSaving(true);
      const cls = classes.find((c) => c.id === bulkClassId);
      const bat = batches.find((b) => b.id === bulkBatchId);
      const updatedCount = await bulkUpdateStudentsBatch({
        studentIds: selectedStudentIds,
        targetClassId: cls?.id,
        targetClassName: cls?.name,
        targetBatchId: bat?.id,
        targetBatchName: bat?.name,
        targetStatus: bulkStatus || undefined,
        actorName: user.name,
      });
      setNotifyMessage({ type: 'success', text: `Updated ${updatedCount} selected student(s) in Firestore` });
      setSelectedStudentIds([]);
      setBulkClassId('');
      setBulkBatchId('');
      setBulkStatus('');
      await loadStudents();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Bulk update failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleExportStudentsCsv = () => {
    const rows = [
      ['Student ID', 'Roll No', 'Name', 'Class', 'Batch', 'Phone', 'Email', 'Parent Name', 'Parent Phone', 'Parent Email', 'Status', 'Counselor Notes'],
      ...filteredStudents.map((s) => [
        s.id,
        s.rollNumber,
        s.name,
        s.className,
        s.batchName,
        s.phone,
        s.email || '',
        s.fatherName || '',
        s.parentPhone || '',
        s.parentEmail || '',
        s.status,
        s.counselorNotes || '',
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerFileDownload(`student-roster-${new Date().toISOString().slice(0, 10)}.csv`, URL.createObjectURL(blob));
    setNotifyMessage({ type: 'success', text: `Exported ${filteredStudents.length} student record(s)` });
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>{t.navStudents}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              {allStudents.length} Enrolled
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Register real students, bulk promote batches, track counselor notes, and export clean CSV rosters
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleExportStudentsCsv}
            className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => {
              setFormData(getInitialForm());
              setShowAddModal(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-orange-600/20 transition-all shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t.actionAddStudent}</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchStudents}
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full py-2 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
          >
            <option value="all">{t.allClasses}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="w-full py-2 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
          >
            <option value="all">{t.allBatches}</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | Student['status'])}
            className="w-full py-2 px-3 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500 bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active Only</option>
            <option value="Inactive">Inactive Only</option>
            <option value="Alumni">Alumni Only</option>
          </select>
        </div>
      </div>

      {/* Bulk Promotion / Transfer Toolbar */}
      {selectedStudentIds.length > 0 && (
        <div className="bg-slate-900 text-white p-4 rounded-xl border border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <ArrowRightLeft className="w-4 h-4 text-orange-400" />
            <span>{selectedStudentIds.length} Student(s) Selected for Bulk Update:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={bulkClassId}
              onChange={(e) => setBulkClassId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
            >
              <option value="">Keep Current Class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              value={bulkBatchId}
              onChange={(e) => setBulkBatchId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
            >
              <option value="">Keep Current Batch</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as '' | Student['status'])}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
            >
              <option value="">Keep Current Status</option>
              <option value="Active">Set Active</option>
              <option value="Inactive">Set Inactive</option>
              <option value="Alumni">Promote to Alumni</option>
            </select>
            <button
              onClick={handleApplyBulkUpdate}
              disabled={saving}
              className="px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold disabled:opacity-50"
            >
              {saving ? 'Applying...' : 'Apply Batch Update'}
            </button>
            <button
              onClick={() => setSelectedStudentIds([])}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Portal Invite Confirmation Banner */}
      {createdBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start justify-between gap-4">
          <div className="space-y-1 text-xs">
            <p className="font-bold flex items-center gap-1.5 text-emerald-800">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              Student Enrolled & Portal Invites Activated:
            </p>
            <p>
              <strong>Student ID:</strong> <code className="bg-white px-1.5 py-0.5 rounded border border-emerald-200 font-bold">{createdBanner.id}</code> • <strong>Name:</strong> {createdBanner.name}
            </p>
            <p>
              <strong>Authorized Google Emails:</strong>{' '}
              Student ({createdBanner.email || 'Not set'}) • Parent ({createdBanner.parentEmail || 'Not set'})
            </p>
          </div>
          <button
            onClick={() => setCreatedBanner(null)}
            className="text-emerald-700 hover:text-emerald-900 text-xs font-bold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Student List Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px] sm:text-xs">
              <tr>
                <th className="py-3.5 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={
                      filteredStudents.length > 0 &&
                      filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                    }
                    onChange={handleToggleSelectAllVisible}
                    aria-label="Select all visible students"
                    className="rounded border-slate-300"
                  />
                </th>
                <th className="py-3.5 px-4">{t.studentName}</th>
                <th className="py-3.5 px-4">{t.studentId}</th>
                <th className="py-3.5 px-4">{t.classAndBatch}</th>
                <th className="py-3.5 px-4">{t.contactNumber}</th>
                <th className="py-3.5 px-4">{t.fatherName}</th>
                <th className="py-3.5 px-4">{t.status}</th>
                <th className="py-3.5 px-4 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    {t.loading}
                  </td>
                </tr>
              ) : filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Users className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-600">
                      {allStudents.length === 0
                        ? 'No students registered yet. Click Register Student to add your first admission.'
                        : 'No students match the selected filters.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-3">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(student.id)}
                        onChange={() => handleToggleSelectStudent(student.id)}
                        aria-label={`Select ${student.name}`}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {student.photoUrl ? (
                          <img
                            src={student.photoUrl}
                            alt={student.name}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-orange-100 text-orange-700 font-bold flex items-center justify-center border border-orange-200 shrink-0 text-xs">
                            {student.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-bold text-slate-900 leading-snug">{student.name}</p>
                          <p className="text-[11px] text-slate-400">Roll: {student.rollNumber} • {student.gender}</p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-bold text-xs text-orange-600">
                      {student.id}
                    </td>

                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-800">{student.className}</p>
                      <p className="text-[11px] text-slate-400 truncate max-w-[200px]">{student.batchName}</p>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600">
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{student.phone}</span>
                      </div>
                      {student.email && (
                        <p className="text-[10px] text-slate-400 truncate max-w-[160px]">{student.email}</p>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-slate-600">
                      <p className="font-medium text-slate-800">{student.fatherName || 'N/A'}</p>
                      <p className="text-[11px] text-slate-400">{student.parentPhone}</p>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          student.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : student.status === 'Inactive'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {student.status}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => setViewStudent(student)}
                          title="View Profile"
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onSelectStudentForIdCard(student)}
                          title="Generate ID Card"
                          className="p-1.5 rounded-lg hover:bg-orange-50 text-orange-600 transition-colors"
                        >
                          <IdCard className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditStudent(student)}
                          title="Edit Student"
                          className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600 transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setConfirmDeleteStudent(student)}
                          title="Permanently Delete Student ID"
                          className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* NEW STUDENT ADMISSION MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 my-8 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">{t.addStudentTitle}</h3>
                <p className="text-xs text-slate-500">Auto-assigns unique Student ID & links Google Portal emails</p>
              </div>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  if (onCloseAddModal) onCloseAddModal();
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4 mt-4 text-xs">
              {/* Photo Upload Row */}
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                {formData.photoUrl ? (
                  <img
                    src={formData.photoUrl}
                    alt="Preview"
                    className="w-14 h-14 rounded-xl object-cover border-2 border-orange-500"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-slate-200 text-slate-500 flex items-center justify-center font-bold text-lg">
                    +
                  </div>
                )}
                <div className="flex-1">
                  <label className="block font-bold text-slate-800 mb-1">Student Passport Photograph</label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 cursor-pointer font-semibold text-slate-700">
                    <Upload className="w-3.5 h-3.5 text-orange-600" />
                    <span>Upload Photo (JPG/PNG, max 5MB)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        handlePhotoUpload(f, false);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.studentName} *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Full Student Name"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.phone} *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98765 00000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class *</label>
                  <select
                    value={formData.classId}
                    onChange={(e) => {
                      const cls = classes.find((c) => c.id === e.target.value);
                      setFormData({ ...formData, classId: e.target.value, className: cls?.name || e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batch *</label>
                  <select
                    value={formData.batchId}
                    onChange={(e) => {
                      const b = batches.find((item) => item.id === e.target.value);
                      setFormData({ ...formData, batchId: e.target.value, batchName: b?.name || e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Roll Number</label>
                  <input
                    type="text"
                    value={formData.rollNumber}
                    onChange={(e) => setFormData({ ...formData, rollNumber: e.target.value })}
                    placeholder="Auto if blank"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Google Email (Portal Login)</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="student@gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.dob}</label>
                  <input
                    type="date"
                    value={formData.dob}
                    onChange={(e) => setFormData({ ...formData, dob: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.gender}</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value as Student['gender'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.bloodGroup}</label>
                  <input
                    type="text"
                    value={formData.bloodGroup}
                    onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.admissionDate}</label>
                  <input
                    type="date"
                    value={formData.admissionDate}
                    onChange={(e) => setFormData({ ...formData, admissionDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              {/* Parent Info Section */}
              <div className="pt-3 border-t border-slate-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Parent & Guardian Details
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.fatherName} *</label>
                    <input
                      type="text"
                      required
                      value={formData.fatherName}
                      onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.parentContact} *</label>
                    <input
                      type="tel"
                      required
                      value={formData.parentPhone}
                      onChange={(e) => setFormData({ ...formData, parentPhone: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Parent Google Email (Portal Login)</label>
                    <input
                      type="email"
                      value={formData.parentEmail}
                      onChange={(e) => setFormData({ ...formData, parentEmail: e.target.value })}
                      placeholder="parent@gmail.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.motherName}</label>
                    <input
                      type="text"
                      value={formData.motherName}
                      onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.parentOccupation}</label>
                    <input
                      type="text"
                      value={formData.parentOccupation}
                      onChange={(e) => setFormData({ ...formData, parentOccupation: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.emergencyContact}</label>
                    <input
                      type="tel"
                      value={formData.emergencyContact}
                      onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.residentialAddress}</label>
                <textarea
                  rows={2}
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="Complete residential address"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    if (onCloseAddModal) onCloseAddModal();
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-semibold text-slate-700"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold shadow-md disabled:opacity-50"
                >
                  {saving ? 'Saving...' : t.saveStudent}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW STUDENT DETAILS MODAL */}
      {viewStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-start justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                {viewStudent.photoUrl ? (
                  <img
                    src={viewStudent.photoUrl}
                    alt={viewStudent.name}
                    className="w-14 h-14 rounded-full object-cover border-2 border-orange-500 shadow"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-orange-100 text-orange-700 font-black flex items-center justify-center border-2 border-orange-500 text-lg">
                    {viewStudent.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900">{viewStudent.name}</h3>
                  <span className="text-xs font-mono font-bold text-orange-600">{viewStudent.id}</span>
                  <p className="text-[11px] text-slate-500">{viewStudent.className}</p>
                </div>
              </div>
              <button onClick={() => setViewStudent(null)} className="p-1 rounded hover:bg-slate-100 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 py-4 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Roll Number</span>
                <span className="font-bold text-slate-800">{viewStudent.rollNumber}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Batch</span>
                <span className="font-bold text-slate-800">{viewStudent.batchName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Blood Group</span>
                <span className="font-bold text-slate-800">{viewStudent.bloodGroup || 'N/A'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Date of Birth</span>
                <span className="font-bold text-slate-800">{viewStudent.dob || 'N/A'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Student Contact</span>
                <span className="font-bold text-slate-800">{viewStudent.phone}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Student Email</span>
                <span className="font-bold text-slate-800 break-all">{viewStudent.email || 'Not set'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Admission Date</span>
                <span className="font-bold text-slate-800">{viewStudent.admissionDate}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Session</span>
                <span className="font-bold text-slate-800">{viewStudent.academicSession}</span>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Parents & Portal Email</span>
                <span className="font-bold text-slate-800 block">
                  {viewStudent.fatherName} & {viewStudent.motherName || 'N/A'} ({viewStudent.parentPhone})
                </span>
                <span className="text-slate-500 text-[11px]">Parent Email: {viewStudent.parentEmail || 'Not set'}</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Address</span>
                <span className="text-slate-700">{viewStudent.address || 'N/A'}</span>
              </div>
              <div className="col-span-2 pt-2 border-t border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Counselor / Academic Remarks</span>
                <span className="text-slate-700 text-xs">{viewStudent.counselorNotes || 'No remarks recorded yet.'}</span>
              </div>
            </div>

            <div className="flex justify-between items-center pt-3 border-t border-slate-100">
              <button
                onClick={() => {
                  onSelectStudentForIdCard(viewStudent);
                  setViewStudent(null);
                }}
                className="px-3 py-1.5 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 text-xs font-bold flex items-center gap-1.5"
              >
                <IdCard className="w-4 h-4" /> Issue ID Card
              </button>
              <button
                onClick={() => setViewStudent(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL EDIT STUDENT MODAL */}
      {editStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 my-8 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{t.editStudentTitle}</h3>
                <p className="text-xs font-mono text-orange-600 font-bold">{editStudent.id}</p>
              </div>
              <button onClick={() => setEditStudent(null)} className="p-1 rounded hover:bg-slate-100 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateStudent} className="space-y-4 mt-4 text-xs">
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                {editStudent.photoUrl ? (
                  <img
                    src={editStudent.photoUrl}
                    alt={editStudent.name}
                    className="w-12 h-12 rounded-xl object-cover border border-orange-500"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-slate-200 flex items-center justify-center font-bold">
                    {editStudent.name.charAt(0)}
                  </div>
                )}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 cursor-pointer font-semibold">
                  <Upload className="w-3.5 h-3.5 text-orange-600" />
                  <span>Change Photo (max 5MB)</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      handlePhotoUpload(f, true);
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Name *</label>
                  <input
                    type="text"
                    required
                    value={editStudent.name}
                    onChange={(e) => setEditStudent({ ...editStudent, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Roll Number</label>
                  <input
                    type="text"
                    value={editStudent.rollNumber}
                    onChange={(e) => setEditStudent({ ...editStudent, rollNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    value={editStudent.classId}
                    onChange={(e) => {
                      const cls = classes.find((c) => c.id === e.target.value);
                      setEditStudent({
                        ...editStudent,
                        classId: e.target.value,
                        className: cls?.name || e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batch</label>
                  <select
                    value={editStudent.batchId}
                    onChange={(e) => {
                      const b = batches.find((item) => item.id === e.target.value);
                      setEditStudent({
                        ...editStudent,
                        batchId: e.target.value,
                        batchName: b?.name || e.target.value,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={editStudent.phone}
                    onChange={(e) => setEditStudent({ ...editStudent, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Student Google Email</label>
                  <input
                    type="email"
                    value={editStudent.email}
                    onChange={(e) => setEditStudent({ ...editStudent, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={editStudent.dob}
                    onChange={(e) => setEditStudent({ ...editStudent, dob: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gender</label>
                  <select
                    value={editStudent.gender}
                    onChange={(e) => setEditStudent({ ...editStudent, gender: e.target.value as Student['gender'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                  <input
                    type="text"
                    value={editStudent.bloodGroup}
                    onChange={(e) => setEditStudent({ ...editStudent, bloodGroup: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={editStudent.status}
                    onChange={(e) => setEditStudent({ ...editStudent, status: e.target.value as Student['status'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Alumni">Alumni</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Father Name</label>
                  <input
                    type="text"
                    value={editStudent.fatherName}
                    onChange={(e) => setEditStudent({ ...editStudent, fatherName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mother Name</label>
                  <input
                    type="text"
                    value={editStudent.motherName}
                    onChange={(e) => setEditStudent({ ...editStudent, motherName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parent Phone</label>
                  <input
                    type="tel"
                    value={editStudent.parentPhone}
                    onChange={(e) => setEditStudent({ ...editStudent, parentPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Parent Google Email</label>
                  <input
                    type="email"
                    value={editStudent.parentEmail}
                    onChange={(e) => setEditStudent({ ...editStudent, parentEmail: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Address</label>
                  <textarea
                    rows={2}
                    value={editStudent.address}
                    onChange={(e) => setEditStudent({ ...editStudent, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Counselor Notes & Academic Remarks</label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="Track strengths, scholarship notes, or parent counseling feedback..."
                    value={editStudent.counselorNotes || ''}
                    onChange={(e) => setEditStudent({ ...editStudent, counselorNotes: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditStudent(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-orange-600 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Save Updates'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PERMANENT DELETE CONFIRMATION MODAL */}
      {confirmDeleteStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-red-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900">Permanently Delete Student ID?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  You are about to permanently delete{' '}
                  <strong className="text-slate-900">{confirmDeleteStudent.name}</strong> (
                  <span className="font-mono font-bold text-red-600">{confirmDeleteStudent.id}</span>) from Cloud Firestore.
                </p>
                <p className="text-[11px] text-red-700 font-semibold mt-2 bg-red-50 p-2.5 rounded-lg border border-red-100">
                  This permanently removes the student profile, portal invites, fee records, attendance logs, and exam results. It will never reappear after logout or restart.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setConfirmDeleteStudent(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmPermanentDelete}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {saving ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
