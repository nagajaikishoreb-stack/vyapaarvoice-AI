import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import type {
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecord,
  LanguageMode,
} from '../types/business';
import { getCopy } from '../utils/i18n';
import { formatINR, getTodayISO, validateExpenseInput } from '../utils/ledger';

interface ExpensesViewProps {
  language: LanguageMode;
  expenses: ExpenseRecord[];
  onAddExpense: (input: {
    amount: number;
    category: ExpenseCategory;
    description: string;
    paymentMethod: ExpensePaymentMethod;
    source: 'manual' | 'voice';
    date: string;
  }) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

const EXPENSE_CATEGORIES: { value: ExpenseCategory; label: string }[] = [
  { value: 'stock', label: 'Wholesale Stock' },
  { value: 'rent', label: 'Shop Rent' },
  { value: 'electricity', label: 'Electricity & Bills' },
  { value: 'transport', label: 'Transport & Delivery' },
  { value: 'staff', label: 'Staff & Helper' },
  { value: 'misc', label: 'Miscellaneous' },
];

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  language,
  expenses,
  onAddExpense,
  onDeleteExpense,
}) => {
  const t = getCopy(language);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [showForm, setShowForm] = useState(false);

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('stock');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod>('cash');
  const [date, setDate] = useState(getTodayISO());
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.date.includes(q)
      );
    });
  }, [expenses, search, categoryFilter]);

  const filteredTotal = useMemo(
    () => filteredExpenses.reduce((acc, e) => acc + e.amount, 0),
    [filteredExpenses]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    const err = validateExpenseInput({
      amount: numericAmount,
      description,
      date,
    });
    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onAddExpense({
        amount: numericAmount,
        category,
        description: description.trim(),
        paymentMethod,
        source: 'manual',
        date,
      });
      setAmount('');
      setDescription('');
      setDate(getTodayISO());
      setShowForm(false);
    } catch (submitErr) {
      setFormError(
        submitErr instanceof Error ? submitErr.message : 'Unable to save expense.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
            {t.nav.expenses} Management
          </h1>
          <p className="text-sm text-slate-600 tabular-nums">
            Showing {filteredExpenses.length} entries · Total {formatINR(filteredTotal)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? t.actions.cancel : t.actions.addExpense}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-display font-semibold text-slate-900">
            Record New Expense
          </h2>

          {formError && (
            <div role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="exp-amount" className="block text-xs font-medium text-slate-600 mb-1">
                Amount (₹) *
              </label>
              <input
                id="exp-amount"
                type="number"
                min="1"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1200"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="exp-category" className="block text-xs font-medium text-slate-600 mb-1">
                Category
              </label>
              <select
                id="exp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exp-desc" className="block text-xs font-medium text-slate-600 mb-1">
                Description *
              </label>
              <input
                id="exp-desc"
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Wholesale rice bags delivery"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="exp-method" className="block text-xs font-medium text-slate-600 mb-1">
                Paid Via
              </label>
              <select
                id="exp-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-date" className="block text-xs font-medium text-slate-600 mb-1">
                Date
              </label>
              <input
                id="exp-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : 'Save Expense'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expense description or date…"
            aria-label="Search expenses"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <select
          aria-label="Filter expenses by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
        >
          <option value="all">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Expense Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filteredExpenses.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm text-slate-600">No expenses recorded for this filter.</p>
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="mt-3 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
            >
              {t.actions.addExpense}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {e.date}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{e.description}</div>
                      <div className="text-xs text-slate-500">
                        Paid via {e.paymentMethod.toUpperCase()} · {e.source === 'voice' ? 'Voice AI' : 'Manual'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium capitalize text-slate-600">
                      {e.category}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                      {formatINR(e.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteExpense(e.id)}
                        aria-label={`Delete expense ${e.description}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
