import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../firebase';
import { db } from '../firebaseDb';
import type {
  CreditRecord,
  ExpenseRecord,
  InventoryItem,
  LanguageMode,
  SaleRecord,
  ShopProfile,
  VoiceInteractionLog,
} from '../types/business';
import { buildDemoSeedData } from '../data/demoSeed';
import { makeSafeDocId } from '../utils/ledger';
import { safeTruncateUnicode } from '../utils/safeJson';

export async function ensureShopProfile(
  uid: string,
  displayName: string | null,
  preferredLanguage: LanguageMode = 'auto'
): Promise<boolean> {
  const ref = doc(db, 'shops', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return false; // existing shop
    }
    await setDoc(ref, {
      ownerId: uid,
      shopName: displayName ? safeTruncateUnicode(`${displayName}'s Kirana Store`, 100) : 'My Kirana Store',
      ownerName: displayName ? safeTruncateUnicode(displayName, 100) : 'Shop Owner',
      phone: '',
      address: '',
      preferredLanguage,
      lowStockThreshold: 15,
      voiceReplyEnabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true; // newly created
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${uid}`);
  }
}

export async function createInitialShopProfile(
  uid: string,
  profile: Omit<ShopProfile, 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const ref = doc(db, 'shops', uid);
  try {
    await setDoc(ref, {
      ownerId: uid,
      shopName: safeTruncateUnicode(profile.shopName, 100),
      ownerName: safeTruncateUnicode(profile.ownerName, 100),
      phone: safeTruncateUnicode(profile.phone || '', 20),
      address: safeTruncateUnicode(profile.address || '', 200),
      preferredLanguage: safeTruncateUnicode(String(profile.preferredLanguage || 'auto'), 32),
      lowStockThreshold: profile.lowStockThreshold,
      voiceReplyEnabled: profile.voiceReplyEnabled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shops/${uid}`);
  }
}

