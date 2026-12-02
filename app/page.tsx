'use client';

import React, { useState } from 'react';
import { AppProvider, useApp } from '@/context/AppContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Header } from '@/components/Header';
import { Sidebar } from '@/components/Sidebar';
import { LoginScreen } from '@/components/LoginScreen';
import { AdminDashboard } from '@/components/AdminDashboard';
import { StudentManagement } from '@/components/StudentManagement';
import { FeeManagement } from '@/components/FeeManagement';
import { AttendanceManagement } from '@/components/AttendanceManagement';
import { HomeworkPortal } from '@/components/HomeworkPortal';
import { AnnouncementPortal } from '@/components/AnnouncementPortal';
import { StudentLearningPortal } from '@/components/StudentLearningPortal';
import { ParentPortal } from '@/components/ParentPortal';
import { DigitalIdCard } from '@/components/DigitalIdCard';
import { AdminSettings } from '@/components/AdminSettings';
import { PasswordResetModal } from '@/components/PasswordResetModal';
import { Student } from '@/lib/types';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

function MainApp() {
  const { user, activeTab, setActiveTab, isLoading, notifyMessage, setNotifyMessage } = useApp();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  // Quick Action triggers
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [isRecordFeeOpen, setIsRecordFeeOpen] = useState(false);
  const [isNewAnnouncementOpen, setIsNewAnnouncementOpen] = useState(false);
  const [selectedStudentForIdCard, setSelectedStudentForIdCard] = useState<Student | null>(null);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 rounded-xl bg-orange-600 animate-spin flex items-center justify-center font-bold text-lg mb-4">
          EEP
        </div>
        <p className="text-sm font-semibold tracking-wide text-slate-400">
          Loading Expert Education Point...
        </p>
      </div>
    );
  }

  if (!user || user.role === 'pending') {
    return <LoginScreen />;
  }

  const renderActiveTab = () => {
    switch (activeTab) {
      case 'dashboard':
        if (user.role === 'admin') {
          return (
            <AdminDashboard
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenAddStudent={() => {
                setActiveTab('students');
                setIsAddStudentOpen(true);
              }}
              onOpenRecordFee={() => {
                setActiveTab('fees');
                setIsRecordFeeOpen(true);
              }}
              onOpenNewAnnouncement={() => {
                setActiveTab('announcements');
                setIsNewAnnouncementOpen(true);
              }}
            />
          );
        }
        if (user.role === 'student') {
          return (
            <StudentLearningPortal
              onOpenIdCard={(stu) => {
                setSelectedStudentForIdCard(stu);
                setActiveTab('idcards');
              }}
              onNavigateToHomework={() => setActiveTab('homework')}
            />
          );
        }
        return (
          <ParentPortal
            onOpenIdCard={(stu) => {
              setSelectedStudentForIdCard(stu);
              setActiveTab('idcards');
            }}
            onNavigateToAnnouncements={() => setActiveTab('announcements')}
          />
        );

      case 'students':
        return (
          <StudentManagement
            onSelectStudentForIdCard={(stu) => {
              setSelectedStudentForIdCard(stu);
              setActiveTab('idcards');
            }}
            isAddModalOpen={isAddStudentOpen}
            onCloseAddModal={() => setIsAddStudentOpen(false)}
          />
        );

      case 'fees':
        return (
          <FeeManagement
            isRecordFeeOpen={isRecordFeeOpen}
            onCloseRecordFee={() => setIsRecordFeeOpen(false)}
          />
        );

      case 'attendance':
        return <AttendanceManagement />;

      case 'homework':
        return <HomeworkPortal />;

      case 'announcements':
        return (
          <AnnouncementPortal
            isAddModalOpen={isNewAnnouncementOpen}
            onCloseAddModal={() => setIsNewAnnouncementOpen(false)}
          />
        );

      case 'idcards':
        return <DigitalIdCard initialStudent={selectedStudentForIdCard} />;

      case 'learning':
        return (
          <StudentLearningPortal
            onOpenIdCard={(stu) => {
              setSelectedStudentForIdCard(stu);
              setActiveTab('idcards');
            }}
            onNavigateToHomework={() => setActiveTab('homework')}
          />
        );

      case 'parent':
        return (
          <ParentPortal
            onOpenIdCard={(stu) => {
              setSelectedStudentForIdCard(stu);
              setActiveTab('idcards');
            }}
            onNavigateToAnnouncements={() => setActiveTab('announcements')}
          />
        );

      case 'settings':
        return <AdminSettings />;

      default:
        if (user.role === 'student') {
          return (
            <StudentLearningPortal
              onOpenIdCard={(stu) => {
                setSelectedStudentForIdCard(stu);
                setActiveTab('idcards');
              }}
              onNavigateToHomework={() => setActiveTab('homework')}
            />
          );
        }
        if (user.role === 'parent') {
          return (
            <ParentPortal
              onOpenIdCard={(stu) => {
                setSelectedStudentForIdCard(stu);
                setActiveTab('idcards');
              }}
              onNavigateToAnnouncements={() => setActiveTab('announcements')}
            />
          );
        }
        return (
          <AdminDashboard
            onNavigate={(tab) => setActiveTab(tab)}
            onOpenAddStudent={() => {
              setActiveTab('students');
              setIsAddStudentOpen(true);
            }}
            onOpenRecordFee={() => {
              setActiveTab('fees');
              setIsRecordFeeOpen(true);
            }}
            onOpenNewAnnouncement={() => {
              setActiveTab('announcements');
              setIsNewAnnouncementOpen(true);
            }}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-100/90 text-slate-900 font-sans flex flex-col">
      {/* Top Header */}
      <Header
        onOpenPasswordModal={() => setPasswordModalOpen(true)}
        onToggleMobileNav={() => setMobileNavOpen(!mobileNavOpen)}
        mobileNavOpen={mobileNavOpen}
      />

      {/* Main Body with Sidebar */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-full">
          {renderActiveTab()}
        </main>
      </div>

      {/* Global Toast Alert */}
      {notifyMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-semibold transition-all border bg-slate-900 text-white border-slate-800">
          {notifyMessage.type === 'success' && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          {notifyMessage.type === 'error' && (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          {notifyMessage.type === 'info' && (
            <Info className="w-4 h-4 text-orange-400 shrink-0" />
          )}
          <span>{notifyMessage.text}</span>
          <button
            onClick={() => setNotifyMessage(null)}
            className="ml-2 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Account Security Modal */}
      <PasswordResetModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />
    </div>
  );
}

export default function Page() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainApp />
      </AppProvider>
    </ErrorBoundary>
  );
}
