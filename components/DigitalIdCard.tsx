'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { Student } from '@/lib/types';
import { listStudents, triggerFileDownload } from '@/lib/firestore-service';
import {
  Printer,
  RotateCw,
  Download,
  GraduationCap,
  QrCode,
  ShieldCheck,
  IdCard,
  Users,
  Search,
  Copy,
  Palette,
} from 'lucide-react';

interface DigitalIdCardProps {
  initialStudent?: Student | null;
}

export const DigitalIdCard: React.FC<DigitalIdCardProps> = ({ initialStudent }) => {
  const { t, user, linkedStudent, settings, setNotifyMessage } = useApp();

  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(
    initialStudent || linkedStudent || null
  );
  const [cardSide, setCardSide] = useState<'front' | 'back'>('front');
  const [batchPrintMode, setBatchPrintMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [cardTheme, setCardTheme] = useState<'navy' | 'emerald' | 'slate'>('navy');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialStudent) {
      setSelectedStudent(initialStudent);
    } else if (linkedStudent && user?.role !== 'admin') {
      setSelectedStudent(linkedStudent);
    }
  }, [initialStudent, linkedStudent, user?.role]);

  const initialStudentRef = React.useRef(initialStudent);
  useEffect(() => {
    initialStudentRef.current = initialStudent;
  }, [initialStudent]);

  const loadStudents = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const list = await listStudents(user.role, user.email);
      const safeList = list || [];
      setStudents(safeList);
      const targetInit = initialStudentRef.current;
      setSelectedStudent((prev) => {
        if (targetInit && safeList.some((s) => s.id === targetInit.id)) {
          return targetInit;
        }
        if (prev && safeList.some((s) => s.id === prev.id)) {
          return prev;
        }
        return safeList.length > 0 ? safeList[0] : null;
      });
    } catch (err) {
      console.error('Failed to load students for ID card', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const themeConfig = {
    navy: {
      label: 'Navy & Saffron',
      gradient: 'from-slate-900 via-slate-900 to-slate-950',
      badge: 'bg-orange-500 text-white',
      accentText: 'text-orange-300',
      accentBorder: 'border-orange-500',
      htmlFrontBg: 'linear-gradient(180deg, #0f172a 0%, #020617 100%)',
      htmlAccent: '#f97316',
    },
    emerald: {
      label: 'Emerald Scholar',
      gradient: 'from-emerald-950 via-slate-900 to-slate-950',
      badge: 'bg-emerald-500 text-white',
      accentText: 'text-emerald-300',
      accentBorder: 'border-emerald-500',
      htmlFrontBg: 'linear-gradient(180deg, #022c22 0%, #0f172a 100%)',
      htmlAccent: '#10b981',
    },
    slate: {
      label: 'Royal Slate',
      gradient: 'from-indigo-950 via-slate-900 to-slate-950',
      badge: 'bg-indigo-500 text-white',
      accentText: 'text-indigo-300',
      accentBorder: 'border-indigo-400',
      htmlFrontBg: 'linear-gradient(180deg, #1e1b4b 0%, #0f172a 100%)',
      htmlAccent: '#6366f1',
    },
  }[cardTheme];

  const filteredStudents = React.useMemo(() => {
    return students.filter((s) => {
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          (s.rollNumber || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, classFilter, searchQuery]);

  const handleCopyVerificationPayload = async () => {
    if (!selectedStudent) return;
    const payload = `EEP-VERIFIED | ID: ${selectedStudent.id} | Name: ${selectedStudent.name} | Class: ${selectedStudent.className} | Status: ${selectedStudent.status} | Session: ${settings.currentSession}`;
    try {
      await navigator.clipboard.writeText(payload);
      setNotifyMessage({ type: 'success', text: 'Copied student ID verification payload!' });
    } catch {
      setNotifyMessage({ type: 'info', text: payload });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadIdCard = () => {
    if (!selectedStudent) return;
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>ID Card - ${selectedStudent.name} (${selectedStudent.id})</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #f1f5f9; display: flex; gap: 24px; justify-content: center; align-items: center; min-height: 100vh; margin: 0; padding: 24px; flex-wrap: wrap; }
  .card { width: 340px; height: 500px; border-radius: 18px; overflow: hidden; box-shadow: 0 20px 40px rgba(15,23,42,0.2); border: 2px solid #0f172a; display: flex; flex-direction: column; justify-content: space-between; padding: 22px; box-sizing: border-box; }
  .front { background: ${themeConfig.htmlFrontBg}; color: #ffffff; }
  .back { background: #ffffff; color: #0f172a; }
  .brand { border-bottom: 1px solid #334155; padding-bottom: 12px; display: flex; align-items: center; gap: 10px; }
  .badge { background: ${themeConfig.htmlAccent}; color: #ffffff; padding: 4px 12px; border-radius: 999px; font-size: 10px; font-weight: 800; letter-spacing: 1px; display: inline-block; margin-top: 10px; }
  .photo { width: 104px; height: 104px; border-radius: 16px; object-fit: cover; border: 3px solid ${themeConfig.htmlAccent}; margin: 0 auto 10px; display: block; background: #1e293b; }
  .avatar { width: 104px; height: 104px; border-radius: 16px; border: 3px solid ${themeConfig.htmlAccent}; margin: 0 auto 10px; display: flex; align-items: center; justify-content: center; background: ${themeConfig.htmlAccent}; color: #fff; font-size: 36px; font-weight: 900; }
  .info-box { background: rgba(30,41,59,0.7); border: 1px solid #334155; border-radius: 12px; padding: 12px; font-size: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; text-align: left; }
  .label { font-size: 9px; text-transform: uppercase; color: #94a3b8; font-weight: 700; display: block; }
  .val { font-weight: 700; color: #ffffff; }
</style>
</head>
<body>
  <div class="card front">
    <div>
      <div class="brand">
        <div>
          <div style="font-weight:900;font-size:15px;">${settings.name}</div>
          <div style="font-size:10px;color:#cbd5e1;">${settings.tagline}</div>
        </div>
      </div>
      <div style="text-align:center;"><span class="badge">STUDENT IDENTITY CARD • ${settings.currentSession}</span></div>
    </div>
    <div style="text-align:center;">
      ${
        selectedStudent.photoUrl
          ? `<img class="photo" src="${selectedStudent.photoUrl}" alt="${selectedStudent.name}" />`
          : `<div class="avatar">${selectedStudent.name.charAt(0).toUpperCase()}</div>`
      }
      <div style="font-size:19px;font-weight:900;">${selectedStudent.name}</div>
      <div style="margin:6px auto 12px;display:inline-block;padding:4px 10px;border-radius:8px;background:rgba(234,88,12,0.25);border:1px solid #f97316;color:#fdba74;font-family:monospace;font-weight:700;font-size:12px;">${selectedStudent.id}</div>
      <div class="info-box">
        <div><span class="label">Class</span><span class="val">${selectedStudent.className}</span></div>
        <div><span class="label">Roll No</span><span class="val">${selectedStudent.rollNumber}</span></div>
        <div style="grid-column:span 2;"><span class="label">Batch</span><span class="val">${selectedStudent.batchName}</span></div>
      </div>
    </div>
    <div style="border-top:1px solid #1e293b;padding-top:10px;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#94a3b8;">
      <span style="font-family:monospace;">*${selectedStudent.id}*</span>
      <span style="color:#fb923c;font-weight:700;">VERIFIED • ${settings.currentSession}</span>
    </div>
  </div>
  <div class="card back">
    <div>
      <div style="border-bottom:1px solid #e2e8f0;padding-bottom:8px;text-align:center;">
        <div style="font-size:11px;font-weight:900;text-transform:uppercase;">Emergency Contact & Record</div>
        <div style="font-size:10px;color:#64748b;">${settings.address}, ${settings.city}</div>
      </div>
      <div style="margin-top:16px;font-size:12px;line-height:1.6;">
        <div><strong style="color:#64748b;font-size:10px;text-transform:uppercase;">Father / Guardian:</strong><br/><strong>${selectedStudent.fatherName || 'Not Specified'}</strong></div>
        <div style="margin-top:8px;"><strong style="color:#64748b;font-size:10px;text-transform:uppercase;">Emergency Phone:</strong><br/><strong style="color:#ea580c;font-family:monospace;">${selectedStudent.emergencyContact || selectedStudent.parentPhone || selectedStudent.phone}</strong></div>
        <div style="margin-top:8px;"><strong style="color:#64748b;font-size:10px;text-transform:uppercase;">Blood Group:</strong> ${selectedStudent.bloodGroup || 'N/A'}</div>
        <div style="margin-top:8px;"><strong style="color:#64748b;font-size:10px;text-transform:uppercase;">Address:</strong><br/>${selectedStudent.address || settings.address}</div>
      </div>
    </div>
    <div style="border-top:1px solid #e2e8f0;padding-top:12px;display:flex;justify-content:space-between;align-items:flex-end;font-size:10px;color:#475569;">
      <div>Helpline: ${settings.phone}</div>
      <div style="text-align:right;">
        <div style="font-style:italic;font-weight:700;border-bottom:1px solid #94a3b8;padding-bottom:2px;margin-bottom:2px;">${settings.principalName}</div>
        <div style="font-size:9px;font-weight:700;">Director Signature</div>
      </div>
    </div>
  </div>
</body>
</html>`;
    const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
    triggerFileDownload(`ID_Card_${selectedStudent.id}.html`, dataUrl);
    setNotifyMessage({ type: 'success', text: `Downloaded digital ID card for ${selectedStudent.name}` });
  };

  const renderAvatar = (stu: Student, sizeClass: string, textClass: string) => {
    if (stu.photoUrl) {
      return (
        <img
          src={stu.photoUrl}
          alt={stu.name}
          className={`${sizeClass} rounded-2xl object-cover border-4 border-orange-500 shadow-xl bg-slate-800`}
        />
      );
    }
    return (
      <div
        className={`${sizeClass} rounded-2xl border-4 border-orange-500 shadow-xl bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center text-white font-black ${textClass}`}
      >
        {stu.name.charAt(0).toUpperCase()}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200">
        {t.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="no-print flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <IdCard className="w-5 h-5 text-orange-500" />
            <span>{t.digitalIdCard}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              Session {settings.currentSession}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Official digital PVC student identity credential with QR verification and emergency details
          </p>
        </div>

        {selectedStudent && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCardSide((prev) => (prev === 'front' ? 'back' : 'front'))}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Flip to {cardSide === 'front' ? 'Back Side' : 'Front Side'}</span>
            </button>

            {user?.role === 'admin' && students.length > 0 && (
              <button
                onClick={() => setBatchPrintMode(!batchPrintMode)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                  batchPrintMode
                    ? 'bg-orange-100 text-orange-800 border border-orange-300'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {batchPrintMode ? 'Single View' : 'Batch Print Mode'}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyVerificationPayload}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-indigo-600" />
              <span>Copy Verify Code</span>
            </button>

            <button
              onClick={handleDownloadIdCard}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
            >
              <Download className="w-3.5 h-3.5 text-orange-400" />
              <span>Download Card</span>
            </button>

            <button
              onClick={handlePrint}
              className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-orange-600/20 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>{t.printIdCard}</span>
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {students.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200 shadow-sm space-y-2">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">No Student ID Cards Available</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {user?.role === 'admin'
              ? 'Admit a student in Student Directory first to automatically generate their official digital ID card.'
              : 'Your account is not yet linked to an enrolled student profile. Please contact the institute administrator.'}
          </p>
        </div>
      ) : (
        <>
          {/* Search, Class Filter, Student Selector & Card Theme */}
          <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {user?.role === 'admin' && (
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-[190px] flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student or ID..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="py-1.5 px-3 text-xs rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="all">{t.allClasses}</option>
                  {(settings.classes || []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                {!batchPrintMode && (
                  <select
                    value={selectedStudent?.id || ''}
                    onChange={(e) => {
                      const found = filteredStudents.find((s) => s.id === e.target.value);
                      if (found) setSelectedStudent(found);
                    }}
                    className="py-1.5 px-3 text-xs rounded-lg border border-slate-200 bg-white flex-1 max-w-xs font-semibold text-slate-800"
                  >
                    {filteredStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id}) - {s.status}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 text-xs">
              <Palette className="w-4 h-4 text-orange-500 shrink-0" />
              <span className="font-bold text-slate-500">Theme:</span>
              {(['navy', 'emerald', 'slate'] as const).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => setCardTheme(th)}
                  className={`px-2.5 py-1 rounded-lg font-bold capitalize ${
                    cardTheme === th ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {th}
                </button>
              ))}
            </div>
          </div>

          {/* SINGLE CARD DISPLAY */}
          {!batchPrintMode && selectedStudent && (
            <div className="flex flex-col items-center justify-center py-6">
              <div className="printable-area w-full max-w-sm sm:max-w-md bg-white rounded-2xl shadow-2xl border-2 border-slate-800 overflow-hidden relative transition-all">
                {cardSide === 'front' ? (
                  <div className={`flex flex-col h-[480px] sm:h-[500px] justify-between relative bg-gradient-to-b ${themeConfig.gradient} text-white p-6`}>
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-700/80">
                        <div className="flex items-center gap-2.5">
                          {settings.logoUrl ? (
                            <img
                              src={settings.logoUrl}
                              alt={settings.name}
                              className="w-10 h-10 rounded-xl object-cover border border-orange-500 shadow-lg"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-orange-600 to-amber-400 flex items-center justify-center shadow-lg">
                              <GraduationCap className="w-6 h-6 text-white" />
                            </div>
                          )}
                          <div>
                            <h3 className="font-serif font-black text-sm sm:text-base tracking-tight text-white leading-none">
                              {settings.name}
                            </h3>
                            <p className="text-[9px] text-slate-300 tracking-wider font-semibold uppercase mt-0.5 truncate max-w-[230px]">
                              {settings.tagline}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 text-center flex items-center justify-center gap-1.5">
                        <span className={`px-3 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase ${themeConfig.badge} shadow-sm inline-block`}>
                          STUDENT IDENTITY CARD • {settings.currentSession}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${selectedStudent.status === 'Active' ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-white'}`}>
                          {selectedStudent.status}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-center text-center my-auto">
                      <div className="relative mb-3">
                        {renderAvatar(selectedStudent, 'w-24 h-24 sm:w-28 sm:h-28', 'text-3xl')}
                        <div className="absolute -bottom-2 -right-2 bg-emerald-500 text-white p-1 rounded-full shadow border-2 border-slate-900">
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </div>
                      </div>

                      <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                        {selectedStudent.name}
                      </h2>

                      <div className="mt-1 inline-block px-3 py-1 rounded-lg bg-orange-600/30 border border-orange-500/50 text-orange-300 font-mono font-bold text-xs">
                        {selectedStudent.id}
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3 text-left w-full max-w-xs text-[11px] bg-slate-800/60 p-3 rounded-xl border border-slate-700">
                        <div>
                          <span className="text-slate-400 text-[10px] block uppercase font-bold">Class</span>
                          <span className="font-bold text-white truncate block">{selectedStudent.className}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block uppercase font-bold">Roll Number</span>
                          <span className="font-bold text-white">{selectedStudent.rollNumber || 'N/A'}</span>
                        </div>
                        <div className="col-span-2 mt-1">
                          <span className="text-slate-400 text-[10px] block uppercase font-bold">Batch</span>
                          <span className="font-medium text-slate-200 truncate block">{selectedStudent.batchName}</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                      <div className="space-y-0.5">
                        <div className="h-6 w-32 bg-white flex items-center justify-between px-1">
                          <div className="w-1 h-5 bg-black" />
                          <div className="w-2 h-5 bg-black" />
                          <div className="w-0.5 h-5 bg-black" />
                          <div className="w-1.5 h-5 bg-black" />
                          <div className="w-1 h-5 bg-black" />
                          <div className="w-2 h-5 bg-black" />
                          <div className="w-0.5 h-5 bg-black" />
                          <div className="w-1 h-5 bg-black" />
                          <div className="w-2 h-5 bg-black" />
                          <div className="w-1 h-5 bg-black" />
                        </div>
                        <span className="text-[9px] font-mono text-slate-400 block text-center tracking-widest">
                          *{selectedStudent.id}*
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="text-[9px] text-slate-400 block">Session {settings.currentSession}</span>
                        <span className="text-[10px] font-bold text-orange-400">INSTITUTE VERIFIED</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col h-[480px] sm:h-[500px] justify-between relative bg-white text-slate-900 p-6">
                    <div>
                      <div className="border-b border-slate-200 pb-2 text-center">
                        <h4 className="font-black text-xs uppercase tracking-wider text-slate-800">
                          EMERGENCY CONTACT & RESIDENTIAL RECORD
                        </h4>
                        <p className="text-[10px] text-slate-500">
                          {settings.address}, {settings.city}
                        </p>
                      </div>

                      <div className="space-y-2.5 mt-4 text-xs">
                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Father / Guardian Name:</span>
                          <strong className="text-slate-900">{selectedStudent.fatherName || 'Not Provided'}</strong>
                        </div>

                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Emergency Phone:</span>
                          <strong className="text-orange-600 font-mono text-sm">
                            {selectedStudent.emergencyContact || selectedStudent.parentPhone || selectedStudent.phone}
                          </strong>
                        </div>

                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Blood Group:</span>
                          <span className="inline-block px-2 py-0.5 rounded bg-red-100 text-red-700 font-black text-xs">
                            {selectedStudent.bloodGroup || 'N/A'}
                          </span>
                        </div>

                        <div>
                          <span className="text-slate-400 text-[10px] uppercase font-bold block">Residential Address:</span>
                          <p className="text-slate-700 leading-snug">{selectedStudent.address || settings.address}</p>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-slate-200 pt-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-1 text-[9px] text-slate-500 max-w-[200px] leading-tight">
                          <p>1. This card is non-transferable and property of {settings.name}.</p>
                          <p>2. Must be presented upon entry and examination sessions.</p>
                          <p>3. If found, please return to institute office or call {settings.phone}.</p>
                        </div>

                        <div className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 text-center">
                          <QrCode className="w-12 h-12 text-slate-800 mx-auto" />
                          <span className="text-[8px] font-bold text-slate-500 uppercase block mt-0.5">SCAN TO VERIFY</span>
                        </div>
                      </div>

                      <div className="mt-4 pt-2 border-t border-slate-200 flex justify-between items-end">
                        <span className="text-[9px] font-mono text-slate-400">{settings.registrationNo}</span>
                        <div className="text-right">
                          <div className="h-6 border-b border-slate-400 w-32 mb-0.5 flex items-end justify-center font-serif italic text-xs truncate">
                            {settings.principalName}
                          </div>
                          <span className="text-[9px] font-bold uppercase text-slate-600 block">Director Signature</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* BATCH PRINT MODE */}
          {batchPrintMode && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4">
              {filteredStudents.map((student) => (
                <div
                  key={student.id}
                  className={`printable-area bg-gradient-to-b ${themeConfig.gradient} text-white rounded-2xl p-5 shadow-lg border border-slate-700 flex flex-col justify-between h-[360px]`}
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="w-5 h-5 text-orange-400" />
                      <span className="text-xs font-bold font-serif">{settings.name}</span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-orange-400">{student.id}</span>
                  </div>

                  <div className="flex items-center gap-4 my-auto">
                    {renderAvatar(student, 'w-20 h-20', 'text-2xl')}
                    <div className="space-y-1 text-xs">
                      <h3 className="text-base font-bold text-white">{student.name}</h3>
                      <p className="text-slate-300">{student.className}</p>
                      <p className="text-slate-400 text-[11px]">{student.batchName}</p>
                      <p className="text-[11px] text-orange-300 font-semibold">
                        Emergency: {student.emergencyContact || student.parentPhone || student.phone}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-[10px] text-slate-400">
                    <span>Session {settings.currentSession}</span>
                    <span className="font-bold text-white">Authorized Digital PVC</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
