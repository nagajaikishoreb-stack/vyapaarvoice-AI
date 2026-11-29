import React, { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import type { LanguageMode, PaymentMethod, SaleRecord } from '../types/business';
import { getCopy } from '../utils/i18n';
import { formatINR, getTodayISO, validateSaleInput } from '../utils/ledger';

interface SalesViewProps {
  language: LanguageMode;
  sales: SaleRecord[];
  onAddSale: (input: {
    amount: number;
    itemSummary: string;
    paymentMethod: PaymentMethod;
    customerName?: string;
    source: 'manual' | 'voice';
    note?: string;
    date: string;
  }) => Promise<void>;
  onDeleteSale: (saleId: string) => Promise<void>;
}

export const SalesView: React.FC<SalesViewProps> = ({
  language,
  sales,
  onAddSale,
  onDeleteSale,
}) => {
  const t = getCopy(language);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [showForm, setShowForm] = useState(false);

  const [amount, setAmount] = useState('');
  const [itemSummary, setItemSummary] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [customerName, setCustomerName] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (methodFilter !== 'all' && s.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        s.itemSummary.toLowerCase().includes(q) ||
        (s.customerName || '').toLowerCase().includes(q) ||
        s.date.includes(q)
      );
    });
  }, [sales, search, methodFilter]);

  const filteredTotal = useMemo(
    () => filteredSales.reduce((acc, s) => acc + s.amount, 0),
    [filteredSales]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    const err = validateSaleInput({
      amount: numericAmount,
      itemSummary,
      date,
    });
    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onAddSale({
        amount: numericAmount,
        itemSummary: itemSummary.trim(),
        paymentMethod,
        customerName: customerName.trim() || undefined,
        source: 'manual',
        date,
      });
      setAmount('');
      setItemSummary('');
      setCustomerName('');
      setDate(getTodayISO());
      setShowForm(false);
    } catch (submitErr) {
      setFormError(
        submitErr instanceof Error ? submitErr.message : 'Unable to save sale.'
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
            {t.nav.sales} Management
          </h1>
          <p className="text-sm text-slate-600 tabular-nums">
            Showing {filteredSales.length} entries · Total {formatINR(filteredTotal)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? t.actions.cancel : t.actions.addSale}</span>
        </button>
      </div>

      {/* Add Sale Form */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-display font-semibold text-slate-900">
            Record New Sale
          </h2>

          {formError && (
            <div role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="sale-amount" className="block text-xs font-medium text-slate-600 mb-1">
                Amount (₹) *
              </label>
              <input
                id="sale-amount"
                type="number"
                min="1"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sale-items" className="block text-xs font-medium text-slate-600 mb-1">
                Items Sold / Summary *
              </label>
              <input
                id="sale-items"
                type="text"
                required
                value={itemSummary}
                onChange={(e) => setItemSummary(e.target.value)}
                placeholder="e.g. 5kg Rice, Dal, Biscuits"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sale-method" className="block text-xs font-medium text-slate-600 mb-1">
                Payment Mode
              </label>
              <select
                id="sale-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI / PhonePe / GPay</option>
                <option value="card">Card</option>
                <option value="credit">Customer Khata Credit</option>
              </select>
            </div>

            <div>
              <label htmlFor="sale-customer" className="block text-xs font-medium text-slate-600 mb-1">
                Customer Name (Optional)
              </label>
              <input
                id="sale-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Customer"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sale-date" className="block text-xs font-medium text-slate-600 mb-1">
                Date
              </label>
              <input
                id="sale-date"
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
              {submitting ? 'Saving…' : 'Save Sale Entry'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items, customer, or YYYY-MM-DD…"
            aria-label="Search sales"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['all', 'cash', 'upi', 'card', 'credit'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setMethodFilter(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                methodFilter === mode
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode === 'all' ? 'All Modes' : mode.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Sales Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filteredSales.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm text-slate-600">No sales match your current filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setMethodFilter('all');
                setShowForm(true);
              }}
              className="mt-3 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
            >
              {t.actions.addSale}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Items / Customer</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {s.date}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.itemSummary}</div>
                      <div className="text-xs text-slate-500">
                        {s.customerName || 'Counter Sale'} · {s.source === 'voice' ? 'Voice AI' : 'Manual'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium uppercase text-slate-600">
                      {s.paymentMethod}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatINR(s.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void onDeleteSale(s.id)}
                        aria-label={`Delete sale ${s.itemSummary}`}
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
