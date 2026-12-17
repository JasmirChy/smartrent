import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  X,
  Trash2,
  Calendar,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  Loader2,
  Pencil,
  Check,
} from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import { useLanguage } from '../../context/LanguageContext';
import {
  getBSMonthKeyFromDate,
  normalizeCycleToBSKey,
  formatCanonicalBSKey,
  formatDualMonthLabel,
  formatDualDate,
  generateCycleOptions,
} from '../../utils/nepaliDate';

function getPreviousBSMonthKey(referenceDate = new Date()) {
  const currentKey = getBSMonthKeyFromDate(referenceDate);
  if (!currentKey || currentKey.startsWith('AD-')) {
    const prev = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth() - 1,
      1
    );
    return getBSMonthKeyFromDate(prev);
  }

  const [, yearStr, monthStr] = currentKey.split('-');
  let year = Number(yearStr);
  let month = Number(monthStr) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `BS-${year}-${String(month).padStart(2, '0')}`;
}

function getUnifiedMonthKey(record, dateCandidates = []) {
  const refDate = dateCandidates.find(Boolean) || null;
  if (record?.billing_month_label) {
    const labelKey = normalizeCycleToBSKey(record.billing_month_label, refDate);
    if (labelKey) return labelKey;
  }
  return getBSMonthKeyFromDate(refDate) || 'BS-UNKNOWN';
}

async function patchExpenseMonth(expenseId, billingMonthLabel) {
  const payload = { billing_month_label: billingMonthLabel };
  try {
    const res = await axiosClient.patch(`/billing/expenses/${expenseId}/`, payload);
    return res.data;
  } catch (err) {
    if (err?.response?.status === 404) {
      const fallbackRes = await axiosClient.patch(`/expenses/${expenseId}/`, payload);
      return fallbackRes.data;
    }
    throw err;
  }
}

