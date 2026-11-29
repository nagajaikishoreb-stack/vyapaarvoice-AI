import { lazy, Suspense, useState } from 'react';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LayoutShell } from './components/LayoutShell';
import { useShopStore } from './hooks/useShopStore';
import type { AppPage } from './types/business';

const VoiceAssistantView = lazy(() =>
  import('./components/VoiceAssistantView').then((m) => ({ default: m.VoiceAssistantView }))
);
const SalesView = lazy(() =>
  import('./components/SalesView').then((m) => ({ default: m.SalesView }))
);
const ExpensesView = lazy(() =>
  import('./components/ExpensesView').then((m) => ({ default: m.ExpensesView }))
);
const InventoryView = lazy(() =>
  import('./components/InventoryView').then((m) => ({ default: m.InventoryView }))
);
const CreditView = lazy(() =>
  import('./components/CreditView').then((m) => ({ default: m.CreditView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

function ViewLoadingFallback() {
  return (
    <div className="space-y-4">
      <div className="h-36 rounded-2xl bg-slate-200/70 animate-pulse" />
      <div className="h-48 rounded-2xl bg-slate-200/70 animate-pulse" />
    </div>
  );
}

function VyapaarVoiceApp() {
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const store = useShopStore();

  return (
    <LayoutShell
      activePage={activePage}
      onNavigate={setActivePage}
      language={store.language}
      onChangeLanguage={(lang) => void store.setLanguage(lang)}
      profile={store.profile}
      user={store.user}
      onSignIn={() => void store.handleGoogleSignIn()}
      onSignOut={() => void store.handleSignOut()}
      lowStockCount={store.summary.lowStockCount}
    >
      {store.authError && (
        <div
          role="alert"
          className="mb-4 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800"
        >
          {store.authError}
        </div>
      )}

      {store.loadingData ? (
        <div className="space-y-4">
          <div className="h-44 rounded-2xl bg-slate-200/70 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 rounded-2xl bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        </div>
      ) : (
        <Suspense fallback={<ViewLoadingFallback />}>
          {activePage === 'dashboard' && (
            <DashboardView
              profile={store.profile}
              language={store.language}
              summary={store.summary}
              sales={store.sales}
              expenses={store.expenses}
              inventory={store.inventory}
              credits={store.credits}
              onNavigate={setActivePage}
              isCloudMode={store.isCloudMode}
              onSignIn={() => void store.handleGoogleSignIn()}
            />
          )}

          {activePage === 'voice' && (
            <VoiceAssistantView
              language={store.language}
              aiConfigured={store.aiConfigured}
              voiceReplyEnabled={store.profile.voiceReplyEnabled}
              voiceLogs={store.voiceLogs}
              onInterpret={store.interpretVoiceCommand}
              onInterpretAudio={store.interpretVoiceAudio}
              onConfirmSale={store.addSale}
              onConfirmExpense={store.addExpense}
              onConfirmInventory={store.addInventoryItem}
              onConfirmCredit={store.addCustomerCredit}
              onConfirmCreditPayment={store.recordCreditPayment}
              onLogVoice={store.addVoiceLog}
            />
          )}

          {activePage === 'sales' && (
            <SalesView
              language={store.language}
              sales={store.sales}
              onAddSale={store.addSale}
              onDeleteSale={store.deleteSale}
            />
          )}

          {activePage === 'expenses' && (
            <ExpensesView
              language={store.language}
              expenses={store.expenses}
              onAddExpense={store.addExpense}
              onDeleteExpense={store.deleteExpense}
            />
          )}

          {activePage === 'inventory' && (
            <InventoryView
              language={store.language}
              inventory={store.inventory}
              defaultThreshold={store.profile.lowStockThreshold}
              onAddItem={store.addInventoryItem}
              onAdjustQuantity={store.adjustInventoryQuantity}
              onDeleteItem={store.deleteInventoryItem}
            />
          )}

          {activePage === 'credit' && (
            <CreditView
              language={store.language}
              shopName={store.profile.shopName}
              credits={store.credits}
              onAddCredit={store.addCustomerCredit}
              onRecordPayment={store.recordCreditPayment}
              onDeleteCredit={store.deleteCredit}
            />
          )}

          {activePage === 'reports' && (
            <ReportsView
              language={store.language}
              sales={store.sales}
              expenses={store.expenses}
              inventory={store.inventory}
              credits={store.credits}
            />
          )}

          {activePage === 'settings' && (
            <SettingsView
              profile={store.profile}
              language={store.language}
              user={store.user}
              onUpdateProfile={store.updateProfile}
              onSignIn={store.handleGoogleSignIn}
              onSignOut={store.handleSignOut}
              onResetSampleData={store.resetDemoData}
            />
          )}
        </Suspense>
      )}
    </LayoutShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VyapaarVoiceApp />
    </ErrorBoundary>
  );
}
