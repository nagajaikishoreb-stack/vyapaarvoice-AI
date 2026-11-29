import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Globe,
  IndianRupee,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mic,
  MoreHorizontal,
  Package,
  Receipt,
  Settings,
  Store,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppPage, LanguageMode, ShopProfile } from '../types/business';
import { getCopy, getLanguageOption, SUPPORTED_LANGUAGES } from '../utils/i18n';

interface LayoutShellProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  language: LanguageMode;
  onChangeLanguage: (lang: LanguageMode) => void;
  profile: ShopProfile;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  lowStockCount: number;
  children: React.ReactNode;
}

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activePage,
  onNavigate,
  language,
  onChangeLanguage,
  profile,
  user,
  onSignIn,
  onSignOut,
  lowStockCount,
  children,
}) => {
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const t = getCopy(language);
  const isKnownLang = SUPPORTED_LANGUAGES.some(
    (opt) => opt.code.toLowerCase() === String(language).toLowerCase()
  );
  const currentLangOption = getLanguageOption(language);

  const navItems: {
    id: AppPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'voice', label: t.nav.voice, icon: Mic },
    { id: 'sales', label: t.nav.sales, icon: IndianRupee },
    { id: 'expenses', label: t.nav.expenses, icon: Receipt },
    {
      id: 'inventory',
      label: t.nav.inventory,
      icon: Package,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
    },
    { id: 'credit', label: t.nav.credit, icon: BookOpen },
    { id: 'reports', label: t.nav.reports, icon: BarChart3 },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  const activeTitle =
    navItems.find((item) => item.id === activePage)?.label || t.nav.dashboard;

  return (
    <div className="min-h-screen bg-[#f6f9f7] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#043927] text-white border-r border-emerald-950/40 z-30">
        <div className="px-5 py-5 border-b border-emerald-800/50 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Store className="w-5 h-5 text-emerald-300" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-base tracking-tight text-white truncate">
              VyapaarVoice AI
            </div>
            <div className="text-xs text-emerald-200/80 truncate">
              {profile.shopName}
            </div>
          </div>
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-emerald-100/85 hover:bg-emerald-900/60 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="text-xs font-mono tabular-nums text-amber-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-emerald-800/50">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/shopkeeper_avatar_1795931744478.jpg"
              alt={profile.ownerName}
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-emerald-500/40 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-white truncate">
                {profile.ownerName}
              </div>
              <div className="text-xs text-emerald-200/75 truncate">
                {user ? 'Cloud Synced' : 'Local Demo Store'}
              </div>
            </div>
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out of Google account"
                title="Sign out"
                className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800/60 hover:text-white transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                aria-label="Sign in with Google"
                title="Sign in with Google"
                className="p-2 rounded-lg text-emerald-200 hover:bg-emerald-800/60 hover:text-white transition-colors"
              >
                <LogIn className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Header Bar (3-zone contract) */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden font-display font-bold text-base text-emerald-900 whitespace-nowrap shrink-0">
              VyapaarVoice
            </span>
            <span className="hidden lg:inline font-display font-semibold text-base text-slate-900 whitespace-nowrap truncate">
              {activeTitle}
            </span>
          </div>

          {/* Universal Multilingual Language Selector */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Globe className="w-4 h-4 text-emerald-700 shrink-0 hidden sm:block" aria-hidden="true" />
            <label htmlFor="header-language-select" className="sr-only">
              Select language
            </label>
            <select
              id="header-language-select"
              aria-label="Language selection"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="min-h-[36px] max-w-[180px] sm:max-w-[220px] px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 cursor-pointer"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
              {!isKnownLang && (
                <option value={language}>
                  {currentLangOption.nativeName}
                </option>
              )}
            </select>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>{t.actions.askAssistant}</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (<= 15% viewport height) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-16"
      >
        {(
          [
            { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
            { id: 'sales', label: t.nav.sales, icon: IndianRupee },
            { id: 'voice', label: t.nav.voice, icon: Mic },
            { id: 'credit', label: t.nav.credit, icon: BookOpen },
          ] as { id: AppPage; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                onNavigate(item.id);
              }}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium transition-colors ${
                isActive ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-medium transition-colors ${
            mobileMoreOpen || ['expenses', 'inventory', 'reports', 'settings'].includes(activePage)
              ? 'text-emerald-700'
              : 'text-slate-500'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span>{t.nav.more}</span>
        </button>
      </nav>

      {/* Mobile More Drawer */}
      {mobileMoreOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-sm flex items-end">
          <div className="w-full bg-white rounded-t-3xl p-5 pb-8 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <span className="font-display font-semibold text-base text-slate-900">
                {profile.shopName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {navItems
                .filter((item) =>
                  ['expenses', 'inventory', 'reports', 'settings'].includes(item.id)
                )
                .map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileMoreOpen(false);
                      }}
                      className={`flex items-center gap-3 p-3.5 rounded-xl border text-sm font-medium ${
                        isActive
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
