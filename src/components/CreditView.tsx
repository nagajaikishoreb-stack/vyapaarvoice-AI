import React, { useMemo, useState } from 'react';
import { Check, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import type { CreditRecord, LanguageMode } from '../types/business';
import { getCopy } from '../utils/i18n';
import { formatINR, getCreditBalance } from '../utils/ledger';

interface CreditViewProps {
  language: LanguageMode;
  shopName: string;
  credits: CreditRecord[];
  onAddCredit: (input: {
    customerName: string;
    amount: number;
    phone?: string;
    lastNote?: string;
  }) => Promise<void>;
  onRecordPayment: (creditId: string, amount: number, note?: string) => Promise<boolean>;
  onDeleteCredit: (creditId: string) => Promise<void>;
}

export const CreditView: React.FC<CreditViewProps> = ({
  language,
  shopName,
  credits,
  onAddCredit,
  onRecordPayment,
  onDeleteCredit,
}) => {
  const t = getCopy(language);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'settled'>('all');
  const [showForm, setShowForm] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Payment modal/inline state
  const [payingId, setPayingId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredCredits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return credits.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        (c.phone || '').includes(q) ||
        (c.lastNote || '').toLowerCase().includes(q)
      );
    });
  }, [credits, search, statusFilter]);

  const totalDue = useMemo(
    () =>
      credits
        .filter((c) => c.status === 'open')
        .reduce((acc, c) => acc + getCreditBalance(c), 0),
    [credits]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!customerName.trim()) {
      setFormError('Customer name is required.');
      return;
    }
    if (!Number.isFinite(numAmt) || numAmt <= 0 || numAmt > 10000000) {
      setFormError('Enter a valid credit amount greater than ₹0.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await onAddCredit({
        customerName: customerName.trim(),
        amount: numAmt,
        phone: phone.trim() || undefined,
        lastNote: note.trim() || 'Kirana credit items',
      });
      setCustomerName('');
      setAmount('');
      setPhone('');
      setNote('');
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to add credit.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePaymentSubmit = async (credit: CreditRecord) => {
    const due = getCreditBalance(credit);
    const numPay = Number(payAmount);
    if (!Number.isFinite(numPay) || numPay <= 0 || numPay > due) {
      setFormError(`Enter a payment between ₹1 and ${formatINR(due)}.`);
      return;
    }
    setFormError(null);
    await onRecordPayment(credit.id, numPay, `Received ${formatINR(numPay)}`);
    setPayingId(null);
    setPayAmount('');
  };

  const copyReminder = async (credit: CreditRecord) => {
    const due = formatINR(getCreditBalance(credit));
    const msg =
      language === 'te'
        ? `నమస్కారం ${credit.customerName} గారు, ${shopName} లో మీ బాకీ ${due} ఉంది. దయచేసి వీలైనప్పుడు చెల్లించండి.`
        : `Namaskaram ${credit.customerName}, friendly reminder from ${shopName}: your pending khata balance is ${due}. Thank you!`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedId(credit.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard denial in non-HTTPS contexts
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
            Customer Credit (Khata) Management
          </h1>
          <p className="text-sm text-slate-600 tabular-nums">
            Total pending receivable · {formatINR(totalDue)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? t.actions.cancel : t.actions.addCredit}</span>
        </button>
      </div>

      {formError && (
        <div role="alert" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
          {formError}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-emerald-200 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-base font-display font-semibold text-slate-900">
            Give Customer Credit (Appu / Khata)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="cred-name" className="block text-xs font-medium text-slate-600 mb-1">
                Customer Name *
              </label>
              <input
                id="cred-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Ramesh"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cred-amount" className="block text-xs font-medium text-slate-600 mb-1">
                Credit Amount (₹) *
              </label>
              <input
                id="cred-amount"
                type="number"
                min="1"
                step="any"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="300"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="cred-phone" className="block text-xs font-medium text-slate-600 mb-1">
                Phone Number (Optional)
              </label>
              <input
                id="cred-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98480 12345"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="cred-note" className="block text-xs font-medium text-slate-600 mb-1">
                Items / Note
              </label>
              <input
                id="cred-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Rice & Cooking Oil"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
            >
              {submitting ? 'Saving…' : 'Save Credit Entry'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name or phone…"
            aria-label="Search customer credit"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'open', 'settled'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Customer Khata List */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {filteredCredits.length === 0 ? (
          <div className="py-12 px-4 text-center">
            <p className="text-sm text-slate-600">No customer credit records match your filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredCredits.map((credit) => {
              const due = getCreditBalance(credit);
              const isPaying = payingId === credit.id;
              return (
                <div key={credit.id} className="p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-slate-900 truncate">
                          {credit.customerName}
                        </h3>
                        <span
                          className={`text-xs font-medium ${
                            credit.status === 'settled' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          · {credit.status === 'settled' ? 'Settled' : 'Balance Due'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                        {credit.phone || 'No phone'} · {credit.lastNote || 'Khata entry'} · Total{' '}
                        {formatINR(credit.totalCredit)} / Paid {formatINR(credit.paidAmount)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <div className="text-right mr-2">
                        <div className="text-xs text-slate-500">Balance Due</div>
                        <div
                          className={`text-lg font-mono font-bold tabular-nums ${
                            due > 0 ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {formatINR(due)}
                        </div>
                      </div>

                      {credit.status === 'open' && due > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setPayingId(isPaying ? null : credit.id);
                              setPayAmount(String(due));
                            }}
                            className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 whitespace-nowrap"
                          >
                            Record Payment
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyReminder(credit)}
                            aria-label={`Copy reminder for ${credit.customerName}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            {copiedId === credit.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === credit.id ? 'Copied' : 'Reminder'}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => void onDeleteCredit(credit.id)}
                        aria-label={`Delete credit record for ${credit.customerName}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isPaying && (
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <label className="text-xs font-medium text-slate-600">
                        Received Amount (₹):
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={due}
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="w-32 px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-mono tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePaymentSubmit(credit)}
                        className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                      >
                        Save Payment
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayingId(null)}
                        className="px-3 py-1.5 rounded-lg text-xs text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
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
  );
};
