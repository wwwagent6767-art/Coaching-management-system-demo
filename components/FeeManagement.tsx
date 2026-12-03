'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '@/context/AppContext';
import { FeeRecord, Student } from '@/lib/types';
import {
  listFees,
  listStudents,
  createFeeRecord,
  updateFeePayment,
  deleteFeeRecord,
  createNotification,
  triggerFileDownload,
  bulkGenerateMonthlyFees,
} from '@/lib/firestore-service';
import {
  CreditCard,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  Printer,
  Send,
  PlusCircle,
  X,
  DollarSign,
  Download,
  Trash2,
  BarChart3,
  MessageCircle,
  Mail,
  Layers,
} from 'lucide-react';

interface FeeManagementProps {
  isRecordFeeOpen?: boolean;
  onCloseRecordFee?: () => void;
}

export const FeeManagement: React.FC<FeeManagementProps> = ({
  isRecordFeeOpen = false,
  onCloseRecordFee,
}) => {
  const { t, user, settings, setNotifyMessage } = useApp();

  const [fees, setFees] = useState<FeeRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'ledger' | 'reports'>('ledger');

  // Modals
  const [showCollectModal, setShowCollectModal] = useState(isRecordFeeOpen);
  const [showBulkGenerateModal, setShowBulkGenerateModal] = useState(false);
  const [bulkMonth, setBulkMonth] = useState(
    new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' })
  );
  const [bulkDueDate, setBulkDueDate] = useState(
    `${new Date().toISOString().slice(0, 8)}${String(settings?.feeDeadlineDay || 10).padStart(2, '0')}`
  );
  const [bulkClassFilter, setBulkClassFilter] = useState('all');
  const [selectedReceipt, setSelectedReceipt] = useState<FeeRecord | null>(null);
  const [collectBalanceFee, setCollectBalanceFee] = useState<FeeRecord | null>(null);
  const [balancePayAmount, setBalancePayAmount] = useState<number>(0);
  const [balancePayMode, setBalancePayMode] = useState<FeeRecord['paymentMode']>('UPI');
  const [balanceTxRef, setBalanceTxRef] = useState('');
  const [balanceNotes, setBalanceNotes] = useState('Balance collected');

  const [collectForm, setCollectForm] = useState({
    studentId: '',
    feeFrequency: 'Monthly' as 'Monthly' | 'Quarterly' | 'Custom',
    title: 'Monthly Tuition Fee',
    month: new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
    dueDate: `${new Date().toISOString().slice(0, 8)}${String(settings?.feeDeadlineDay || 10).padStart(2, '0')}`,
    tuitionFee: 3000,
    examFee: 0,
    studyMaterialFee: 0,
    otherCharges: 0,
    discountAmount: 0,
    paidAmount: 3000,
    paymentMode: 'UPI' as FeeRecord['paymentMode'],
    transactionRef: '',
    notes: 'Fee payment recorded',
  });

  useEffect(() => {
    setShowCollectModal(isRecordFeeOpen);
  }, [isRecordFeeOpen]);

  const loadFeeData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const [feeList, stuList] = await Promise.all([
        listFees(user.role, user.email),
        listStudents(user.role, user.email),
      ]);
      const safeFeeList = [...(feeList || [])];
      safeFeeList.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setFees(safeFeeList);
      setStudents(stuList || []);

      if (stuList.length > 0) {
        const first = stuList[0];
        const fs = settings.feeStructures.find((f) => f.classId === first.classId);
        const monthly = fs?.tuitionFeeMonthly || 3000;
        setCollectForm((prev) =>
          prev.studentId
            ? prev
            : {
                ...prev,
                studentId: first.id,
                tuitionFee: monthly,
                paidAmount: monthly,
              }
        );
      }
    } catch (err) {
      console.error('Failed to load fees', err);
      setNotifyMessage({ type: 'error', text: 'Failed to load fee records' });
    } finally {
      setLoading(false);
    }
  }, [user, settings.feeStructures, setNotifyMessage]);

  useEffect(() => {
    loadFeeData();
  }, [loadFeeData]);

  const applyFrequencyAndStudent = (sId: string, freq: 'Monthly' | 'Quarterly' | 'Custom') => {
    const stu = students.find((s) => s.id === sId);
    const fs = stu ? settings.feeStructures.find((f) => f.classId === stu.classId) : undefined;
    const baseMonthly = fs?.tuitionFeeMonthly || 3000;
    const multiplier = freq === 'Quarterly' ? 3 : 1;
    const tuition = baseMonthly * multiplier;
    const exam = freq === 'Quarterly' ? fs?.examFee || 0 : 0;
    const material = 0;
    const total = tuition + exam + material;

    setCollectForm((prev) => ({
      ...prev,
      studentId: sId,
      feeFrequency: freq,
      title:
        freq === 'Quarterly'
          ? 'Quarterly Tuition & Exam Fee'
          : freq === 'Custom'
          ? 'Custom Coaching Fee Package'
          : 'Monthly Tuition Fee',
      tuitionFee: tuition,
      examFee: exam,
      studyMaterialFee: material,
      otherCharges: 0,
      discountAmount: 0,
      paidAmount: total,
    }));
  };

  const computedTotal =
    Number(collectForm.tuitionFee || 0) +
    Number(collectForm.examFee || 0) +
    Number(collectForm.studyMaterialFee || 0) +
    Number(collectForm.otherCharges || 0);
  const netPayable = Math.max(0, computedTotal - Number(collectForm.discountAmount || 0));

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const student = students.find((s) => s.id === collectForm.studentId);
    if (!student) {
      setNotifyMessage({ type: 'error', text: 'Please select an enrolled student first' });
      return;
    }

    try {
      setSaving(true);
      const paid = Math.min(netPayable, Math.max(0, Number(collectForm.paidAmount || 0)));
      const pending = Math.max(0, netPayable - paid);
      const today = new Date().toISOString().slice(0, 10);
      const isPastDue = pending > 0 && collectForm.dueDate < today;
      const status: FeeRecord['status'] =
        pending === 0 ? 'Paid' : isPastDue ? 'Overdue' : paid > 0 ? 'Partial' : 'Pending';

      const created = await createFeeRecord(
        {
          studentId: student.id,
          studentName: student.name,
          studentEmail: student.email || '',
          parentEmail: student.parentEmail || '',
          classId: student.classId,
          className: student.className,
          batchName: student.batchName,
          title: collectForm.title,
          feeFrequency: collectForm.feeFrequency,
          month: collectForm.month,
          dueDate: collectForm.dueDate,
          totalAmount: computedTotal,
          paidAmount: paid,
          discountAmount: Number(collectForm.discountAmount || 0),
          pendingAmount: pending,
          status,
          paymentDate: paid > 0 ? today : '',
          paymentMode: paid > 0 ? collectForm.paymentMode : 'Pending',
          transactionRef: collectForm.transactionRef || (paid > 0 ? `TXN-${Date.now().toString().slice(-6)}` : ''),
          tuitionFee: Number(collectForm.tuitionFee || 0),
          examFee: Number(collectForm.examFee || 0),
          studyMaterialFee: Number(collectForm.studyMaterialFee || 0),
          otherCharges: Number(collectForm.otherCharges || 0),
          notes: collectForm.notes,
          collectedBy: user.name,
        },
        user.name
      );

      setNotifyMessage({ type: 'success', text: `Fee receipt ${created.receiptNumber} saved!` });
      setShowCollectModal(false);
      if (onCloseRecordFee) onCloseRecordFee();
      await loadFeeData();
      setSelectedReceipt(created);
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Error recording fee payment' });
    } finally {
      setSaving(false);
    }
  };

  const handleCollectBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !collectBalanceFee) return;
    try {
      setSaving(true);
      const updated = await updateFeePayment(
        collectBalanceFee,
        Number(balancePayAmount),
        balancePayMode,
        balanceTxRef,
        balanceNotes,
        user.name
      );
      setNotifyMessage({ type: 'success', text: `Payment updated for ${updated.receiptNumber}` });
      setCollectBalanceFee(null);
      await loadFeeData();
      setSelectedReceipt(updated);
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to record balance payment' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteFee = async (feeId: string) => {
    try {
      await deleteFeeRecord(feeId);
      setNotifyMessage({ type: 'success', text: 'Fee record permanently deleted' });
      await loadFeeData();
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to delete fee record' });
    }
  };

  const handleSendReminder = async (fee?: FeeRecord) => {
    const targets = fee ? [fee] : fees.filter((f) => f.pendingAmount > 0);
    if (targets.length === 0) {
      setNotifyMessage({ type: 'info', text: 'No pending fee dues found' });
      return;
    }
    try {
      await Promise.all(
        targets.flatMap((f) => {
          const calls = [
            createNotification({
              recipientRole: 'parents',
              recipientEmail: f.parentEmail || '',
              title: `Fee Due Reminder: ${f.month}`,
              message: `Pending fee for ${f.studentName}: ${currency}${f.pendingAmount.toLocaleString()} (Due ${f.dueDate}).`,
              type: 'fee',
            }),
          ];
          if (f.studentEmail) {
            calls.push(
              createNotification({
                recipientRole: 'direct',
                recipientEmail: f.studentEmail,
                title: `Fee Due Notice: ${f.month}`,
                message: `Fee balance of ${currency}${f.pendingAmount.toLocaleString()} is due on ${f.dueDate} (Receipt ${f.receiptNumber}).`,
                type: 'fee',
              })
            );
          }
          return calls;
        })
      );
      setNotifyMessage({ type: 'success', text: `${t.feeReminderSent} (${targets.length} accounts notified)` });
    } catch {
      setNotifyMessage({ type: 'error', text: 'Failed to send reminder' });
    }
  };

  const handleBulkGenerateInvoices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const targetPool =
      bulkClassFilter === 'all'
        ? students
        : students.filter((s) => s.classId === bulkClassFilter);
    try {
      setSaving(true);
      const count = await bulkGenerateMonthlyFees({
        students: targetPool,
        existingFees: fees,
        month: bulkMonth,
        dueDate: bulkDueDate,
        defaultMonthlyFee: 3000,
        feeStructures: settings.feeStructures || [],
        actorName: user.name,
      });
      if (count === 0) {
        setNotifyMessage({ type: 'info', text: `All eligible active students already have an invoice for ${bulkMonth}.` });
      } else {
        setNotifyMessage({ type: 'success', text: `Generated ${count} monthly fee invoice(s) for ${bulkMonth}!` });
      }
      setShowBulkGenerateModal(false);
      await loadFeeData();
    } catch (err: any) {
      setNotifyMessage({ type: 'error', text: err?.message || 'Failed to generate monthly invoices' });
    } finally {
      setSaving(false);
    }
  };

  const handleExportFeeLedgerCsv = () => {
    const rows = [
      ['Receipt #', 'Student ID', 'Student Name', 'Class', 'Billing Month', 'Due Date', 'Total', 'Discount', 'Paid', 'Pending', 'Status', 'Mode'],
      ...filteredFees.map((f) => [
        f.receiptNumber,
        f.studentId,
        f.studentName,
        f.className,
        f.month,
        f.dueDate,
        String(f.totalAmount),
        String(f.discountAmount || 0),
        String(f.paidAmount),
        String(f.pendingAmount),
        f.status,
        f.paymentMode || 'Pending',
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerFileDownload(`fee-ledger-${new Date().toISOString().slice(0, 10)}.csv`, URL.createObjectURL(blob));
    setNotifyMessage({ type: 'success', text: `Exported ${filteredFees.length} fee ledger rows` });
  };

  const handleDownloadReceipt = (rec: FeeRecord) => {
    const text = [
      `${settings?.name || 'EXPERT EDUCATION POINT'} - OFFICIAL FEE RECEIPT`,
      `Receipt Number: ${rec.receiptNumber}`,
      `Date: ${rec.paymentDate || new Date().toISOString().slice(0, 10)}`,
      `Student: ${rec.studentName} (${rec.studentId})`,
      `Class & Batch: ${rec.className} | ${rec.batchName}`,
      `Billing Period: ${rec.month} (${rec.feeFrequency || 'Monthly'})`,
      `--------------------------------------------------`,
      `Total Amount: ${currency}${rec.totalAmount}`,
      `Discount: ${currency}${rec.discountAmount || 0}`,
      `Paid Amount: ${currency}${rec.paidAmount}`,
      `Pending Balance: ${currency}${rec.pendingAmount}`,
      `Payment Mode: ${rec.paymentMode || 'Pending'} (${rec.transactionRef || 'N/A'})`,
      `Status: ${rec.status}`,
    ].join('\n');
    triggerFileDownload(`${rec.receiptNumber.replace(/\//g, '_')}.txt`, '', text);
  };

  const currency = settings?.currencySymbol || '₹';
  const todayStr = new Date().toISOString().slice(0, 10);

  const totalCollected = fees.reduce((s, f) => s + (f.paidAmount || 0), 0);
  const totalPending = fees.reduce((s, f) => s + (f.pendingAmount || 0), 0);
  const paidCount = fees.filter((f) => f.status === 'Paid').length;
  const overdueCount = fees.filter((f) => f.status === 'Overdue').length;
  const collectionRate = totalCollected + totalPending > 0 ? Math.round((totalCollected / (totalCollected + totalPending)) * 100) : 0;

  const filteredFees = fees.filter((f) => {
    if (statusFilter !== 'all' && f.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      f.studentName.toLowerCase().includes(q) ||
      f.receiptNumber.toLowerCase().includes(q) ||
      f.studentId.toLowerCase().includes(q) ||
      f.month.toLowerCase().includes(q)
    );
  });

  // Daily & Monthly Collection Reports
  const todayCollection = fees
    .filter((f) => f.paymentDate === todayStr)
    .reduce((s, f) => s + (f.paidAmount || 0), 0);

  const dailySummary = React.useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    fees.forEach((f) => {
      if (f.paymentDate && f.paidAmount > 0) {
        const cur = map.get(f.paymentDate) || { amount: 0, count: 0 };
        cur.amount += f.paidAmount;
        cur.count += 1;
        map.set(f.paymentDate, cur);
      }
    });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [fees]);

  const monthlySummary = React.useMemo(() => {
    const map = new Map<string, { collected: number; pending: number; count: number }>();
    fees.forEach((f) => {
      const cur = map.get(f.month) || { collected: 0, pending: 0, count: 0 };
      cur.collected += f.paidAmount || 0;
      cur.pending += f.pendingAmount || 0;
      cur.count += 1;
      map.set(f.month, cur);
    });
    return Array.from(map.entries());
  }, [fees]);

  const getStatusBadge = (status: FeeRecord['status']) => {
    switch (status) {
      case 'Paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" /> {t.paid}
          </span>
        );
      case 'Pending':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3 h-3" /> {t.pending}
          </span>
        );
      case 'Overdue':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
            <AlertCircle className="w-3 h-3" /> {t.overdue}
          </span>
        );
      case 'Partial':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
            <DollarSign className="w-3 h-3" /> {t.partial}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span>{t.feeManagement}</span>
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-700">
              {settings?.currentSession || '2026-2027'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-orange-500 inline shrink-0" />
            <span>Monthly fee deadline: {settings?.feeDeadlineDay || 10}th of every month • Supports Monthly, Quarterly & Custom billing</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex rounded-xl border border-slate-200 overflow-hidden text-xs">
            <button
              onClick={() => setViewMode('ledger')}
              className={`px-3 py-2 font-bold ${viewMode === 'ledger' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              Fee Ledger
            </button>
            <button
              onClick={() => setViewMode('reports')}
              className={`px-3 py-2 font-bold flex items-center gap-1 ${viewMode === 'reports' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Daily/Monthly Reports
            </button>
          </div>

          {user?.role === 'admin' && (
            <>
              <button
                onClick={handleExportFeeLedgerCsv}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 border border-slate-300"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export CSV</span>
              </button>

              <button
                onClick={() => setShowBulkGenerateModal(true)}
                className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1.5 border border-indigo-200"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Generate Monthly Invoices</span>
              </button>

              <button
                onClick={() => handleSendReminder()}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 border border-slate-300"
              >
                <Send className="w-3.5 h-3.5 text-orange-600" />
                <span>Remind Dues</span>
              </button>

              <button
                onClick={() => setShowCollectModal(true)}
                className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-orange-600/20"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{t.recordFeePayment}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.totalFeesCollected}</span>
          <p className="text-2xl font-black text-slate-900 mt-1">{currency}{totalCollected.toLocaleString()}</p>
          <span className="text-[11px] text-emerald-600 font-semibold">{paidCount} Fully Paid Receipts</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.pendingFees}</span>
          <p className="text-2xl font-black text-amber-600 mt-1">{currency}{totalPending.toLocaleString()}</p>
          <span className="text-[11px] text-amber-600 font-semibold">Pending / Partial</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{t.dailyCollection}</span>
          <p className="text-2xl font-black text-blue-600 mt-1">{currency}{todayCollection.toLocaleString()}</p>
          <span className="text-[11px] text-slate-500">{todayStr} • {collectionRate}% Overall Rate</span>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Due Deadline</span>
          <p className="text-2xl font-black text-orange-600 mt-1">{settings?.feeDeadlineDay || 10}th Monthly</p>
          <span className="text-[11px] text-red-500 font-semibold">{overdueCount} Overdue Records</span>
        </div>
      </div>

      {viewMode === 'reports' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Daily Fee Collection Report</h3>
            {dailySummary.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No daily payments recorded yet</p>
            ) : (
              <div className="space-y-2.5">
                {dailySummary.map(([dt, info]) => (
                  <div key={dt} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{dt}</span>
                      <span className="text-slate-500 ml-2">({info.count} transactions)</span>
                    </div>
                    <span className="font-black text-emerald-700">{currency}{info.amount.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Monthly Fee Collection Summary</h3>
            {monthlySummary.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No monthly fee records found</p>
            ) : (
              <div className="space-y-2.5">
                {monthlySummary.map(([m, info]) => (
                  <div key={m} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{m}</span>
                      <span className="text-slate-500 ml-2">({info.count} invoices)</span>
                    </div>
                    <div className="text-right">
                      <span className="font-black text-emerald-700 block">Collected: {currency}{info.collected.toLocaleString()}</span>
                      <span className="text-[11px] text-amber-600 font-semibold">Pending: {currency}{info.pending.toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 lg:col-span-2">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Class-Wise Fee Recovery Breakdown</h3>
            {fees.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No class fee data available yet</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {Object.entries(
                  fees.reduce<Record<string, { collected: number; pending: number; count: number }>>((acc, f) => {
                    const key = f.className || 'Other';
                    const cur = acc[key] || { collected: 0, pending: 0, count: 0 };
                    cur.collected += f.paidAmount || 0;
                    cur.pending += f.pendingAmount || 0;
                    cur.count += 1;
                    acc[key] = cur;
                    return acc;
                  }, {})
                ).map(([cls, stat]) => {
                  const tot = stat.collected + stat.pending;
                  const pct = tot > 0 ? Math.round((stat.collected / tot) * 100) : 0;
                  return (
                    <div key={cls} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                      <p className="font-bold text-slate-900 truncate">{cls}</p>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-emerald-700 font-bold">{currency}{stat.collected.toLocaleString()}</span>
                        <span className="text-amber-600 font-semibold">Due {currency}{stat.pending.toLocaleString()}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div className="h-1.5 bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="text-[10px] text-slate-500">{pct}% recovery • {stat.count} invoices</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by student, receipt # or month..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <Filter className="w-4 h-4 text-slate-400 shrink-0" />
              <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
                {['all', 'Paid', 'Pending', 'Overdue', 'Partial'].map((s) => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-3 py-1.5 font-medium transition-colors ${
                      statusFilter === s ? 'bg-orange-600 text-white font-bold' : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {s === 'all' ? t.all : s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Fee Invoices Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[10px] sm:text-xs">
                  <tr>
                    <th className="py-3.5 px-4">{t.receiptNo}</th>
                    <th className="py-3.5 px-4">{t.studentName}</th>
                    <th className="py-3.5 px-4">Billing Period</th>
                    <th className="py-3.5 px-4">{t.amount}</th>
                    <th className="py-3.5 px-4">{t.paidAmount}</th>
                    <th className="py-3.5 px-4">{t.pendingAmount}</th>
                    <th className="py-3.5 px-4">{t.feeStatus}</th>
                    <th className="py-3.5 px-4 text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">{t.loading}</td>
                    </tr>
                  ) : filteredFees.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        No fee records found
                      </td>
                    </tr>
                  ) : (
                    filteredFees.map((fee) => {
                      const stu = students.find((s) => s.id === fee.studentId);
                      const parentPhone = stu?.parentPhone?.replace(/\D/g, '') || '';
                      return (
                        <tr key={fee.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{fee.receiptNumber}</td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-900 leading-snug">{fee.studentName}</p>
                            <p className="text-[11px] text-slate-400">{fee.className} ({fee.studentId})</p>
                          </td>
                          <td className="py-3.5 px-4 text-slate-700">
                            <p className="font-semibold">{fee.month}</p>
                            <span className="text-[10px] text-slate-400">
                              {fee.feeFrequency || 'Monthly'} • Due: {fee.dueDate}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900">{currency}{fee.totalAmount.toLocaleString()}</td>
                          <td className="py-3.5 px-4 font-semibold text-emerald-600">{currency}{fee.paidAmount.toLocaleString()}</td>
                          <td className="py-3.5 px-4 font-semibold text-amber-600">{currency}{fee.pendingAmount.toLocaleString()}</td>
                          <td className="py-3.5 px-4">{getStatusBadge(fee.status)}</td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {(user?.role === 'admin' || user?.role === 'parent') && fee.pendingAmount > 0 && (
                                <button
                                  onClick={() => {
                                    setCollectBalanceFee(fee);
                                    setBalancePayAmount(fee.pendingAmount);
                                    setBalancePayMode('UPI');
                                    setBalanceTxRef('');
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>{user?.role === 'admin' ? 'Collect' : 'Pay'}</span>
                                </button>
                              )}

                              <button
                                onClick={() => setSelectedReceipt(fee)}
                                title={t.printReceipt}
                                className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-bold flex items-center gap-1"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Receipt</span>
                              </button>

                              {user?.role === 'admin' && fee.pendingAmount > 0 && (
                                <>
                                  <button
                                    onClick={() => handleSendReminder(fee)}
                                    title="Send In-App Notification Reminder"
                                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-orange-600"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                  </button>
                                  {parentPhone && (
                                    <a
                                      href={`https://wa.me/${parentPhone}?text=${encodeURIComponent(
                                        `Reminder from ${settings.name}: Fee of ${currency}${fee.pendingAmount} for ${fee.studentName} (${fee.month}) is due by ${fee.dueDate}.`
                                      )}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      title="Send WhatsApp Reminder"
                                      className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                  {fee.parentEmail && (
                                    <a
                                      href={`mailto:${fee.parentEmail}?subject=${encodeURIComponent(
                                        `Fee Reminder: ${fee.month}`
                                      )}&body=${encodeURIComponent(
                                        `Dear Parent, Fee of ${currency}${fee.pendingAmount} for ${fee.studentName} (${fee.month}) is due on ${fee.dueDate}.`
                                      )}`}
                                      title="Send Email Reminder"
                                      className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-600"
                                    >
                                      <Mail className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </>
                              )}

                              {user?.role === 'admin' && (
                                <button
                                  onClick={() => handleDeleteFee(fee.id)}
                                  title="Delete Fee Entry"
                                  className="p-1.5 rounded-lg hover:bg-red-50 text-red-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* RECORD NEW FEE PAYMENT MODAL */}
      {showCollectModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 border border-slate-200 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">{t.recordFeePayment}</h3>
                <p className="text-xs text-slate-500">Supports Monthly, Quarterly, Custom fees & partial payments</p>
              </div>
              <button
                onClick={() => {
                  setShowCollectModal(false);
                  if (onCloseRecordFee) onCloseRecordFee();
                }}
                className="p-1 rounded hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {students.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Please register a student in Student Directory before recording fees.
              </div>
            ) : (
              <form onSubmit={handleRecordPayment} className="space-y-3 mt-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Select Student *</label>
                  <select
                    required
                    value={collectForm.studentId}
                    onChange={(e) => applyFrequencyAndStudent(e.target.value, collectForm.feeFrequency)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">-- Choose Student --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.id}) - {s.className}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Fee Frequency</label>
                    <select
                      value={collectForm.feeFrequency}
                      onChange={(e) =>
                        applyFrequencyAndStudent(
                          collectForm.studentId,
                          e.target.value as 'Monthly' | 'Quarterly' | 'Custom'
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                    >
                      <option value="Monthly">Monthly</option>
                      <option value="Quarterly">Quarterly (3 Months)</option>
                      <option value="Custom">Custom Package</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Billing Month / Period *</label>
                    <input
                      type="text"
                      required
                      value={collectForm.month}
                      onChange={(e) => setCollectForm({ ...collectForm, month: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Fee Title *</label>
                    <input
                      type="text"
                      required
                      value={collectForm.title}
                      onChange={(e) => setCollectForm({ ...collectForm, title: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
                    <input
                      type="date"
                      required
                      value={collectForm.dueDate}
                      onChange={(e) => setCollectForm({ ...collectForm, dueDate: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Tuition ({currency})</label>
                    <input
                      type="number"
                      min={0}
                      value={collectForm.tuitionFee}
                      onChange={(e) => setCollectForm({ ...collectForm, tuitionFee: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Exam Fee</label>
                    <input
                      type="number"
                      min={0}
                      value={collectForm.examFee}
                      onChange={(e) => setCollectForm({ ...collectForm, examFee: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Material</label>
                    <input
                      type="number"
                      min={0}
                      value={collectForm.studyMaterialFee}
                      onChange={(e) => setCollectForm({ ...collectForm, studyMaterialFee: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">Discount</label>
                    <input
                      type="number"
                      min={0}
                      value={collectForm.discountAmount}
                      onChange={(e) => setCollectForm({ ...collectForm, discountAmount: Number(e.target.value) })}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 text-emerald-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Amount Paying Now ({currency}) • Net: {currency}{netPayable}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={netPayable}
                      required
                      value={collectForm.paidAmount}
                      onChange={(e) => setCollectForm({ ...collectForm, paidAmount: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold text-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                    <select
                      value={collectForm.paymentMode}
                      onChange={(e) => setCollectForm({ ...collectForm, paymentMode: e.target.value as FeeRecord['paymentMode'] })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                      <option value="Cash">Cash</option>
                      <option value="NetBanking">NetBanking / NEFT</option>
                      <option value="Card">Card</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Pending">Mark Pending (Due Invoice)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Transaction Ref / UTR</label>
                    <input
                      type="text"
                      placeholder="Auto if blank"
                      value={collectForm.transactionRef}
                      onChange={(e) => setCollectForm({ ...collectForm, transactionRef: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Remarks</label>
                    <input
                      type="text"
                      value={collectForm.notes}
                      onChange={(e) => setCollectForm({ ...collectForm, notes: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCollectModal(false);
                      if (onCloseRecordFee) onCloseRecordFee();
                    }}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Confirm & Issue Receipt'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* COLLECT / PAY BALANCE MODAL */}
      {collectBalanceFee && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Balance Payment</h3>
                <p className="text-xs text-slate-500">
                  {collectBalanceFee.studentName} • {collectBalanceFee.receiptNumber}
                </p>
              </div>
              <button onClick={() => setCollectBalanceFee(null)} className="p-1 rounded text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCollectBalance} className="space-y-3 mt-4 text-xs">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                Remaining Due: <strong>{currency}{collectBalanceFee.pendingAmount.toLocaleString()}</strong>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Amount Paying ({currency})</label>
                <input
                  type="number"
                  min={1}
                  max={collectBalanceFee.pendingAmount}
                  required
                  value={balancePayAmount}
                  onChange={(e) => setBalancePayAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-bold text-emerald-700"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                <select
                  value={balancePayMode}
                  onChange={(e) => setBalancePayMode(e.target.value as FeeRecord['paymentMode'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                  <option value="NetBanking">NetBanking</option>
                  <option value="Card">Card</option>
                  <option value="Cheque">Cheque</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Transaction Ref / Notes</label>
                <input
                  type="text"
                  value={balanceTxRef}
                  onChange={(e) => setBalanceTxRef(e.target.value)}
                  placeholder="UTR / Reference ID"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 mb-2"
                />
                <input
                  type="text"
                  value={balanceNotes}
                  onChange={(e) => setBalanceNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCollectBalanceFee(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Processing...' : `Record ${currency}${balancePayAmount}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OFFICIAL DIGITAL FEE RECEIPT MODAL */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full p-6 sm:p-8 border border-slate-200 my-8">
            <div className="no-print flex justify-between items-center pb-4 mb-4 border-b border-slate-200">
              <span className="text-xs font-bold text-slate-500 uppercase">Digital Fee Invoice Preview</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownloadReceipt(selectedReceipt)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Printer className="w-3.5 h-3.5" /> Print Receipt
                </button>
                <button
                  onClick={() => setSelectedReceipt(null)}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="printable-area border-2 border-slate-800 rounded-xl p-6 bg-white text-slate-900 font-sans">
              <div className="text-center border-b-2 border-slate-800 pb-4">
                <div className="inline-block px-3 py-0.5 rounded bg-orange-600 text-white text-[10px] font-black uppercase tracking-widest mb-1">
                  OFFICIAL FEE RECEIPT
                </div>
                <h1 className="text-xl font-black tracking-tight text-slate-950 font-serif">
                  {settings?.name || 'EXPERT EDUCATION POINT'}
                </h1>
                <p className="text-xs font-semibold text-orange-600">{settings?.tagline}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {settings?.address}, {settings?.city} • Ph: {settings?.phone}
                </p>
                <p className="text-[10px] font-mono text-slate-400">
                  Reg No: {settings?.registrationNo} • Session: {settings?.currentSession}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-200 text-xs">
                <div>
                  <p><span className="text-slate-500">Receipt No:</span> <strong className="font-mono text-orange-600">{selectedReceipt.receiptNumber}</strong></p>
                  <p><span className="text-slate-500">Student Name:</span> <strong>{selectedReceipt.studentName}</strong></p>
                  <p><span className="text-slate-500">Student ID:</span> <strong className="font-mono">{selectedReceipt.studentId}</strong></p>
                  <p><span className="text-slate-500">Class:</span> <span>{selectedReceipt.className}</span></p>
                </div>
                <div className="text-right">
                  <p><span className="text-slate-500">Date:</span> <strong>{selectedReceipt.paymentDate || todayStr}</strong></p>
                  <p><span className="text-slate-500">Mode:</span> <strong>{selectedReceipt.paymentMode || 'Pending'}</strong></p>
                  <p><span className="text-slate-500">Period:</span> <strong>{selectedReceipt.month}</strong></p>
                  <p><span className="text-slate-500">Ref:</span> <span className="font-mono text-[11px]">{selectedReceipt.transactionRef || 'N/A'}</span></p>
                </div>
              </div>

              <div className="py-4">
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-300 text-slate-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2 text-left">Fee Component</th>
                      <th className="py-2 text-right">Amount ({currency})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="py-2">{selectedReceipt.title}</td>
                      <td className="py-2 text-right font-semibold">{currency}{(selectedReceipt.tuitionFee ?? selectedReceipt.totalAmount).toLocaleString()}</td>
                    </tr>
                    {(selectedReceipt.examFee || 0) > 0 && (
                      <tr>
                        <td className="py-2">Examination & Test Series Fee</td>
                        <td className="py-2 text-right font-semibold">{currency}{selectedReceipt.examFee!.toLocaleString()}</td>
                      </tr>
                    )}
                    {(selectedReceipt.studyMaterialFee || 0) > 0 && (
                      <tr>
                        <td className="py-2">Study Material Fee</td>
                        <td className="py-2 text-right font-semibold">{currency}{selectedReceipt.studyMaterialFee!.toLocaleString()}</td>
                      </tr>
                    )}
                    {(selectedReceipt.discountAmount || 0) > 0 && (
                      <tr>
                        <td className="py-2 text-emerald-600">Concession / Scholarship</td>
                        <td className="py-2 text-right text-emerald-600 font-semibold">-{currency}{selectedReceipt.discountAmount!.toLocaleString()}</td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-800 text-xs font-bold">
                    <tr>
                      <td className="py-2">Total Billed</td>
                      <td className="py-2 text-right">{currency}{selectedReceipt.totalAmount.toLocaleString()}</td>
                    </tr>
                    <tr className="text-emerald-700 bg-emerald-50/50">
                      <td className="py-2">Paid Amount</td>
                      <td className="py-2 text-right text-sm font-black">{currency}{selectedReceipt.paidAmount.toLocaleString()}</td>
                    </tr>
                    {selectedReceipt.pendingAmount > 0 && (
                      <tr className="text-amber-700">
                        <td className="py-2">Outstanding Balance</td>
                        <td className="py-2 text-right font-bold">{currency}{selectedReceipt.pendingAmount.toLocaleString()}</td>
                      </tr>
                    )}
                  </tfoot>
                </table>
              </div>

              <div className="pt-6 border-t border-slate-200 flex justify-between items-end text-xs">
                <div>
                  <div className="w-20 h-20 rounded-full border-2 border-dashed border-orange-500 flex flex-col items-center justify-center text-orange-600 font-bold text-[9px] uppercase text-center">
                    <span>EXPERT</span>
                    <span>EDUCATION</span>
                    <span>VERIFIED</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Computer-generated digital receipt</p>
                </div>

                <div className="text-right">
                  <p className="font-bold text-[11px] text-slate-800">{settings?.principalName || 'Authorized Signatory'}</p>
                  <p className="text-[10px] text-slate-500">Accounts & Administration</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BULK MONTHLY INVOICE GENERATOR MODAL */}
      {showBulkGenerateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  Bulk Generate Monthly Invoices
                </h3>
                <p className="text-[11px] text-slate-500">
                  Auto-create pending fee dues for active students without duplicating existing bills
                </p>
              </div>
              <button
                onClick={() => setShowBulkGenerateModal(false)}
                className="p-1 rounded hover:bg-slate-100 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkGenerateInvoices} className="space-y-3 mt-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Billing Month Label *</label>
                <input
                  type="text"
                  required
                  value={bulkMonth}
                  onChange={(e) => setBulkMonth(e.target.value)}
                  placeholder="e.g. December 2026"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Due Date *</label>
                <input
                  type="date"
                  required
                  value={bulkDueDate}
                  onChange={(e) => setBulkDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Class Scope</label>
                <select
                  value={bulkClassFilter}
                  onChange={(e) => setBulkClassFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="all">All Active Classes ({students.filter((s) => s.status === 'Active').length} active)</option>
                  {(settings.classes || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-[11px]">
                Uses each class&apos;s monthly tuition rate from Settings Fee Structure and skips students who already have an invoice for <strong>{bulkMonth}</strong>.
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowBulkGenerateModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold disabled:opacity-50"
                >
                  {saving ? 'Generating...' : 'Generate Invoices'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
