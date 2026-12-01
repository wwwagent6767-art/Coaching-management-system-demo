'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { ShieldCheck, X, RefreshCw, ExternalLink, CheckCircle2 } from 'lucide-react';

interface PasswordResetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PasswordResetModal: React.FC<PasswordResetModalProps> = ({ isOpen, onClose }) => {
  const { user, refreshProfile, setNotifyMessage, t } = useApp();
  const [refreshing, setRefreshing] = useState(false);

  if (!isOpen || !user) return null;

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await refreshProfile();
      setNotifyMessage({ type: 'success', text: 'Account permissions synchronized from Firestore.' });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-orange-600" />
            <h3 className="text-base font-bold text-slate-900">Account Security & Access</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Protected by Google Authentication</p>
            <p className="text-[11px] text-emerald-700 mt-0.5">
              Your login session is verified via Google OAuth & Firebase Security Rules. Passwords and 2-Step Verification are managed securely through your Google Account.
            </p>
          </div>
        </div>

        <div className="space-y-2 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div className="flex justify-between">
            <span className="text-slate-500">Account Name:</span>
            <strong className="text-slate-900">{user.name}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Verified Email:</span>
            <strong className="text-slate-900 font-mono">{user.email}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Assigned Role:</span>
            <strong className="text-orange-600 uppercase">{user.role}</strong>
          </div>
          {user.studentId && (
            <div className="flex justify-between">
              <span className="text-slate-500">Linked Student ID:</span>
              <strong className="text-slate-900 font-mono">{user.studentId}</strong>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row justify-between gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Syncing...' : 'Refresh Permissions'}</span>
          </button>

          <div className="flex items-center gap-2 justify-end">
            <a
              href="https://myaccount.google.com/security"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <span>Google Security</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold"
            >
              {t.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
