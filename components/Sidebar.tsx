'use client';

import React from 'react';
import { useApp } from '@/context/AppContext';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  CalendarCheck,
  BookOpen,
  Bell,
  IdCard,
  Settings,
  X,
  LogOut,
  GraduationCap,
  UserCheck,
} from 'lucide-react';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const { user, activeTab, setActiveTab, t, logout } = useApp();

  if (!user || user.role === 'pending') return null;

  const getNavItems = () => {
    switch (user.role) {
      case 'admin':
        return [
          { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
          { id: 'students', label: t.navStudents, icon: Users },
          { id: 'fees', label: t.navFees, icon: CreditCard },
          { id: 'attendance', label: t.navAttendance, icon: CalendarCheck },
          { id: 'homework', label: t.homeworkPortal, icon: BookOpen },
          { id: 'announcements', label: t.announcementPortal, icon: Bell },
          { id: 'idcards', label: t.navIdCards, icon: IdCard },
          { id: 'learning', label: t.studentPortal, icon: GraduationCap },
          { id: 'parent', label: t.parentPortal, icon: UserCheck },
          { id: 'settings', label: t.navSettings, icon: Settings },
        ];
      case 'student':
        return [
          { id: 'dashboard', label: t.studentPortal, icon: GraduationCap },
          { id: 'homework', label: t.homeworkPortal, icon: BookOpen },
          { id: 'announcements', label: t.announcementPortal, icon: Bell },
          { id: 'idcards', label: t.navIdCards, icon: IdCard },
          { id: 'fees', label: 'Fee History', icon: CreditCard },
        ];
      case 'parent':
        return [
          { id: 'dashboard', label: t.parentPortal, icon: UserCheck },
          { id: 'fees', label: 'Fee Status & Pay Online', icon: CreditCard },
          { id: 'homework', label: t.homeworkPortal, icon: BookOpen },
          { id: 'announcements', label: t.announcementPortal, icon: Bell },
          { id: 'idcards', label: t.navIdCards, icon: IdCard },
        ];
      default:
        return [];
    }
  };

  const navItems = getNavItems();

  const handleSelectTab = (id: string) => {
    setActiveTab(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm md:hidden"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`no-print fixed md:sticky top-16 sm:top-20 z-40 h-[calc(100vh-4rem)] sm:h-[calc(100vh-5rem)] w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col justify-between py-4 px-3 transition-transform duration-300 md:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-1 overflow-y-auto">
          <div className="flex md:hidden items-center justify-between px-3 py-2 text-slate-400 border-b border-slate-800 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Navigation</span>
            <button onClick={onCloseMobile} className="p-1 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-3 py-1 mb-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
              {user.role === 'admin'
                ? 'All Institute Portals'
                : user.role === 'student'
                ? 'Student Workspace'
                : 'Parent Workspace'}
            </span>
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-orange-600 text-white shadow-md shadow-orange-600/20 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-800 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px]">
            <p className="font-bold text-white truncate">{user.name}</p>
            <p className="text-orange-400 font-mono text-[10px] truncate">{user.role.toUpperCase()} ACCOUNT</p>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>
    </>
  );
};