export async function updateShopProfileInFirestore(
  uid: string,
  updates: Partial<Omit<ShopProfile, 'ownerId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const ref = doc(db, 'shops', uid);
  try {
    const cleanUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.shopName !== undefined) cleanUpdates.shopName = safeTruncateUnicode(updates.shopName, 100);
    if (updates.ownerName !== undefined) cleanUpdates.ownerName = safeTruncateUnicode(updates.ownerName, 100);
    if (updates.phone !== undefined) cleanUpdates.phone = safeTruncateUnicode(updates.phone, 20);
    if (updates.address !== undefined) cleanUpdates.address = safeTruncateUnicode(updates.address, 200);
    if (updates.preferredLanguage !== undefined) cleanUpdates.preferredLanguage = safeTruncateUnicode(String(updates.preferredLanguage), 32);
    if (updates.lowStockThreshold !== undefined) cleanUpdates.lowStockThreshold = updates.lowStockThreshold;
    if (updates.voiceReplyEnabled !== undefined) cleanUpdates.voiceReplyEnabled = updates.voiceReplyEnabled;
    await updateDoc(ref, cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shops/${uid}`);
  }
}

export interface StoreSubscriptions {
  onProfile: (profile: ShopProfile | null) => void;
  onSales: (sales: SaleRecord[]) => void;
  onExpenses: (expenses: ExpenseRecord[]) => void;
  onInventory: (items: InventoryItem[]) => void;
  onCredits: (credits: CreditRecord[]) => void;
  onVoiceLogs: (logs: VoiceInteractionLog[]) => void;
  onError?: (err: unknown) => void;
}

export function subscribeToShopStore(uid: string, callbacks: StoreSubscriptions): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const reportSnapshotError = (err: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      callbacks.onError?.(wrapped);
    }
  };

  const profileRef = doc(db, 'shops', uid);
  unsubs.push(
    onSnapshot(
      profileRef,
      (snap) => {
        callbacks.onProfile(snap.exists() ? (snap.data() as ShopProfile) : null);
      },
      (err) => reportSnapshotError(err, OperationType.GET, `shops/${uid}`)
    )
  );

  const salesPath = `shops/${uid}/sales`;
  unsubs.push(
    onSnapshot(
      query(collection(db, salesPath), orderBy('date', 'desc')),
      (snap) => {
        callbacks.onSales(
          snap.docs.map((d) => ({ ...(d.data() as Omit<SaleRecord, 'id'>), id: d.id }))
        );
      },
      (err) => reportSnapshotError(err, OperationType.LIST, salesPath)
    )
  );

  const expensesPath = `shops/${uid}/expenses`;
  unsubs.push(
    onSnapshot(
      query(collection(db, expensesPath), orderBy('date', 'desc')),
      (snap) => {
        callbacks.onExpenses(
          snap.docs.map((d) => ({ ...(d.data() as Omit<ExpenseRecord, 'id'>), id: d.id }))
        );
      },
      (err) => reportSnapshotError(err, OperationType.LIST, expensesPath)
    )
  );

  const invPath = `shops/${uid}/inventory`;
  unsubs.push(
    onSnapshot(
      collection(db, invPath),
      (snap) => {
        callbacks.onInventory(
          snap.docs.map((d) => ({ ...(d.data() as Omit<InventoryItem, 'id'>), id: d.id }))
        );
      },
      (err) => reportSnapshotError(err, OperationType.LIST, invPath)
    )
  );

  const creditsPath = `shops/${uid}/credits`;
  unsubs.push(
    onSnapshot(
      collection(db, creditsPath),
      (snap) => {
        callbacks.onCredits(
          snap.docs.map((d) => ({ ...(d.data() as Omit<CreditRecord, 'id'>), id: d.id }))
        );
      },
      (err) => reportSnapshotError(err, OperationType.LIST, creditsPath)
    )
  );

  const logsPath = `shops/${uid}/voiceLogs`;
  unsubs.push(
    onSnapshot(
      query(collection(db, logsPath), orderBy('createdAt', 'desc')),
      (snap) => {
        callbacks.onVoiceLogs(
          snap.docs.map((d) => ({ ...(d.data() as Omit<VoiceInteractionLog, 'id'>), id: d.id }))
        );
      },
      (err) => reportSnapshotError(err, OperationType.LIST, logsPath)
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function addSaleToFirestore(
  uid: string,
  sale: Omit<SaleRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeDocId('sale');
  const path = `shops/${uid}/sales/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      amount: Number(sale.amount),
      itemSummary: safeTruncateUnicode(sale.itemSummary.trim(), 200),
      paymentMethod: sale.paymentMethod,
      customerName: safeTruncateUnicode((sale.customerName || '').trim(), 100),
      source: sale.source,
      note: safeTruncateUnicode((sale.note || '').trim(), 300),
      date: sale.date,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSaleFromFirestore(uid: string, saleId: string): Promise<void> {
  const path = `shops/${uid}/sales/${saleId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addExpenseToFirestore(
  uid: string,
  expense: Omit<ExpenseRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeDocId('exp');
  const path = `shops/${uid}/expenses/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      amount: Number(expense.amount),
      category: expense.category,
      description: safeTruncateUnicode(expense.description.trim(), 200),
      paymentMethod: expense.paymentMethod,
      source: expense.source,
      date: expense.date,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExpenseFromFirestore(uid: string, expenseId: string): Promise<void> {
  const path = `shops/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addInventoryToFirestore(
  uid: string,
  item: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeDocId('inv');
  const path = `shops/${uid}/inventory/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      name: safeTruncateUnicode(item.name.trim(), 120),
      category: item.category,
      quantity: Math.max(0, Number(item.quantity)),
      unit: safeTruncateUnicode(item.unit.trim(), 20),
      unitPrice: Math.max(0, Number(item.unitPrice)),
      reorderLevel: Math.max(0, Number(item.reorderLevel)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adjustInventoryInFirestore(
  uid: string,
  itemId: string,
  newQuantity: number
): Promise<void> {
  const path = `shops/${uid}/inventory/${itemId}`;
  try {
    await updateDoc(doc(db, path), {
      quantity: Math.max(0, Number(newQuantity)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInventoryFromFirestore(uid: string, itemId: string): Promise<void> {
  const path = `shops/${uid}/inventory/${itemId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addCreditToFirestore(
  uid: string,
  credit: Omit<CreditRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeDocId('cred');
  const path = `shops/${uid}/credits/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      customerName: safeTruncateUnicode(credit.customerName.trim(), 100),
      phone: safeTruncateUnicode((credit.phone || '').trim(), 20),
      totalCredit: Math.max(0, Number(credit.totalCredit)),
      paidAmount: Math.min(Number(credit.totalCredit), Math.max(0, Number(credit.paidAmount))),
      status: credit.paidAmount >= credit.totalCredit ? 'settled' : 'open',
      lastNote: safeTruncateUnicode((credit.lastNote || '').trim(), 200),
      dueDate: safeTruncateUnicode((credit.dueDate || '').trim(), 20),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCreditRecordInFirestore(
  uid: string,
  credit: CreditRecord,
  updates: { totalCredit?: number; paidAmount?: number; lastNote?: string }
): Promise<void> {
  const path = `shops/${uid}/credits/${credit.id}`;
  const nextTotal = updates.totalCredit !== undefined ? updates.totalCredit : credit.totalCredit;
  const nextPaid = Math.min(
    nextTotal,
    Math.max(0, updates.paidAmount !== undefined ? updates.paidAmount : credit.paidAmount)
  );
  const nextStatus = nextPaid >= nextTotal ? 'settled' : 'open';
  try {
    await updateDoc(doc(db, path), {
      totalCredit: nextTotal,
      paidAmount: nextPaid,
      status: nextStatus,
      lastNote: safeTruncateUnicode(updates.lastNote ?? credit.lastNote ?? '', 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCreditFromFirestore(uid: string, creditId: string): Promise<void> {
  const path = `shops/${uid}/credits/${creditId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addVoiceLogToFirestore(
  uid: string,
  log: Omit<VoiceInteractionLog, 'id' | 'ownerId' | 'createdAt'>
): Promise<void> {
  const id = makeSafeDocId('vlog');
  const path = `shops/${uid}/voiceLogs/${id}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      transcript: safeTruncateUnicode(log.transcript.trim(), 4000),
      language: safeTruncateUnicode(String(log.language || 'auto'), 32),
      intent: safeTruncateUnicode(log.intent, 60),
      replyText: safeTruncateUnicode(log.replyText.trim(), 4000),
      confirmed: Boolean(log.confirmed),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedSampleDataToFirestore(uid: string): Promise<void> {
  const seed = buildDemoSeedData(uid);
  const batch = writeBatch(db);
  try {
    for (const s of seed.sales) {
      batch.set(doc(db, `shops/${uid}/sales/${s.id}`), {
        ownerId: uid,
        amount: s.amount,
        itemSummary: s.itemSummary,
        paymentMethod: s.paymentMethod,
        customerName: s.customerName || '',
        source: s.source,
        note: s.note || '',
        date: s.date,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const e of seed.expenses) {
      batch.set(doc(db, `shops/${uid}/expenses/${e.id}`), {
        ownerId: uid,
        amount: e.amount,
        category: e.category,
        description: e.description,
        paymentMethod: e.paymentMethod,
        source: e.source,
        date: e.date,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const i of seed.inventory) {
      batch.set(doc(db, `shops/${uid}/inventory/${i.id}`), {
        ownerId: uid,
        name: i.name,
        category: i.category,
        quantity: i.quantity,
        unit: i.unit,
        unitPrice: i.unitPrice,
        reorderLevel: i.reorderLevel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const c of seed.credits) {
      batch.set(doc(db, `shops/${uid}/credits/${c.id}`), {
        ownerId: uid,
        customerName: c.customerName,
        phone: c.phone || '',
        totalCredit: c.totalCredit,
        paidAmount: c.paidAmount,
        status: c.status,
        lastNote: c.lastNote || '',
        dueDate: c.dueDate || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${uid}/seed`);
  }
}
