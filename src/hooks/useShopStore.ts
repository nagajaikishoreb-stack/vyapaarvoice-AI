import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutUser } from '../firebase';
import { buildDemoSeedData } from '../data/demoSeed';
import type {
  CreditRecord,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecord,
  InventoryCategory,
  InventoryItem,
  LanguageMode,
  ParsedVoiceCommand,
  PaymentMethod,
  SaleRecord,
  ShopProfile,
  VoiceInteractionLog,
} from '../types/business';
import { getBcp47Tag, normalizeLanguageCode } from '../utils/languages';
import {
  AppLocalizedError,
  type ErrorCategory,
  formatSafeUserError,
  safeParseJson,
  sanitizeUnicodeText,
  validateAndNormalizeVoiceResponse,
} from '../utils/safeJson';
import {
  calculateSummaryMetrics,
  getCreditBalance,
  getTodayISO,
  makeSafeDocId,
  matchInventoryItemByName,
} from '../utils/ledger';

let firestoreModulePromise: Promise<typeof import('../services/firestoreService')> | null = null;
function loadFirestoreService() {
  if (!firestoreModulePromise) {
    firestoreModulePromise = import('../services/firestoreService');
  }
  return firestoreModulePromise;
}

function formatReadableAuthError(err: unknown, language: LanguageMode = 'en'): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/popup-blocked')) {
    return 'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.';
  }
  if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
    return 'Google sign-in was cancelled before finishing.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network issue during sign-in. Check your internet connection and retry.';
  }
  if (raw.includes('Missing or insufficient permissions')) {
    return 'Unable to access your cloud store permissions right now. Please sign out and sign in again.';
  }
  return formatSafeUserError(err, language);
}

const DEMO_STORAGE_KEY = 'vyapaarvoice_demo_store_v1';

interface DemoState {
  profile: ShopProfile;
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  inventory: InventoryItem[];
  credits: CreditRecord[];
  voiceLogs: VoiceInteractionLog[];
}

function loadDemoState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = safeParseJson<DemoState>(raw);
      if (parsed.ok && parsed.value?.profile && Array.isArray(parsed.value.sales)) {
        return parsed.value;
      }
    }
  } catch {
    // ignore corrupted local storage
  }
  return buildDemoSeedData('demo-shop');
}

export function speakMessage(text: string, lang: LanguageMode) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const cleanText = sanitizeUnicodeText(text).trim();
  if (!cleanText) return;
  try {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.cancel();
    }
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = getBcp47Tag(
      lang,
      typeof navigator !== 'undefined' ? navigator.language : 'en-IN'
    );
    utterance.rate = 0.96;
    window.setTimeout(() => {
      try {
        synth.speak(utterance);
      } catch {
        // ignore speech synthesis restrictions
      }
    }, 60);
  } catch {
    // ignore speech synthesis restrictions in headless browsers
  }
}

