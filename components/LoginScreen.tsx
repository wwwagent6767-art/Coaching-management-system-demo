'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  GraduationCap,
  ShieldCheck,
  UserCheck,
  Users,
  BookOpen,
  Megaphone,
  IdCard,
  CreditCard,
  CalendarCheck,
  AlertCircle,
  RefreshCw,
  LogOut,
  CheckCircle2,
  ArrowRight,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';

export const LoginScreen: React.FC = () => {
  const {
    signInWithGoogle,
    applyAdminId,
    user,
    logout,
    refreshProfile,
    t,
    language,
    toggleLanguage,
    settings,
  } = useApp();

  const [adminId, setAdminId] = useState('');
  const [showAdminId, setShowAdminId] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleGoogleSignIn = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await signInWithGoogle(adminId);
      if (!res.success) {
        setError(res.message || 'Sign-in failed. Please try again.');
      }
    } catch {
      setError('Sign-in failed. Please check popup permissions and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApplyAdminId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminId.trim()) {
      setError('Please enter an Admin ID first.');
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await applyAdminId(adminId);
      if (!res.success) {
        setError(res.message || 'Admin ID did not match.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // If authenticated with Google, but role is still 'pending'
  if (user && user.role === 'pending') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex flex-col justify-center items-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 text-white shadow-2xl space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-xl font-black tracking-tight">Account Pending Verification</h2>
            <p className="text-xs text-slate-400 mt-1">
              Signed in as <strong className="text-orange-400">{user.email}</strong>
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-200 text-xs flex items-center gap-2 text-left">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-left text-xs text-slate-300 space-y-2">
            <p className="font-bold text-white">Portal Access Status:</p>
            <p>
              1. The Institute Administrator has been notified of your login attempt.
            </p>
            <p>
              2. Once the Administrator clicks <strong>Allow</strong> or reserves your email (<span className="text-orange-300 font-mono">{user.email}</span>), you will automatically enter your portal — or click <strong>Refresh Access</strong> below.
            </p>
          </div>

          <form onSubmit={handleApplyAdminId} className="space-y-2 text-left pt-1">
            <label htmlFor="pending-admin-id" className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider">
              Have an Admin ID?
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="pending-admin-id"
                  type={showAdminId ? 'text' : 'password'}
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder="Enter Admin ID"
                  className="w-full pl-9 pr-9 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminId((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Toggle Admin ID visibility"
                >
                  {showAdminId ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-orange-400 text-xs font-bold disabled:opacity-50"
              >
                Verify
              </button>
            </div>
          </form>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={refreshProfile}
              className="flex-1 py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Refresh Access</span>
            </button>
            <button
              onClick={logout}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 border border-slate-700"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.logout}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Decorative Glows */}
      <div className="absolute top-0 -left-40 w-96 h-96 bg-orange-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -right-40 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top right language switch */}
      <div className="absolute top-5 right-5 z-20">
        <button
          onClick={toggleLanguage}
          className="px-3.5 py-1.5 rounded-full bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold backdrop-blur-md transition-all shadow-md"
        >
          {language === 'en' ? '🇮🇳 हिन्दी में देखें' : '🇬🇧 Switch to English'}
        </button>
      </div>

      <div className="max-w-5xl w-full mx-auto relative z-10 space-y-8">
        {/* Brand Header */}
        <div className="text-center">
          <div className="inline-flex w-16 h-16 rounded-2xl bg-gradient-to-tr from-orange-600 via-orange-500 to-amber-400 items-center justify-center shadow-xl shadow-orange-500/20 mb-4 ring-4 ring-orange-500/20">
            <GraduationCap className="w-9 h-9 text-white" />
          </div>
          <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight font-serif">
            {settings?.name || 'EXPERT EDUCATION POINT'}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
            {settings?.tagline || t.tagline}
          </p>
          <div className="mt-3 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-[11px] font-semibold text-orange-400">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t.coachingManagementSystem} • Session {settings?.currentSession || '2026-2027'}</span>
          </div>
        </div>

        {/* Portal Overview Grid + Sign In Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Portals Showcase */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-slate-900/70 backdrop-blur-xl rounded-2xl p-5 border border-slate-800">
              <h2 className="text-xs font-bold uppercase tracking-widest text-orange-400 mb-4">
                Unified Coaching Institute Portals
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-orange-400 font-bold text-xs">
                    <ShieldCheck className="w-4 h-4" />
                    <span>{t.adminPortal}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Admissions, permanent ID management, email reservations, fee billing & receipts, and Firestore DB backups.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-blue-400 font-bold text-xs">
                    <UserCheck className="w-4 h-4" />
                    <span>{t.studentPortal}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Class timetable, PDF notes, classwork resources, interactive online tests, and official exam marksheets.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                    <Users className="w-4 h-4" />
                    <span>{t.parentPortal}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Real-time child attendance, online fee payments & history, exam performance, and assigned homework tracker.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                    <BookOpen className="w-4 h-4" />
                    <span>{t.homeworkPortal} & {t.announcementPortal}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Dedicated homework submissions & grading, institute notices, and printable PVC Digital ID Cards.
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                <span className="flex items-center gap-1"><CreditCard className="w-3.5 h-3.5 text-orange-400" /> Fee Receipts</span>
                <span className="flex items-center gap-1"><CalendarCheck className="w-3.5 h-3.5 text-emerald-400" /> Attendance Alerts</span>
                <span className="flex items-center gap-1"><IdCard className="w-3.5 h-3.5 text-blue-400" /> Digital ID Cards</span>
                <span className="flex items-center gap-1"><Megaphone className="w-3.5 h-3.5 text-amber-400" /> Notice Board</span>
              </div>
            </div>
          </div>

          {/* Right: Secure Sign-In Card with Admin ID Gate */}
          <div className="lg:col-span-5 bg-slate-900/90 backdrop-blur-xl py-7 px-6 sm:px-8 shadow-2xl rounded-2xl border border-slate-800">
            <div className="text-center mb-5">
              <h2 className="text-lg font-black text-white">Portal Sign In</h2>
              <p className="text-xs text-slate-400 mt-1">
                Enter an Admin ID for Administrator login, or leave blank for Student / Parent reserved email access.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleGoogleSignIn} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-id-input"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-300 mb-1.5"
                >
                  Admin ID <span className="text-slate-500 font-normal normal-case">(Optional — Administrators only)</span>
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-id-input"
                    type={showAdminId ? 'text' : 'password'}
                    value={adminId}
                    onChange={(e) => setAdminId(e.target.value)}
                    placeholder="Enter Admin ID (leave empty for Student/Parent)"
                    autoComplete="off"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminId((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    aria-label="Toggle Admin ID visibility"
                  >
                    {showAdminId ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-3 py-3.5 px-4 rounded-xl shadow-lg text-sm font-bold text-slate-900 bg-white hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 transition-all disabled:opacity-50"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                </svg>
                <span>{isSubmitting ? t.loading : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4 text-orange-600" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-800 space-y-2.5 text-[11px] text-slate-400">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-slate-200">Admin ID & Alerts:</strong> Entering the valid Admin ID grants Administrator access. Every login attempt notifies Admins in real time.
                </p>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  <strong className="text-slate-200">Reserved Email Auto-Login:</strong> Admins, Students, and Parents whose emails are reserved by an Administrator sign in directly without an Admin ID or approval wait.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