export default function MonthsAndReceiptsPanel({
  isOpen,
  onClose,
  bills = [],
  expenses = [],
  initialTab = 'MONTHS',
}) {
  const queryClient = useQueryClient();
  const { isNepali, t, td } = useLanguage();
  const activeLang = isNepali ? 'ne' : 'en';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [editingExpenseId, setEditingExpenseId] = useState(null);
  const [draftMonthValue, setDraftMonthValue] = useState('');

  const cycleOptions = useMemo(() => generateCycleOptions(), []);
  const lastMonthKey = useMemo(() => getPreviousBSMonthKey(new Date()), []);

  const paidBills = useMemo(
    () =>
      (Array.isArray(bills) ? bills : []).filter(
        (b) => b.status === 'APPROVED' || b.status === 'PAID_CASH'
      ),
    [bills]
  );

  // Paid receipts from the previous BS billing month ONLY
  const lastMonthPaidReceipts = useMemo(() => {
    return paidBills.filter((b) => {
      const refDate = b.paid_at || b.due_date || b.created_at;
      return getUnifiedMonthKey(b, [refDate]) === lastMonthKey;
    });
  }, [paidBills, lastMonthKey]);

  // Group Income and Expenses together into one card per unified BS billing month
  const monthlySummaries = useMemo(() => {
    const map = new Map();

    const ensureMonth = (monthKey) => {
      if (!monthKey || monthKey === 'BS-UNKNOWN') return null;
      if (!map.has(monthKey)) {
        map.set(monthKey, {
          monthKey,
          label: formatCanonicalBSKey(monthKey, activeLang),
          incomeItems: [],
          expenseItems: [],
          totalIncome: 0,
          totalExpense: 0,
          netProfit: 0,
        });
      }
      return map.get(monthKey);
    };

    paidBills.forEach((bill) => {
      const dateStr = bill.paid_at || bill.due_date || bill.created_at;
      const monthKey = getUnifiedMonthKey(bill, [dateStr]);
      const entry = ensureMonth(monthKey);
      if (!entry) return;

      const amt = Number(bill.total_payable || 0);
      entry.totalIncome += amt;
      entry.incomeItems.push({
        id: bill.id,
        title: `${t('Room', 'कोठा')} ${bill.room_number} — ${bill.tenant_name || ''}`,
        date: dateStr,
        amount: amt,
      });
    });

    (Array.isArray(expenses) ? expenses : []).forEach((exp) => {
      const dateStr = exp.expense_date || exp.created_at;
      const monthKey = getUnifiedMonthKey(exp, [dateStr]);
      const entry = ensureMonth(monthKey);
      if (!entry) return;

      const amt = Number(exp.amount || 0);
      entry.totalExpense += amt;
      entry.expenseItems.push({
        id: exp.id,
        title: exp.title || td(exp.category),
        date: dateStr,
        amount: amt,
        billingMonthLabel: exp.billing_month_label || '',
        monthKey,
      });
    });

    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        netProfit: entry.totalIncome - entry.totalExpense,
      }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [paidBills, expenses, activeLang, t, td]);

  const activeMonthData = useMemo(() => {
    if (!monthlySummaries.length) return null;
    if (selectedMonthKey) {
      return (
        monthlySummaries.find((m) => m.monthKey === selectedMonthKey) ||
        monthlySummaries[0]
      );
    }
    return monthlySummaries[0];
  }, [monthlySummaries, selectedMonthKey]);

  const updateExpenseMonthMutation = useMutation({
    mutationFn: ({ expenseId, billingMonthLabel }) =>
      patchExpenseMonth(expenseId, billingMonthLabel),
    onSuccess: (_data, variables) => {
      const updatedText = variables.billingMonthLabel
        ? formatDualMonthLabel(variables.billingMonthLabel, activeLang)
        : t('Auto (From Expense Date)', 'स्वचालित (खर्च मिति अनुसार)');
      setStatusNote(
        t(
          `Expense month updated to ${updatedText}.`,
          `खर्चको महिना ${updatedText} मा अद्यावधिक गरियो।`
        )
      );
      setEditingExpenseId(null);
      setDraftMonthValue('');
      queryClient.invalidateQueries({ queryKey: ['adminHouseExpenses'] });
      queryClient.invalidateQueries({ queryKey: ['adminAnalytics'] });
    },
    onError: (err) => {
      setStatusNote(
        err?.response?.data?.error ||
          err?.response?.data?.detail ||
          t('Failed to update expense month.', 'खर्चको महिना अद्यावधिक गर्न सकिएन।')
      );
    },
  });

  const deleteReceiptMutation = useMutation({
    mutationFn: async (billId) => {
      const res = await axiosClient.delete(`/billing/${billId}/delete/`);
      return res.data;
    },
    onSuccess: () => {
      setStatusNote(t('Receipt deleted.', 'रसिद मेटाइयो।'));
      queryClient.invalidateQueries({ queryKey: ['allBills'] });
      queryClient.invalidateQueries({ queryKey: ['adminAnalytics'] });
      queryClient.invalidateQueries({ queryKey: ['adminHouseExpenses'] });
    },
    onError: (err) => {
      setStatusNote(
        err?.response?.data?.error ||
          t('Failed to delete receipt.', 'रसिद मेटाउन सकिएन।')
      );
    },
  });

  if (!isOpen) return null;

  const startEditingExpenseMonth = (item) => {
    setStatusNote('');
    setEditingExpenseId(item.id);
    const matchingOption = cycleOptions.find(
      (opt) =>
        opt.value === item.billingMonthLabel ||
        normalizeCycleToBSKey(opt.value) === item.monthKey
    );
    setDraftMonthValue(matchingOption ? matchingOption.value : item.billingMonthLabel || '');
  };

  const currencyPrefix = t('Rs.', 'रु.');
  const activeProfit = activeMonthData?.netProfit ?? 0;
  const isActiveProfitNegative = activeProfit < 0;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[90vh] flex flex-col"
      >
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <h3 className="text-base sm:text-lg font-black">
            {activeTab === 'MONTHS'
              ? t('Monthly Income, Expenses & Profit', 'मासिक आम्दानी, खर्च र नाफा')
              : t('Last Month Paid Receipts', 'गत महिनाको भुक्तानी रसिदहरू')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStatusNote('');
                setActiveTab('MONTHS');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'MONTHS'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>{t('Months (Income & Expenses)', 'महिनाहरू (आम्दानी र खर्च)')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusNote('');
                setActiveTab('RECEIPTS');
              }}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                activeTab === 'RECEIPTS'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>
                {t('Paid Receipts', 'भुक्तानी रसिद')} ({lastMonthPaidReceipts.length})
              </span>
            </button>
          </div>

          {statusNote && (
            <span className="text-xs font-bold text-indigo-700">{statusNote}</span>
          )}
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {activeTab === 'MONTHS' ? (
            monthlySummaries.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-10">
                {t(
                  'No monthly income or expense records found.',
                  'कुनै आम्दानी वा खर्च भेटिएन।'
                )}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                {/* Vertically scrollable Select Month sidebar */}
                <div className="md:col-span-4 flex flex-col">
                  <p className="text-[11px] font-extrabold uppercase text-slate-400 mb-2 shrink-0">
                    {t('Select Month', 'महिना छान्नुहोस्')}
                  </p>
                  <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
                    {monthlySummaries.map((m) => {
                      const isSelected = activeMonthData?.monthKey === m.monthKey;
                      const isLoss = m.netProfit < 0;

                      return (
                        <button
                          key={m.monthKey}
                          type="button"
                          onClick={() => {
                            setEditingExpenseId(null);
                            setSelectedMonthKey(m.monthKey);
                          }}
                          className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                            isSelected
                              ? 'border-indigo-600 bg-indigo-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-black text-slate-900">{m.label}</p>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                                isLoss
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-indigo-100 text-indigo-700'
                              }`}
                            >
                              {isLoss
                                ? t('Loss', 'घाटा')
                                : t('Profit', 'नाफा')}{' '}
                              {currencyPrefix} {Math.abs(m.netProfit).toLocaleString()}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] mt-1.5">
                            <span className="text-emerald-700 font-bold">
                              +{currencyPrefix} {m.totalIncome.toLocaleString()}
                            </span>
                            <span className="text-rose-600 font-bold">
                              -{currencyPrefix} {m.totalExpense.toLocaleString()}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeMonthData && (
                  <div className="md:col-span-8 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <h4 className="text-sm font-black text-slate-900">
                        {activeMonthData.label}
                      </h4>
                      <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black border ${
                          isActiveProfitNegative
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        }`}
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>
                          {isActiveProfitNegative
                            ? t('Net Deficit', 'खुद घाटा')
                            : t('Net Profit', 'खुद नाफा')}
                          : {isActiveProfitNegative ? '-' : ''}
                          {currencyPrefix}{' '}
                          {Math.abs(activeProfit).toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Profit Formula Breakdown Strip */}
                    <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 text-xs">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          {t('Total Income', 'कुल आम्दानी')}
                        </p>
                        <p className="font-black text-emerald-700 mt-0.5">
                          {currencyPrefix}{' '}
                          {activeMonthData.totalIncome.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          {t('Total Expenses', 'कुल खर्च')}
                        </p>
                        <p className="font-black text-rose-700 mt-0.5">
                          {currencyPrefix}{' '}
                          {activeMonthData.totalExpense.toLocaleString()}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          {t('Profit (Income - Expense)', 'नाफा (आम्दानी - खर्च)')}
                        </p>
                        <p
                          className={`font-black mt-0.5 ${
                            isActiveProfitNegative
                              ? 'text-rose-700'
                              : 'text-indigo-700'
                          }`}
                        >
                          {isActiveProfitNegative ? '-' : ''}
                          {currencyPrefix}{' '}
                          {Math.abs(activeProfit).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* Income Only */}
                    <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/30 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                          <TrendingUp className="w-4 h-4" />
                          {t('Income', 'आम्दानी')}
                        </span>
                        <span className="text-xs font-black text-emerald-800">
                          {currencyPrefix}{' '}
                          {activeMonthData.totalIncome.toLocaleString()}
                        </span>
                      </div>

                      {activeMonthData.incomeItems.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          {t('No income in this month.', 'यस महिनामा आम्दानी छैन।')}
                        </p>
                      ) : (
                        <div className="divide-y divide-emerald-100">
                          {activeMonthData.incomeItems.map((item) => (
                            <div
                              key={item.id}
                              className="py-2 flex items-center justify-between text-xs"
                            >
                              <div>
                                <p className="font-bold text-slate-800">{item.title}</p>
                                {item.date && (
                                  <p className="text-[10px] text-slate-500">
                                    {formatDualDate(item.date)}
                                  </p>
                                )}
                              </div>
                              <span className="font-black text-emerald-700">
                                {currencyPrefix} {item.amount.toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Expenses Only + Inline Month Edit */}
                    <div className="rounded-2xl border border-rose-200/80 bg-rose-50/30 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-800">
                          <TrendingDown className="w-4 h-4" />
                          {t('Expenses', 'खर्च')}
                        </span>
                        <span className="text-xs font-black text-rose-800">
                          {currencyPrefix}{' '}
                          {activeMonthData.totalExpense.toLocaleString()}
                        </span>
                      </div>

                      {activeMonthData.expenseItems.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          {t('No expenses in this month.', 'यस महिनामा खर्च छैन।')}
                        </p>
                      ) : (
                        <div className="divide-y divide-rose-100">
                          {activeMonthData.expenseItems.map((item) => {
                            const isEditingThis = editingExpenseId === item.id;
                            const isSavingThis =
                              updateExpenseMonthMutation.isPending &&
                              updateExpenseMonthMutation.variables?.expenseId ===
                                item.id;

                            return (
                              <div key={item.id} className="py-2.5 text-xs space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div>
                                    <p className="font-bold text-slate-800">
                                      {item.title}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                                      {item.date && (
                                        <span>{formatDualDate(item.date)}</span>
                                      )}
                                      {item.billingMonthLabel && (
                                        <span className="px-1.5 py-0.5 rounded bg-white border border-rose-200 text-rose-700 font-semibold">
                                          {formatDualMonthLabel(
                                            item.billingMonthLabel,
                                            activeLang
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        isEditingThis
                                          ? setEditingExpenseId(null)
                                          : startEditingExpenseMonth(item)
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white hover:bg-rose-100 text-slate-700 border border-rose-200 text-[10px] font-bold transition cursor-pointer"
                                      title={t('Edit Month', 'महिना सम्पादन गर्नुहोस्')}
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>{t('Month', 'महिना')}</span>
                                    </button>
                                    <span className="font-black text-rose-700">
                                      {currencyPrefix} {item.amount.toLocaleString()}
                                    </span>
                                  </div>
                                </div>

                                {isEditingThis && (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <select
                                      value={draftMonthValue}
                                      onChange={(e) => setDraftMonthValue(e.target.value)}
                                      className="flex-1 min-w-[180px] rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500"
                                    >
                                      <option value="">
                                        {t(
                                          'Auto (From Expense Date)',
                                          'स्वचालित (खर्च मिति अनुसार)'
                                        )}
                                      </option>
                                      {cycleOptions.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>

                                    <button
                                      type="button"
                                      disabled={isSavingThis}
                                      onClick={() =>
                                        updateExpenseMonthMutation.mutate({
                                          expenseId: item.id,
                                          billingMonthLabel: draftMonthValue || null,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50"
                                    >
                                      {isSavingThis ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5" />
                                      )}
                                      <span>{t('Save', 'सुरक्षित गर्नुहोस्')}</span>
                                    </button>

                                    <button
                                      type="button"
                                      disabled={isSavingThis}
                                      onClick={() => {
                                        setEditingExpenseId(null);
                                        setDraftMonthValue('');
                                      }}
                                      className="inline-flex items-center px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                                    >
                                      {t('Cancel', 'रद्द गर्नुहोस्')}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">{t('Tenant & Room', 'भाडावाल र कोठा')}</th>
                    <th className="py-3 px-4">{t('Month', 'महिना')}</th>
                    <th className="py-3 px-4">{t('Paid Amount', 'भुक्तानी रकम')}</th>
                    <th className="py-3 px-4">{t('Status', 'अवस्था')}</th>
                    <th className="py-3 px-4 text-right">{t('Delete', 'मेटाउनुहोस्')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lastMonthPaidReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        {t(
                          'No paid receipts from last month.',
                          'गत महिनाको कुनै भुक्तानी रसिद छैन।'
                        )}
                      </td>
                    </tr>
                  ) : (
                    lastMonthPaidReceipts.map((r) => {
                      const isDeletingThis =
                        deleteReceiptMutation.isPending &&
                        deleteReceiptMutation.variables === r.id;

                      return (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4">
                            <p className="font-extrabold text-slate-900">{r.tenant_name}</p>
                            <p className="text-[11px] text-slate-500">
                              {t('Room', 'कोठा')} {r.room_number}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            {formatCanonicalBSKey(
                              getUnifiedMonthKey(r, [r.paid_at, r.due_date, r.created_at]),
                              activeLang
                            )}
                          </td>
                          <td className="py-3 px-4 font-black text-emerald-700">
                            {currencyPrefix}{' '}
                            {Number(r.total_payable || 0).toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                              {td(r.status_display)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              disabled={deleteReceiptMutation.isPending}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    t(
                                      `Delete receipt for ${r.tenant_name} (Room ${r.room_number})?`,
                                      `${r.tenant_name} (कोठा ${r.room_number}) को रसिद मेटाउने हो?`
                                    )
                                  )
                                ) {
                                  deleteReceiptMutation.mutate(r.id);
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 font-extrabold text-[11px] transition cursor-pointer disabled:opacity-50"
                            >
                              {isDeletingThis ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>{t('Delete', 'मेटाउनुहोस्')}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
