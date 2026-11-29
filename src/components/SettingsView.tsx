import React, { useEffect, useState } from 'react';
import { Check, LogIn, LogOut, RotateCcw } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { LanguageMode, ShopProfile } from '../types/business';
import { getCopy, normalizeLanguageCode, SUPPORTED_LANGUAGES } from '../utils/i18n';

interface SettingsViewProps {
  profile: ShopProfile;
  language: LanguageMode;
  user: User | null;
  onUpdateProfile: (updates: Partial<ShopProfile>) => Promise<void>;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onResetSampleData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  language,
  user,
  onUpdateProfile,
  onSignIn,
  onSignOut,
  onResetSampleData,
}) => {
  const t = getCopy(language);
  const [shopName, setShopName] = useState(profile.shopName);
  const [ownerName, setOwnerName] = useState(profile.ownerName);
  const [phone, setPhone] = useState(profile.phone || '');
  const [address, setAddress] = useState(profile.address || '');

  const isPresetLang = (code: string) =>
    SUPPORTED_LANGUAGES.some((opt) => opt.code.toLowerCase() === code.toLowerCase());

  const [preferredLanguage, setPreferredLanguage] = useState<string>(
    isPresetLang(profile.preferredLanguage) ? profile.preferredLanguage : 'custom'
  );
  const [customLanguage, setCustomLanguage] = useState<string>(
    isPresetLang(profile.preferredLanguage) ? '' : String(profile.preferredLanguage || '')
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(profile.lowStockThreshold)
  );
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(
    profile.voiceReplyEnabled
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setShopName(profile.shopName);
    setOwnerName(profile.ownerName);
    setPhone(profile.phone || '');
    setAddress(profile.address || '');
    if (isPresetLang(profile.preferredLanguage)) {
      setPreferredLanguage(profile.preferredLanguage);
      setCustomLanguage('');
    } else {
      setPreferredLanguage('custom');
      setCustomLanguage(String(profile.preferredLanguage || ''));
    }
    setLowStockThreshold(String(profile.lowStockThreshold));
    setVoiceReplyEnabled(profile.voiceReplyEnabled);
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim() || !ownerName.trim()) return;
    setSaving(true);
    try {
      const resolvedLang =
        preferredLanguage === 'custom'
          ? normalizeLanguageCode(customLanguage, 'auto')
          : normalizeLanguageCode(preferredLanguage, 'auto');

      await onUpdateProfile({
        shopName: shopName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        preferredLanguage: resolvedLang,
        lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 10),
        voiceReplyEnabled,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900">
          Shop &amp; Assistant Settings
        </h1>
        <p className="text-sm text-slate-600">
          Configure your Kirana store profile, universal assistant language, and cloud sync.
        </p>
      </div>

      {/* Store Profile & Preferences Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-shop-name" className="block text-xs font-medium text-slate-600 mb-1">
              Shop Name *
            </label>
            <input
              id="set-shop-name"
              type="text"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-owner-name" className="block text-xs font-medium text-slate-600 mb-1">
              Owner Name *
            </label>
            <input
              id="set-owner-name"
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-phone" className="block text-xs font-medium text-slate-600 mb-1">
              Shop Phone
            </label>
            <input
              id="set-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="set-address" className="block text-xs font-medium text-slate-600 mb-1">
              Shop Address
            </label>
            <input
              id="set-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-lang" className="block text-xs font-medium text-slate-600 mb-1">
              Preferred Assistant Language
            </label>
            <select
              id="set-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {SUPPORTED_LANGUAGES.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.nativeName}
                </option>
              ))}
              <option value="custom">Other Language (Custom Code)</option>
            </select>
          </div>

          {preferredLanguage === 'custom' && (
            <div>
              <label htmlFor="set-custom-lang" className="block text-xs font-medium text-slate-600 mb-1">
                Custom Language (BCP-47 or Name)
              </label>
              <input
                id="set-custom-lang"
                type="text"
                value={customLanguage}
                onChange={(e) => setCustomLanguage(e.target.value)}
                placeholder="e.g. it-IT, ru-RU, th-TH, vi-VN"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="set-threshold" className="block text-xs font-medium text-slate-600 mb-1">
              Default Low Stock Alert Level
            </label>
            <input
              id="set-threshold"
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-3 pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={voiceReplyEnabled}
            onChange={(e) => setVoiceReplyEnabled(e.target.checked)}
            className="w-4 h-4 accent-emerald-700 rounded"
          />
          <span className="text-sm text-slate-700">
            Speak AI confirmations aloud using Text-to-Speech
          </span>
        </label>

        <div className="flex items-center justify-between pt-2">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <Check className="w-4 h-4" />
              Settings saved
            </span>
          ) : (
            <span />
          )}

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? 'Saving…' : t.actions.saveSettings}
          </button>
        </div>
      </form>

      {/* Cloud Account & Sample Data Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-display font-semibold text-slate-900">
          Firebase Cloud Sync &amp; Sample Data
        </h2>
        <p className="text-sm text-slate-600">
          {user
            ? `Signed in as ${user.email || user.displayName}. All sales, expenses, inventory, and khata records sync to Firestore in real time.`
            : 'You are currently using the local Demo Store workspace. Sign in with Google to save your Kirana ledger permanently in Firebase Firestore.'}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void onResetSampleData()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Load Sample Kirana Data</span>
          </button>
        </div>
      </section>
    </div>
  );
};