export function useShopStore() {
  const [user, setUser] = useState<User | null>(null);
  const [cloudReadyUid, setCloudReadyUid] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);

  const [demoState, setDemoState] = useState<DemoState>(() => loadDemoState());

  // Live Firestore states when authenticated
  const [cloudProfile, setCloudProfile] = useState<ShopProfile | null>(null);
  const [cloudSales, setCloudSales] = useState<SaleRecord[]>([]);
  const [cloudExpenses, setCloudExpenses] = useState<ExpenseRecord[]>([]);
  const [cloudInventory, setCloudInventory] = useState<InventoryItem[]>([]);
  const [cloudCredits, setCloudCredits] = useState<CreditRecord[]>([]);
  const [cloudVoiceLogs, setCloudVoiceLogs] = useState<VoiceInteractionLog[]>([]);

  const isCloudMode = Boolean(user);

  // Persist demo state
  useEffect(() => {
    if (!isCloudMode) {
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
      } catch {
        // ignore quota error
      }
    }
  }, [demoState, isCloudMode]);

  // Check backend AI availability safely (boolean only, never touches secrets)
  useEffect(() => {
    let active = true;
    fetch('/api/health', { headers: { Accept: 'application/json' } })
      .then(async (res) => {
        if (!res.ok) return;
        const text = await res.text();
        const parsed = safeParseJson<{ aiConfigured?: boolean }>(text);
        if (active && parsed.ok && typeof parsed.value.aiConfigured === 'boolean') {
          setAiConfigured(parsed.value.aiConfigured);
        }
      })
      .catch(() => {
        // Keep optimistic default if health check is temporarily unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  // Listen to Firebase Auth
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setLoadingData(true);
        setAuthError(null);
        setCloudReadyUid(null);
        try {
          const fs = await loadFirestoreService();
          const isNew = await fs.ensureShopProfile(
            nextUser.uid,
            nextUser.displayName,
            demoState.profile.preferredLanguage
          );
          if (isNew) {
            await fs.seedSampleDataToFirestore(nextUser.uid);
          }
          if (active) {
            setCloudReadyUid(nextUser.uid);
          }
        } catch (err) {
          if (active) {
            setAuthError(formatReadableAuthError(err));
            setLoadingData(false);
          }
        }
      } else {
        setCloudReadyUid(null);
        setLoadingData(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Subscribe to Firestore collections only after ensureShopProfile succeeds
  useEffect(() => {
    if (!user || cloudReadyUid !== user.uid) return;
    let active = true;
    let unsubStore: (() => void) | undefined;
    setLoadingData(true);
    void loadFirestoreService()
      .then((fs) => {
        if (!active) return;
        unsubStore = fs.subscribeToShopStore(user.uid, {
          onProfile: (p) => {
            setCloudProfile(p);
            setLoadingData(false);
          },
          onSales: setCloudSales,
          onExpenses: setCloudExpenses,
          onInventory: setCloudInventory,
          onCredits: setCloudCredits,
          onVoiceLogs: setCloudVoiceLogs,
          onError: (err) => {
            setAuthError(formatReadableAuthError(err));
            setLoadingData(false);
          },
        });
      })
      .catch((err) => {
        if (active) {
          setAuthError(formatReadableAuthError(err));
          setLoadingData(false);
        }
      });
    return () => {
      active = false;
      unsubStore?.();
    };
  }, [user, cloudReadyUid]);

  const profile = isCloudMode ? cloudProfile || demoState.profile : demoState.profile;
  const sales = isCloudMode ? cloudSales : demoState.sales;
  const expenses = isCloudMode ? cloudExpenses : demoState.expenses;
  const inventory = isCloudMode ? cloudInventory : demoState.inventory;
  const credits = isCloudMode ? cloudCredits : demoState.credits;
  const voiceLogs = isCloudMode ? cloudVoiceLogs : demoState.voiceLogs;

  const language: LanguageMode = normalizeLanguageCode(profile.preferredLanguage, 'auto');

  const summary = useMemo(
    () => calculateSummaryMetrics(sales, expenses, inventory, credits, getTodayISO()),
    [sales, expenses, inventory, credits]
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(formatReadableAuthError(err, language));
    }
  }, [language]);

  const handleSignOut = useCallback(async () => {
    setAuthError(null);
    setCloudReadyUid(null);
    await signOutUser();
  }, []);

  const setLanguage = useCallback(
    async (nextLang: LanguageMode) => {
      const normalized = normalizeLanguageCode(nextLang, 'auto');
      if (user) {
        const fs = await loadFirestoreService();
        await fs.updateShopProfileInFirestore(user.uid, { preferredLanguage: normalized });
      } else {
        setDemoState((prev) => ({
          ...prev,
          profile: { ...prev.profile, preferredLanguage: normalized },
        }));
      }
    },
    [user]
  );

  const updateProfile = useCallback(
    async (updates: Partial<ShopProfile>) => {
      if (user) {
        const fs = await loadFirestoreService();
        await fs.updateShopProfileInFirestore(user.uid, updates);
      } else {
        setDemoState((prev) => ({
          ...prev,
          profile: { ...prev.profile, ...updates },
        }));
      }
    },
    [user]
  );

  const addSale = useCallback(
    async (input: {
      amount: number;
      itemSummary: string;
      paymentMethod: PaymentMethod;
      customerName?: string;
      source: 'manual' | 'voice';
      note?: string;
      date?: string;
    }) => {
      const record: Omit<SaleRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        amount: Number(input.amount),
        itemSummary: input.itemSummary.trim(),
        paymentMethod: input.paymentMethod,
        customerName: input.customerName?.trim() || '',
        source: input.source,
        note: input.note?.trim() || '',
        date: input.date || getTodayISO(),
      };
      if (user) {
        const fs = await loadFirestoreService();
        await fs.addSaleToFirestore(user.uid, record);
      } else {
        const newSale: SaleRecord = {
          ...record,
          id: makeSafeDocId('sale'),
          ownerId: 'demo-shop',
        };
        setDemoState((prev) => ({ ...prev, sales: [newSale, ...prev.sales] }));
      }
    },
    [user]
  );

  const deleteSale = useCallback(
    async (saleId: string) => {
      if (user) {
        const fs = await loadFirestoreService();
        await fs.deleteSaleFromFirestore(user.uid, saleId);
      } else {
        setDemoState((prev) => ({
          ...prev,
          sales: prev.sales.filter((s) => s.id !== saleId),
        }));
      }
    },
    [user]
  );

  const addExpense = useCallback(
    async (input: {
      amount: number;
      category: ExpenseCategory;
      description: string;
      paymentMethod: ExpensePaymentMethod;
      source: 'manual' | 'voice';
      date?: string;
    }) => {
      const record: Omit<ExpenseRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        amount: Number(input.amount),
        category: input.category,
        description: input.description.trim(),
        paymentMethod: input.paymentMethod,
        source: input.source,
        date: input.date || getTodayISO(),
      };
      if (user) {
        const fs = await loadFirestoreService();
        await fs.addExpenseToFirestore(user.uid, record);
      } else {
        const newExp: ExpenseRecord = {
          ...record,
          id: makeSafeDocId('exp'),
          ownerId: 'demo-shop',
        };
        setDemoState((prev) => ({ ...prev, expenses: [newExp, ...prev.expenses] }));
      }
    },
    [user]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      if (user) {
        const fs = await loadFirestoreService();
        await fs.deleteExpenseFromFirestore(user.uid, expenseId);
      } else {
        setDemoState((prev) => ({
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== expenseId),
        }));
      }
    },
    [user]
  );

  const addInventoryItem = useCallback(
    async (input: {
      name: string;
      category: InventoryCategory;
      quantity: number;
      unit: string;
      unitPrice: number;
      reorderLevel: number;
    }) => {
      const existing = matchInventoryItemByName(inventory, input.name);
      if (existing) {
        const nextQty = existing.quantity + Number(input.quantity);
        if (user) {
          const fs = await loadFirestoreService();
          await fs.adjustInventoryInFirestore(user.uid, existing.id, nextQty);
        } else {
          setDemoState((prev) => ({
            ...prev,
            inventory: prev.inventory.map((i) =>
              i.id === existing.id ? { ...i, quantity: nextQty } : i
            ),
          }));
        }
        return;
      }

      if (user) {
        const fs = await loadFirestoreService();
        await fs.addInventoryToFirestore(user.uid, input);
      } else {
        const newItem: InventoryItem = {
          ...input,
          id: makeSafeDocId('inv'),
          ownerId: 'demo-shop',
        };
        setDemoState((prev) => ({
          ...prev,
          inventory: [newItem, ...prev.inventory],
        }));
      }
    },
    [inventory, user]
  );

  const adjustInventoryQuantity = useCallback(
    async (itemId: string, delta: number) => {
      const target = inventory.find((i) => i.id === itemId);
      if (!target) return;
      const nextQty = Math.max(0, Number((target.quantity + delta).toFixed(2)));
      if (user) {
        const fs = await loadFirestoreService();
        await fs.adjustInventoryInFirestore(user.uid, itemId, nextQty);
      } else {
        setDemoState((prev) => ({
          ...prev,
          inventory: prev.inventory.map((i) =>
            i.id === itemId ? { ...i, quantity: nextQty } : i
          ),
        }));
      }
    },
    [inventory, user]
  );

  const deleteInventoryItem = useCallback(
    async (itemId: string) => {
      if (user) {
        const fs = await loadFirestoreService();
        await fs.deleteInventoryFromFirestore(user.uid, itemId);
      } else {
        setDemoState((prev) => ({
          ...prev,
          inventory: prev.inventory.filter((i) => i.id !== itemId),
        }));
      }
    },
    [user]
  );

  const addCustomerCredit = useCallback(
    async (input: {
      customerName: string;
      amount: number;
      phone?: string;
      lastNote?: string;
    }) => {
      const cleanName = input.customerName.trim();
      const openRecord = credits.find(
        (c) =>
          c.status === 'open' &&
          c.customerName.toLowerCase() === cleanName.toLowerCase()
      );
      if (openRecord) {
        const nextTotal = openRecord.totalCredit + Number(input.amount);
        if (user) {
          const fs = await loadFirestoreService();
          await fs.updateCreditRecordInFirestore(user.uid, openRecord, {
            totalCredit: nextTotal,
            lastNote: input.lastNote || openRecord.lastNote,
          });
        } else {
          setDemoState((prev) => ({
            ...prev,
            credits: prev.credits.map((c) =>
              c.id === openRecord.id
                ? {
                    ...c,
                    totalCredit: nextTotal,
                    lastNote: input.lastNote || c.lastNote,
                  }
                : c
            ),
          }));
        }
        return;
      }

      const payload = {
        customerName: cleanName,
        phone: input.phone?.trim() || '',
        totalCredit: Number(input.amount),
        paidAmount: 0,
        status: 'open' as const,
        lastNote: input.lastNote?.trim() || 'Khata entry',
        dueDate: getTodayISO(),
      };
      if (user) {
        const fs = await loadFirestoreService();
        await fs.addCreditToFirestore(user.uid, payload);
      } else {
        const newCredit: CreditRecord = {
          ...payload,
          id: makeSafeDocId('cred'),
          ownerId: 'demo-shop',
        };
        setDemoState((prev) => ({ ...prev, credits: [newCredit, ...prev.credits] }));
      }
    },
    [credits, user]
  );

  const recordCreditPayment = useCallback(
    async (creditIdOrCustomerName: string, paymentAmount: number, note?: string) => {
      const target = credits.find(
        (c) =>
          c.id === creditIdOrCustomerName ||
          (c.status === 'open' &&
            c.customerName.toLowerCase().includes(creditIdOrCustomerName.trim().toLowerCase()))
      );
      if (!target || target.status === 'settled') return false;

      const nextPaid = Math.min(
        target.totalCredit,
        target.paidAmount + Math.max(0, Number(paymentAmount))
      );
      const nextStatus: 'open' | 'settled' =
        nextPaid >= target.totalCredit ? 'settled' : 'open';

      if (user) {
        const fs = await loadFirestoreService();
        await fs.updateCreditRecordInFirestore(user.uid, target, {
          paidAmount: nextPaid,
          lastNote: note || target.lastNote,
        });
      } else {
        setDemoState((prev) => ({
          ...prev,
          credits: prev.credits.map((c) =>
            c.id === target.id
              ? {
                  ...c,
                  paidAmount: nextPaid,
                  status: nextStatus,
                  lastNote: note || c.lastNote,
                }
              : c
          ),
        }));
      }
      return true;
    },
    [credits, user]
  );

  const deleteCredit = useCallback(
    async (creditId: string) => {
      if (user) {
        const fs = await loadFirestoreService();
        await fs.deleteCreditFromFirestore(user.uid, creditId);
      } else {
        setDemoState((prev) => ({
          ...prev,
          credits: prev.credits.filter((c) => c.id !== creditId),
        }));
      }
    },
    [user]
  );

  const addVoiceLog = useCallback(
    async (log: Omit<VoiceInteractionLog, 'id' | 'ownerId' | 'createdAt'>) => {
      if (user) {
        const fs = await loadFirestoreService();
        await fs.addVoiceLogToFirestore(user.uid, log);
      } else {
        const entry: VoiceInteractionLog = {
          ...log,
          id: makeSafeDocId('vlog'),
          ownerId: 'demo-shop',
        };
        setDemoState((prev) => ({
          ...prev,
          voiceLogs: [entry, ...prev.voiceLogs.slice(0, 29)],
        }));
      }
    },
    [user]
  );

  const postVoiceApi = useCallback(
    async (
      url: string,
      payload: unknown,
      inputTranscript?: string
    ): Promise<ParsedVoiceCommand & { transcript?: string }> => {
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let res: Response;
        try {
          res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              Accept: 'application/json',
            },
            body: JSON.stringify(payload),
          });
        } catch {
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          throw new AppLocalizedError('network', 'Network connection failed.');
        }

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const rawText = await res.text();
        const trimmed = rawText.trimStart();
        const looksLikeHtml = trimmed.startsWith('<') || contentType.includes('text/html');
        const isTransientGateway = res.status === 502 || res.status === 503 || res.status === 504;

        if ((looksLikeHtml || isTransientGateway) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }

        if (looksLikeHtml) {
          throw new AppLocalizedError('service_waking', 'AI service is waking up.', res.status);
        }

        if (contentType && !contentType.includes('json') && !contentType.includes('text/plain')) {
          throw new AppLocalizedError('malformed_response', 'Unexpected response format.', res.status);
        }

        const parsedResult = safeParseJson<Record<string, unknown>>(rawText);
        if (!parsedResult.ok) {
          if (parsedResult.reason === 'empty') {
            throw new AppLocalizedError('empty_response', 'Empty response from AI service.', res.status);
          }
          throw new AppLocalizedError('malformed_response', 'Invalid JSON response from AI service.', res.status);
        }

        const data = parsedResult.value;
        if (!res.ok) {
          const code = typeof data.code === 'string' ? (data.code as ErrorCategory) : undefined;
          const errMsg =
            typeof data.error === 'string' && data.error.trim()
              ? data.error
              : `Voice request failed (${res.status}).`;
          if (code) {
            throw new AppLocalizedError(code, errMsg, res.status);
          }
          throw new Error(errMsg);
        }

        const transcriptText =
          typeof data.transcript === 'string' ? sanitizeUnicodeText(data.transcript).trim() : inputTranscript;
        const normalized = validateAndNormalizeVoiceResponse(data, language, transcriptText);
        if (!normalized) {
          throw new AppLocalizedError('malformed_response', 'Incomplete response from AI service.', res.status);
        }

        return {
          ...normalized,
          ...(typeof data.transcript === 'string' ? { transcript: transcriptText } : {}),
        };
      }
      throw new AppLocalizedError('network', 'Unable to reach AI service.');
    },
    [language]
  );

  const interpretVoiceCommand = useCallback(
    async (transcript: string): Promise<ParsedVoiceCommand> => {
      const cleanTranscript = sanitizeUnicodeText(transcript).trim();
      if (!cleanTranscript) {
        throw new AppLocalizedError('empty_input', 'Command cannot be empty.');
      }

      const context = {
        shopName: profile.shopName,
        todayDate: getTodayISO(),
        todaySales: summary.todaySales,
        todayExpenses: summary.todayExpenses,
        totalSales: summary.totalSales,
        totalExpenses: summary.totalExpenses,
        netProfit: summary.netProfit,
        pendingCreditTotal: summary.pendingCreditTotal,
        inventorySummary: inventory.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          unitPrice: i.unitPrice,
        })),
        creditsSummary: credits
          .filter((c) => c.status === 'open')
          .map((c) => ({
            customerName: c.customerName,
            dueAmount: getCreditBalance(c),
          })),
      };

      return postVoiceApi('/api/voice/interpret', {
        transcript: cleanTranscript,
        language,
        context,
      }, cleanTranscript);
    },
    [profile.shopName, summary, inventory, credits, language, postVoiceApi]
  );

  const interpretVoiceAudio = useCallback(
    async (
      audioBase64: string,
      mimeType: string
    ): Promise<ParsedVoiceCommand & { transcript: string }> => {
      const context = {
        shopName: profile.shopName,
        todayDate: getTodayISO(),
        todaySales: summary.todaySales,
        todayExpenses: summary.todayExpenses,
        totalSales: summary.totalSales,
        totalExpenses: summary.totalExpenses,
        netProfit: summary.netProfit,
        pendingCreditTotal: summary.pendingCreditTotal,
        inventorySummary: inventory.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          unitPrice: i.unitPrice,
        })),
        creditsSummary: credits
          .filter((c) => c.status === 'open')
          .map((c) => ({
            customerName: c.customerName,
            dueAmount: getCreditBalance(c),
          })),
      };

      const res = await postVoiceApi('/api/voice/audio', {
        audioBase64,
        mimeType,
        language,
        context,
      });

      return {
        ...res,
        transcript: res.transcript || '',
      };
    },
    [profile.shopName, summary, inventory, credits, language, postVoiceApi]
  );

  const resetDemoData = useCallback(async () => {
    if (user) {
      const fs = await loadFirestoreService();
      await fs.seedSampleDataToFirestore(user.uid);
    } else {
      setDemoState(buildDemoSeedData('demo-shop'));
    }
  }, [user]);

  return {
    user,
    authReady,
    isCloudMode,
    loadingData,
    authError,
    aiConfigured,
    profile,
    language,
    sales,
    expenses,
    inventory,
    credits,
    voiceLogs,
    summary,
    handleGoogleSignIn,
    handleSignOut,
    setLanguage,
    updateProfile,
    addSale,
    deleteSale,
    addExpense,
    deleteExpense,
    addInventoryItem,
    adjustInventoryQuantity,
    deleteInventoryItem,
    addCustomerCredit,
    recordCreditPayment,
    deleteCredit,
    addVoiceLog,
    interpretVoiceCommand,
    interpretVoiceAudio,
    resetDemoData,
  };
}
