import type {
  CreditRecord,
  ExpenseRecord,
  InventoryItem,
  SaleRecord,
  ShopProfile,
  VoiceInteractionLog,
} from '../types/business';
import { getLastNDates, getTodayISO } from '../utils/ledger';

export function buildDemoSeedData(ownerId: string = 'demo-shop') {
  const dates = getLastNDates(7);
  const today = getTodayISO();
  const yesterday = dates[5] || today;
  const twoDaysAgo = dates[4] || today;
  const threeDaysAgo = dates[3] || today;
  const fourDaysAgo = dates[2] || today;

  const profile: ShopProfile = {
    ownerId,
    shopName: 'Sri Lakshmi Kirana & General Stores',
    ownerName: 'Srinivas Rao',
    phone: '+91 98480 12345',
    address: 'Main Bazaar Road, Vijayawada',
    preferredLanguage: 'mixed',
    lowStockThreshold: 15,
    voiceReplyEnabled: true,
  };

  const sales: SaleRecord[] = [
    {
      id: 'sale_1',
      ownerId,
      amount: 1450,
      itemSummary: 'Sona Masoori Rice 10kg, Toor Dal & Oil',
      paymentMethod: 'upi',
      customerName: 'Anitha Garu',
      source: 'voice',
      date: today,
    },
    {
      id: 'sale_2',
      ownerId,
      amount: 680,
      itemSummary: 'Milk Packets, Bread & Tea Powder',
      paymentMethod: 'cash',
      source: 'manual',
      date: today,
    },
    {
      id: 'sale_3',
      ownerId,
      amount: 320,
      itemSummary: 'Biscuits & Cold Drinks Counter',
      paymentMethod: 'cash',
      source: 'voice',
      date: today,
    },
    {
      id: 'sale_4',
      ownerId,
      amount: 2150,
      itemSummary: 'Monthly Kirana Provision Basket',
      paymentMethod: 'upi',
      customerName: 'Venkatesh',
      source: 'manual',
      date: yesterday,
    },
    {
      id: 'sale_5',
      ownerId,
      amount: 1620,
      itemSummary: 'Cooking Oil, Sugar & Spices',
      paymentMethod: 'cash',
      source: 'manual',
      date: twoDaysAgo,
    },
    {
      id: 'sale_6',
      ownerId,
      amount: 1890,
      itemSummary: 'Daily Counter Sales',
      paymentMethod: 'upi',
      source: 'manual',
      date: threeDaysAgo,
    },
    {
      id: 'sale_7',
      ownerId,
      amount: 1340,
      itemSummary: 'Snacks & Beverages',
      paymentMethod: 'card',
      source: 'manual',
      date: fourDaysAgo,
    },
  ];

  const expenses: ExpenseRecord[] = [
    {
      id: 'exp_1',
      ownerId,
      amount: 450,
      category: 'transport',
      description: 'Wholesale Market Auto Transport',
      paymentMethod: 'cash',
      source: 'manual',
      date: today,
    },
    {
      id: 'exp_2',
      ownerId,
      amount: 1200,
      category: 'electricity',
      description: 'Shop Electricity & Freezer Bill',
      paymentMethod: 'upi',
      source: 'voice',
      date: yesterday,
    },
    {
      id: 'exp_3',
      ownerId,
      amount: 2400,
      category: 'stock',
      description: 'Parle-G & Snack Cartons Restock',
      paymentMethod: 'bank',
      source: 'manual',
      date: twoDaysAgo,
    },
    {
      id: 'exp_4',
      ownerId,
      amount: 600,
      category: 'staff',
      description: 'Helper Daily Allowance',
      paymentMethod: 'cash',
      source: 'manual',
      date: fourDaysAgo,
    },
  ];

  const inventory: InventoryItem[] = [
    {
      id: 'inv_1',
      ownerId,
      name: 'Sona Masoori Rice (బియ్యం)',
      category: 'grains',
      quantity: 42,
      unit: 'kg',
      unitPrice: 58,
      reorderLevel: 20,
    },
    {
      id: 'inv_2',
      ownerId,
      name: 'Toor Dal (కందిపప్పు)',
      category: 'grains',
      quantity: 9,
      unit: 'kg',
      unitPrice: 145,
      reorderLevel: 15,
    },
    {
      id: 'inv_3',
      ownerId,
      name: 'Freedom Sunflower Oil (నూనె)',
      category: 'spices',
      quantity: 12,
      unit: 'liters',
      unitPrice: 138,
      reorderLevel: 15,
    },
    {
      id: 'inv_4',
      ownerId,
      name: 'Parle-G Gold Biscuits',
      category: 'snacks',
      quantity: 38,
      unit: 'packets',
      unitPrice: 10,
      reorderLevel: 20,
    },
    {
      id: 'inv_5',
      ownerId,
      name: 'Tata Tea Gold',
      category: 'beverages',
      quantity: 24,
      unit: 'packets',
      unitPrice: 110,
      reorderLevel: 10,
    },
    {
      id: 'inv_6',
      ownerId,
      name: 'Amul Taaza Milk (పాలు)',
      category: 'dairy',
      quantity: 11,
      unit: 'packets',
      unitPrice: 28,
      reorderLevel: 15,
    },
  ];

  const credits: CreditRecord[] = [
    {
      id: 'cred_1',
      ownerId,
      customerName: 'Ramesh',
      phone: '9848122334',
      totalCredit: 800,
      paidAmount: 500,
      status: 'open',
      lastNote: 'Rice 5kg + Oil 1L',
      dueDate: today,
    },
    {
      id: 'cred_2',
      ownerId,
      customerName: 'Suresh Babu',
      phone: '9989044556',
      totalCredit: 450,
      paidAmount: 0,
      status: 'open',
      lastNote: 'Evening snacks & tea',
      dueDate: yesterday,
    },
    {
      id: 'cred_3',
      ownerId,
      customerName: 'Padmavathi',
      phone: '9177233445',
      totalCredit: 600,
      paidAmount: 600,
      status: 'settled',
      lastNote: 'Paid via PhonePe UPI',
      dueDate: twoDaysAgo,
    },
  ];

  const voiceLogs: VoiceInteractionLog[] = [
    {
      id: 'vlog_1',
      ownerId,
      transcript: 'ఈరోజు 1450 రూపాయల సేల్స్ నమోదు చేయి.',
      language: 'te',
      intent: 'record_sale',
      replyText: '₹1,450 సేల్స్ విజయవంతంగా నమోదు చేయబడ్డాయి.',
      confirmed: true,
    },
  ];

  return { profile, sales, expenses, inventory, credits, voiceLogs };
}
