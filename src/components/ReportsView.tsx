import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type {
  CreditRecord,
  ExpenseRecord,
  InventoryItem,
  LanguageMode,
  SaleRecord,
} from '../types/business';
import { getCopy } from '../utils/i18n';
import {
  buildLedgerCsv,
  calculateExpenseBreakdown,
  calculateSummaryMetrics,
  formatINR,
  getLastNDates,
  getTodayISO,
} from '../utils/ledger';

interface ReportsViewProps {
  language: LanguageMode;
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  inventory: InventoryItem[];
  credits: CreditRecord[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  language,
  sales,
  expenses,
  inventory,
  credits,
}) => {
  const t = getCopy(language);
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all'>('all');

  const { filteredSales, filteredExpenses } = useMemo(() => {
    const today = getTodayISO();
    if (range === 'today') {
      return {
        filteredSales: sales.filter((s) => s.date === today),
        filteredExpenses: expenses.filter((e) => e.date === today),
      };
    }
    if (range === '7d' || range === '30d') {
      const allowed = new Set(getLastNDates(range === '7d' ? 7 : 30));
      return {
        filteredSales: sales.filter((s) => allowed.has(s.date)),
        filteredExpenses: expenses.filter((e) => allowed.has(e.date)),
      };
    }
    return { filteredSales: sales, filteredExpenses: expenses };
  }, [sales, expenses, range]);

  const metrics = useMemo(
    () =>
      calculateSummaryMetrics(
        filteredSales,
        filteredExpenses,
        inventory,
        credits,
        getTodayISO()
      ),
    [filteredSales, filteredExpenses, inventory, credits]
  );

  const expenseBreakdown = useMemo(
    () => calculateExpenseBreakdown(filteredExpenses),
    [filteredExpenses]
  );

  const paymentMethodTotals = useMemo(() => {
    const map: Record<string, number> = { cash: 0, upi: 0, card: 0, credit: 0 };
    for (const s of filteredSales) {
      map[s.paymentMethod] = (map[s.paymentMethod] || 0) + s.amount;
    }
    return map;
  }, [filteredSales]);

  const handleDownloadCsv = () => {
    const csv = buildLedgerCsv(filteredSales, filteredExpenses, credits);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyapaarvoice-report-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
            Business Reports & Profit Analysis
          </h1>
          <p className="text-sm text-slate-600">
            Accurate P&L breakdown, payment collections, and CSV ledger export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  range === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-medium hover:bg-emerald-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>{t.actions.exportCsv}</span>
          </button>
        </div>
      </div>

      {/* P&L Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Gross Revenue</div>
          <div className="mt-2 text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {formatINR(metrics.totalSales)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {filteredSales.length} sales transactions
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Total Expenses</div>
          <div className="mt-2 text-2xl font-mono font-bold text-rose-700 tabular-nums">
            {formatINR(metrics.totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {filteredExpenses.length} expense entries
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Net Profit</div>
          <div
            className={`mt-2 text-2xl font-mono font-bold tabular-nums ${
              metrics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatINR(metrics.netProfit)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Profit margin · {metrics.profitMarginPct}%
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="text-xs font-medium text-slate-500">Inventory Valuation</div>
          <div className="mt-2 text-2xl font-mono font-bold text-slate-900 tabular-nums">
            {formatINR(metrics.inventoryValue)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {inventory.length} active SKUs
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Expense Breakdown */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <h2 className="text-base font-display font-semibold text-slate-900 mb-4">
            Expense Breakdown by Category
          </h2>
          {expenseBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500">No expenses in this period.</p>
          ) : (
            <div className="space-y-4">
              {expenseBreakdown.map((row) => (
                <div key={row.category}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium capitalize text-slate-800">
                      {row.category}
                    </span>
                    <span className="font-mono text-slate-700 tabular-nums">
                      {formatINR(row.total)} ({row.percentage}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, row.percentage)}%` }}
                      className="h-full bg-emerald-600 rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Sales by Payment Method */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <h2 className="text-base font-display font-semibold text-slate-900 mb-4">
            Sales by Payment Mode
          </h2>
          <div className="divide-y divide-slate-100">
            {(['cash', 'upi', 'card', 'credit'] as const).map((mode) => (
              <div key={mode} className="py-3 flex items-center justify-between text-sm">
                <span className="font-medium uppercase text-slate-700">{mode}</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatINR(paymentMethodTotals[mode] || 0)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
