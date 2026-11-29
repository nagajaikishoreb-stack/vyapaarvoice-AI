import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  IndianRupee,
  Mic,
  Package,
  Plus,
  TrendingUp,
} from 'lucide-react';
import type {
  AppPage,
  CreditRecord,
  ExpenseRecord,
  InventoryItem,
  LanguageMode,
  SaleRecord,
  ShopProfile,
} from '../types/business';
import { getCopy } from '../utils/i18n';
import {
  calculateDailyTrend,
  formatINR,
  getCreditBalance,
  type SummaryMetrics,
} from '../utils/ledger';

interface DashboardViewProps {
  profile: ShopProfile;
  language: LanguageMode;
  summary: SummaryMetrics;
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  inventory: InventoryItem[];
  credits: CreditRecord[];
  onNavigate: (page: AppPage) => void;
  isCloudMode: boolean;
  onSignIn: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  language,
  summary,
  sales,
  expenses,
  inventory,
  credits,
  onNavigate,
  isCloudMode,
  onSignIn,
}) => {
  const t = getCopy(language);

  const trend = useMemo(
    () => calculateDailyTrend(sales, expenses, 7),
    [sales, expenses]
  );

  const maxChartValue = useMemo(() => {
    const vals = trend.flatMap((p) => [p.sales, p.expenses]);
    return Math.max(1000, ...vals);
  }, [trend]);

  const lowStockItems = useMemo(
    () => inventory.filter((item) => item.quantity <= item.reorderLevel),
    [inventory]
  );

  const openCredits = useMemo(
    () => credits.filter((c) => c.status === 'open' && getCreditBalance(c) > 0),
    [credits]
  );

  const recentSales = sales.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Hero Voice Strip */}
      <section className="rounded-2xl bg-[#043927] text-white overflow-hidden border border-emerald-900/40 grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-emerald-200/90">
              {profile.shopName} · {t.tagline}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-display font-bold tracking-tight text-white [text-wrap:balance]">
              {t.heroGreeting}
            </h1>
            <p className="mt-2 text-sm text-emerald-100/85 max-w-2xl">
              {t.voiceIntro}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>{t.actions.tapToSpeak}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-900/70 hover:bg-emerald-800/80 text-white border border-emerald-700/60 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t.actions.addSale}</span>
            </button>
            {!isCloudMode && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <span>Sync with Google Account</span>
              </button>
            )}
          </div>
        </div>

        <div className="hidden lg:block lg:col-span-4 relative min-h-[220px]">
          <img
            src="/src/assets/images/kirana_store_banner_1795931743156.jpg"
            alt="Indian Kirana Store Counter"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#043927] via-[#043927]/30 to-transparent" />
        </div>
      </section>

      {/* 4 Primary KPI Cards */}
      <section aria-label="Business Summary Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.kpis.todaySales}</span>
            <IndianRupee className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold text-slate-900 tabular-nums">
            {formatINR(summary.todaySales)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Total recorded · {formatINR(summary.totalSales)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.kpis.todayExpenses}</span>
            <TrendingUp className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold text-slate-900 tabular-nums">
            {formatINR(summary.todayExpenses)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Total expenses · {formatINR(summary.totalExpenses)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.kpis.netProfit}</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-700" />
          </div>
          <div
            className={`mt-2 text-2xl sm:text-3xl font-mono font-semibold tabular-nums ${
              summary.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {formatINR(summary.netProfit)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Margin · {summary.profitMarginPct}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">{t.kpis.pendingCredit}</span>
            <BookOpen className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-mono font-semibold text-slate-900 tabular-nums">
            {formatINR(summary.pendingCreditTotal)}
          </div>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.openCreditCustomers} customers pending
          </p>
        </div>
      </section>

      {/* Chart & Alerts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 7-Day Sales vs Expenses Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900">
                7-Day Sales & Expense Cashflow
              </h2>
              <p className="text-xs text-slate-500">
                Emerald: Daily Sales · Amber: Daily Expenses
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              View Full Report
            </button>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-48 pt-4 border-b border-slate-100">
            {trend.map((pt) => {
              const salesHeight = Math.max(4, Math.round((pt.sales / maxChartValue) * 140));
              const expHeight = Math.max(4, Math.round((pt.expenses / maxChartValue) * 140));
              return (
                <div key={pt.date} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="flex items-end gap-1 h-[145px]">
                    <div
                      title={`Sales: ${formatINR(pt.sales)}`}
                      style={{ height: `${pt.sales > 0 ? salesHeight : 3}px` }}
                      className="w-3 sm:w-4 rounded-t-md bg-emerald-600 transition-all"
                    />
                    <div
                      title={`Expenses: ${formatINR(pt.expenses)}`}
                      style={{ height: `${pt.expenses > 0 ? expHeight : 3}px` }}
                      className="w-3 sm:w-4 rounded-t-md bg-amber-400 transition-all"
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actionable Store Alerts: Low Stock + Pending Credit */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-display font-semibold text-slate-900">
                Shopkeeper Alerts
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {lowStockItems.length} low stock · {openCredits.length} credit due
              </span>
            </div>

            {lowStockItems.length === 0 && openCredits.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">
                All inventory stocks and customer khatas are healthy today.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {lowStockItems.slice(0, 3).map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 tabular-nums">
                          Left: {item.quantity} {item.unit} · Reorder at {item.reorderLevel}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inventory')}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
                    >
                      Restock
                    </button>
                  </div>
                ))}

                {openCredits.slice(0, 2).map((cred) => (
                  <div key={cred.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-emerald-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {cred.customerName}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {cred.lastNote || 'Khata balance pending'}
                        </div>
                      </div>
                    </div>
                    <span className="text-sm font-mono font-semibold text-amber-700 tabular-nums shrink-0">
                      {formatINR(getCreditBalance(cred))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-emerald-700"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Manage Inventory</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('credit')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800"
            >
              <span>Open Khata Book</span>
            </button>
          </div>
        </div>
      </section>

      {/* Recent Sales Activity */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-display font-semibold text-slate-900">
            Recent Sales Ledger
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            View All Sales
          </button>
        </div>

        {recentSales.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-slate-500">No sales recorded yet.</p>
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="mt-3 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
            >
              Record First Sale by Voice
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Items / Summary</th>
                  <th className="py-2.5 pr-4">Payment</th>
                  <th className="py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentSales.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {s.date}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{s.itemSummary}</div>
                      <div className="text-xs text-slate-500">
                        {s.customerName || 'Counter Sale'} · {s.source === 'voice' ? 'Voice AI' : 'Manual'}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium uppercase text-slate-600">
                      {s.paymentMethod}
                    </td>
                    <td className="py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatINR(s.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
