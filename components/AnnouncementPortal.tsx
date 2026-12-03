'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { Announcement } from '@/lib/types';
import {
  listAnnouncements,
  saveAnnouncement,
  deleteAnnouncement,
  toggleAnnouncementPin,
  triggerFileDownload,
  formatTimestamp,
} from '@/lib/firestore-service';
import {
  PlusCircle,
  Calendar,
  AlertTriangle,
  Megaphone,
  Trash2,
  Edit2,
  X,
  Users,
  CheckCircle2,
  Info,
  Pin,
  Search,
  Download,
} from 'lucide-react';

interface AnnouncementPortalProps {
  isAddModalOpen?: boolean;
  onCloseAddModal?: () => void;
}

export const AnnouncementPortal: React.FC<AnnouncementPortalProps> = ({
  isAddModalOpen = false,
  onCloseAddModal,
}) => {
  const { t, user, setNotifyMessage } = useApp();

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [audienceFilter, setAudienceFilter] = useState<'all_roles' | 'all' | 'students' | 'parents'>('all_roles');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'Normal' | 'High' | 'Urgent'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [showFormModal, setShowFormModal] = useState(isAddModalOpen);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    content: '',
    category: 'General' as Announcement['category'],
    targetRole: 'all' as Announcement['targetRole'],
    priority: 'Normal' as Announcement['priority'],
  });

  useEffect(() => {
    if (isAddModalOpen) {
      setEditingNoticeId(null);
      setForm({ title: '', content: '', category: 'General', targetRole: 'all', priority: 'Normal' });
      setShowFormModal(true);
    }
  }, [isAddModalOpen]);

  const loadAnnouncements = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const list = await listAnnouncements(user.role);
      const safeList = [...(list || [])];
      safeList.sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) {
          return b.pinned ? 1 : -1;
        }
        return (b.publishedAt?.seconds || 0) - (a.publishedAt?.seconds || 0);
      });
      setAnnouncements(safeList);
    } catch (err) {
      console.error('Failed to load announcements', err);
      setNotifyMessage({ type: 'error', text: 'Failed to load announcements' });
    } finally {
      setLoading(false);
    }
  }, [user, setNotifyMessage]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  const visibleAnnouncements = announcements.filter((ann) => {
    if (categoryFilter !== 'all' && ann.category !== categoryFilter) return false;
    if (audienceFilter !== 'all_roles' && ann.targetRole !== audienceFilter) return false;
    if (priorityFilter !== 'all' && ann.priority !== priorityFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return ann.title.toLowerCase().includes(q) || ann.content.toLowerCase().includes(q);
    }
    return true;
  });

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    try {
      setSaving(true);
      await saveAnnouncement(
        {
          ...form,
          publishedBy: user.name,
        },
        editingNoticeId || undefined
      );
      setNotifyMessage({
        type: 'success',
        text: editingNoticeId ? 'Announcement updated!' : 'Notice published and broadcasted!',
      });
      setShowFormModal(false);
      setEditingNoticeId(null);
      if (onCloseAddModal) onCloseAddModal();
      setForm({ title: '', content: '', category: 'General', targetRole: 'all', priority: 'Normal' });
      await loadAnnouncements();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error saving announcement' });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenEdit = (ann: Announcement) => {
    setEditingNoticeId(ann.id);
    setForm({
      title: ann.title,
      content: ann.content,
      category: ann.category,
      targetRole: ann.targetRole,
      priority: ann.priority,
    });
    setShowFormModal(true);
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteAnnouncement(id);
      setNotifyMessage({ type: 'success', text: 'Notice removed permanently' });
      await loadAnnouncements();
    } catch {
      setNotifyMessage({ type: 'error', text: 'Error deleting notice' });
    }
  };

  const handleTogglePin = async (ann: Announcement) => {
    try {
      const nextPinned = !ann.pinned;
      await toggleAnnouncementPin(ann.id, nextPinned);
      setNotifyMessage({
        type: 'success',
        text: nextPinned ? 'Notice pinned to top!' : 'Notice unpinned.',
      });
      await loadAnnouncements();
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to update pin status' });
    }
  };

  const handleDownloadCircular = (ann: Announcement) => {
    const content = [
      'EXPERT EDUCATION POINT - OFFICIAL NOTICE CIRCULAR',
      `Notice ID: ${ann.id}`,
      `Date: ${new Date(formatTimestamp(ann.publishedAt)).toLocaleDateString()}`,
      `Category: ${ann.category} | Priority: ${ann.priority}`,
      `Audience: ${ann.targetRole}`,
      '--------------------------------------------------',
      ann.title.toUpperCase(),
      '',
      ann.content,
      '',
      `Issued By: ${ann.publishedBy}`,
    ].join('\n');
    triggerFileDownload(`Circular_${ann.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}.txt`, '', content);
    setNotifyMessage({ type: 'success', text: 'Official circular downloaded!' });
  };

  const getPriorityBadge = (priority: Announcement['priority']) => {
    switch (priority) {
      case 'Urgent':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-100 text-red-700 animate-pulse">
            <AlertTriangle className="w-3 h-3 text-red-600" />
            Urgent Notice
          </span>
        );
      case 'High':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
            High Priority
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 text-slate-600">
            General
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>{t.announcementsTitle}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              {visibleAnnouncements.length} Published
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Official institute notices, exam schedules, holiday breaks, and targeted broadcasts for students & parents
          </p>
        </div>

        {user?.role === 'admin' && (
          <button
            onClick={() => {
              setEditingNoticeId(null);
              setForm({ title: '', content: '', category: 'General', targetRole: 'all', priority: 'Normal' });
              setShowFormModal(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.createAnnouncement}</span>
          </button>
        )}
      </div>

      {/* Search, Audience & Category Filters */}
      <div className="space-y-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search announcements..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <select
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
          >
            <option value="all_roles">Audience: All Roles</option>
            <option value="all">Public Broadcast</option>
            <option value="students">Students Only</option>
            <option value="parents">Parents Only</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
          >
            <option value="all">Priority: All Levels</option>
            <option value="Urgent">Urgent Only</option>
            <option value="High">High Priority</option>
            <option value="Normal">Normal</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="font-bold text-slate-500 uppercase tracking-wider text-[11px] mr-1">Category:</span>
          {['all', 'General', 'Exam', 'Holiday', 'Urgent', 'Academic'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                categoryFilter === cat
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat === 'all' ? t.all : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Notices Feed */}
      <div className="space-y-4">
        {loading ? (
          <div className="py-12 text-center text-slate-400">{t.loading}</div>
        ) : visibleAnnouncements.length === 0 ? (
          <div className="py-12 text-center bg-white rounded-2xl border border-slate-200 p-8 text-slate-400">
            <Megaphone className="w-10 h-10 mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-medium">No announcements published yet.</p>
          </div>
        ) : (
          visibleAnnouncements.map((ann) => (
            <div
              key={ann.id}
              className={`bg-white rounded-2xl p-5 shadow-sm border transition-all ${
                ann.pinned
                  ? 'border-orange-300 ring-1 ring-orange-200 bg-orange-50/20'
                  : ann.priority === 'Urgent'
                  ? 'border-red-200 bg-red-50/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  {ann.pinned && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-orange-600 text-white">
                      <Pin className="w-3 h-3" /> Pinned
                    </span>
                  )}
                  {getPriorityBadge(ann.priority)}
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-orange-100 text-orange-800">
                    {ann.category}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    Target:{' '}
                    {ann.targetRole === 'all'
                      ? 'All (Students & Parents)'
                      : ann.targetRole === 'students'
                      ? 'Students Only'
                      : 'Parents Only'}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{new Date(formatTimestamp(ann.publishedAt)).toLocaleDateString()}</span>
                  <button
                    type="button"
                    onClick={() => handleDownloadCircular(ann)}
                    className="p-1 rounded text-slate-500 hover:text-orange-600 transition-colors"
                    title="Download Official Circular"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {user?.role === 'admin' && (
                    <div className="flex items-center gap-1 ml-1">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(ann)}
                        className={`p-1 rounded transition-colors ${
                          ann.pinned ? 'text-orange-600 bg-orange-100' : 'text-slate-400 hover:text-orange-600'
                        }`}
                        title={ann.pinned ? 'Unpin Notice' : 'Pin Notice to Top'}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleOpenEdit(ann)}
                        className="p-1 rounded text-slate-400 hover:text-blue-600 transition-colors"
                        title="Edit Announcement"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteAnnouncement(ann.id)}
                        className="p-1 rounded text-slate-400 hover:text-red-600 transition-colors"
                        title="Delete Announcement"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{ann.title}</h3>
                <p className="text-xs sm:text-sm text-slate-700 mt-2 leading-relaxed whitespace-pre-line">
                  {ann.content}
                </p>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span>
                    Issued by: <strong className="text-slate-600">{ann.publishedBy}</strong>
                  </span>
                  <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified Official Notice
                  </span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* CREATE / EDIT ANNOUNCEMENT MODAL */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                {editingNoticeId ? t.editAnnouncement : t.createAnnouncement}
              </h3>
              <button
                onClick={() => {
                  setShowFormModal(false);
                  if (onCloseAddModal) onCloseAddModal();
                }}
                className="p-1 rounded hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notice Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as Announcement['category'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="General">General</option>
                    <option value="Exam">Exam Schedule</option>
                    <option value="Holiday">Holiday Notice</option>
                    <option value="Urgent">Urgent Alert</option>
                    <option value="Academic">Academic Notice</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Audience</label>
                  <select
                    value={form.targetRole}
                    onChange={(e) => setForm({ ...form, targetRole: e.target.value as Announcement['targetRole'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="all">All (Everyone)</option>
                    <option value="students">Students Only</option>
                    <option value="parents">Parents Only</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as Announcement['priority'] })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Announcement Content *</label>
                <textarea
                  rows={4}
                  required
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 text-[11px] flex items-center gap-2">
                <Info className="w-4 h-4 shrink-0 text-orange-600" />
                <span>Notice will be persisted in Firestore and delivered to targeted in-app notification centers.</span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowFormModal(false);
                    if (onCloseAddModal) onCloseAddModal();
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-orange-600 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingNoticeId ? 'Save Changes' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
