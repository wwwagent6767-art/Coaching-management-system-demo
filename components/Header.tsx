'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  GraduationCap,
  Languages,
  Bell,
  LogOut,
  ShieldCheck,
  UserCheck,
  Users,
  ChevronDown,
  Menu,
  X,
  CheckCheck,
  UserPlus,
} from 'lucide-react';
import { approvePendingLoginRequest } from '@/lib/firestore-service';
import { InAppNotification } from '@/lib/types';

interface HeaderProps {
  onOpenPasswordModal: () => void;
  onToggleMobileNav?: () => void;
  mobileNavOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenPasswordModal,
  onToggleMobileNav,
  mobileNavOpen,
}) => {
  const {
    user,
    logout,
    language,
    toggleLanguage,
    t,
    notifications,
    unreadCount,
    markNotificationsRead,
    setActiveTab,
    settings,
    setNotifyMessage,
  } = useApp();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, 'student' | 'parent' | 'admin'>>({});
  const [allowingNotifId, setAllowingNotifId] = useState<string | null>(null);

  const handleAllowFromNotification = async (
    n: InAppNotification,
    requesterEmail: string,
    overrideRole?: 'student' | 'parent' | 'admin'
  ) => {
    if (!user || user.role !== 'admin') return;
    const chosenRole = overrideRole || selectedRoles[n.id] || 'student';
    try {
      setAllowingNotifId(n.id);
      await approvePendingLoginRequest({
        uid: n.requesterUid,
        email: requesterEmail,
        displayName: n.requesterName,
        role: chosenRole,
        notificationId: n.id,
        attemptId: n.attemptId,
        actorUid: user.uid,
        actorName: user.name,
      });
      setNotifyMessage({
        type: 'success',
        text: `Allowed ${requesterEmail} as ${chosenRole.toUpperCase()}! They can now access the portal.`,
      });
    } catch (err: any) {
      setNotifyMessage({
        type: 'error',
        text: err?.message || 'Failed to allow login request.',
      });
    } finally {
      setAllowingNotifId(null);
    }
  };

  const getRoleBadge = () => {
    if (!user) return null;
    switch (user.role) {
      case 'admin':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-500/10 text-orange-600 border border-orange-200">
            <ShieldCheck className="w-3.5 h-3.5 text-orange-500" />
            {t.admin}
          </span>
        );
      case 'student':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-700 border border-blue-200">
            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
            {t.student} {user.studentId ? `(${user.studentId})` : ''}
          </span>
        );
      case 'parent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 border border-emerald-200">
            <Users className="w-3.5 h-3.5 text-emerald-600" />
            {t.parent}
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <header className="no-print sticky top-0 z-40 bg-slate-900 text-white shadow-lg border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          {/* Brand & Logo */}
          <div className="flex items-center gap-3">
            {user && (
              <button
                onClick={onToggleMobileNav}
                className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none"
                aria-label="Toggle Navigation"
              >
                {mobileNavOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            )}

            <div
              className="flex items-center gap-3 cursor-pointer group"
              onClick={() => setActiveTab('dashboard')}
            >
              {settings?.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.name}
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl object-cover border border-orange-500 shadow-md"
                />
              ) : (
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-tr from-orange-600 via-orange-500 to-amber-400 flex items-center justify-center shadow-md shadow-orange-500/20 group-hover:scale-105 transition-transform">
                  <GraduationCap className="w-6 h-6 sm:w-7 sm:h-7 text-white" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-xl font-black tracking-tight text-white font-serif">
                    {settings?.name || 'EXPERT EDUCATION POINT'}
                  </span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-400 hidden sm:block truncate max-w-[320px] sm:max-w-md">
                  {settings?.tagline || t.tagline}
                </p>
              </div>
            </div>
          </div>

          {/* Right Header Utilities */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Switcher */}
            <button
              onClick={toggleLanguage}
              className="flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium transition-colors"
              title="Toggle Hindi / English"
            >
              <Languages className="w-3.5 h-3.5 text-orange-400" />
              <span>{language === 'en' ? 'हिन्दी' : 'English'}</span>
            </button>

            {/* Notifications Dropdown */}
            {user && user.role !== 'pending' && (
              <div className="relative">
                <button
                  onClick={() => {
                    setShowNotifications(!showNotifications);
                    setShowUserMenu(false);
                  }}
                  className="relative p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 focus:outline-none"
                  aria-label="View Notifications"
                >
                  <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-slate-300" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 sm:h-5 sm:w-5 items-center justify-center rounded-full bg-orange-600 text-[10px] font-bold text-white ring-2 ring-slate-900 animate-pulse">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-2xl py-2 text-slate-800 border border-slate-200 z-50">
                    <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{t.navNotifications}</span>
                        {unreadCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700">
                            {unreadCount} new
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => markNotificationsRead()}
                        className="text-xs text-orange-600 hover:text-orange-700 font-medium flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">
                          No notifications yet
                        </div>
                      ) : (
                        notifications.slice(0, 15).map((n) => {
                          const extractedEmail =
                            (n.requesterEmail || n.title.match(/\(([^)]+@[^)]+)\)/)?.[1] || '').trim().toLowerCase();
                          const isPendingLoginAlert =
                            user.role === 'admin' &&
                            n.type === 'system' &&
                            Boolean(extractedEmail) &&
                            (n.actionStatus === 'pending' ||
                              (!n.actionStatus && n.message.includes('Pending Verification')));
                          const chosenRole = selectedRoles[n.id] || 'student';

                          return (
                            <div
                              key={n.id}
                              onClick={() => markNotificationsRead(n.id)}
                              className={`p-3 text-left hover:bg-slate-50 transition-colors cursor-pointer ${
                                !n.read ? 'bg-orange-50/40' : ''
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-slate-800">{n.title}</p>
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600 mt-1">{n.message}</p>

                              {isPendingLoginAlert && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-2.5 pt-2 border-t border-slate-200/80 space-y-1.5"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <select
                                      value={chosenRole}
                                      onChange={(e) =>
                                        setSelectedRoles((prev) => ({
                                          ...prev,
                                          [n.id]: e.target.value as 'student' | 'parent' | 'admin',
                                        }))
                                      }
                                      disabled={allowingNotifId === n.id}
                                      className="flex-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-800"
                                    >
                                      <option value="student">Role: Student</option>
                                      <option value="parent">Role: Parent</option>
                                      <option value="admin">Role: Admin</option>
                                    </select>
                                    <button
                                      type="button"
                                      disabled={allowingNotifId === n.id}
                                      onClick={() => handleAllowFromNotification(n, extractedEmail)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm disabled:opacity-50"
                                    >
                                      <UserPlus className="w-3 h-3" />
                                      <span>{allowingNotifId === n.id ? 'Allowing...' : 'Allow'}</span>
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={allowingNotifId === n.id}
                                    onClick={() => handleAllowFromNotification(n, extractedEmail, 'admin')}
                                    className="w-full py-1 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 shadow-sm disabled:opacity-50"
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    <span>{allowingNotifId === n.id ? 'Promoting...' : 'Allow as Admin'}</span>
                                  </button>
                                </div>
                              )}

                              {n.actionStatus && n.actionStatus !== 'pending' && (
                                <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">
                                  Allowed as {n.actionStatus.replace('allowed_', '')}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* User Profile & Role Info */}
            {user && (
              <div className="relative">
                <button
                  onClick={() => {
                    setShowUserMenu(!showUserMenu);
                    setShowNotifications(false);
                  }}
                  className="flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-left transition-colors"
                >
                  {user.photoUrl ? (
                    <img
                      src={user.photoUrl}
                      alt={user.name}
                      className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-slate-600"
                    />
                  ) : (
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-tr from-orange-600 to-amber-500 flex items-center justify-center font-bold text-xs text-white">
                      {user.name.charAt(0)}
                    </div>
                  )}
                  <div className="hidden lg:block text-left">
                    <p className="text-xs font-bold text-white truncate max-w-[120px]">{user.name}</p>
                    <p className="text-[10px] text-orange-400 capitalize">{user.role}</p>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {showUserMenu && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-2xl py-2 text-slate-800 border border-slate-200 z-50">
                    <div className="px-4 py-3 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900">{user.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                      <div className="mt-2">{getRoleBadge()}</div>
                    </div>

                    <button
                      onClick={() => {
                        onOpenPasswordModal();
                        setShowUserMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-xs text-slate-700"
                    >
                      <ShieldCheck className="w-4 h-4 text-slate-400" />
                      <span>Account Security</span>
                    </button>

                    <button
                      onClick={() => {
                        logout();
                        setShowUserMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-red-50 flex items-center gap-2.5 text-xs text-red-600 border-t border-slate-100 font-medium"
                    >
                      <LogOut className="w-4 h-4 text-red-500" />
                      {t.logout}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
