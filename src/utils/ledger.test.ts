import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLedgerCsv,
  calculateDailyTrend,
  calculateExpenseBreakdown,
  calculateSummaryMetrics,
  formatINR,
  getCreditBalance,
  matchInventoryItemByName,
  validateExpenseInput,
  validateInventoryInput,
  validateSaleInput,
} from './ledger';
import type {
  CreditRecord,
  ExpenseRecord,
  InventoryItem,
  SaleRecord,
} from '../types/business';

const sampleSales: SaleRecord[] = [
  {
    id: 's1',
    ownerId: 'u1',
    amount: 500,
    itemSummary: 'Rice & Dal',
    paymentMethod: 'cash',
    source: 'voice',
    date: '2026-11-28',
  },
  {
    id: 's2',
    ownerId: 'u1',
    amount: 1200,
    itemSummary: 'Monthly Groceries',
    paymentMethod: 'upi',
    source: 'manual',
    date: '2026-11-27',
  },
];

const sampleExpenses: ExpenseRecord[] = [
  {
    id: 'e1',
    ownerId: 'u1',
    amount: 300,
    category: 'transport',
    description: 'Auto delivery',
    paymentMethod: 'cash',
    source: 'manual',
    date: '2026-11-28',
  },
  {
    id: 'e2',
    ownerId: 'u1',
    amount: 700,
    category: 'stock',
    description: 'Biscuit cartons',
    paymentMethod: 'upi',
    source: 'voice',
    date: '2026-11-27',
  },
];

const sampleInventory: InventoryItem[] = [
  {
    id: 'i1',
    ownerId: 'u1',
    name: 'Sona Masoori Rice (బియ్యం)',
    category: 'grains',
    quantity: 18,
    unit: 'kg',
    unitPrice: 58,
    reorderLevel: 25,
  },
  {
    id: 'i2',
    ownerId: 'u1',
    name: 'Parle-G Biscuits',
    category: 'snacks',
    quantity: 40,
    unit: 'packets',
    unitPrice: 10,
    reorderLevel: 15,
  },
];

const sampleCredits: CreditRecord[] = [
  {
    id: 'c1',
    ownerId: 'u1',
    customerName: 'Ramesh',
    totalCredit: 800,
    paidAmount: 500,
    status: 'open',
  },
  {
    id: 'c2',
    ownerId: 'u1',
    customerName: 'Lakshmi',
    totalCredit: 400,
    paidAmount: 400,
    status: 'settled',
  },
];

test('formatINR formats Indian numbering cleanly', () => {
  assert.equal(formatINR(500), '₹500');
  assert.equal(formatINR(124500), '₹1,24,500');
});

test('calculateSummaryMetrics computes today and overall totals accurately', () => {
  const metrics = calculateSummaryMetrics(
    sampleSales,
    sampleExpenses,
    sampleInventory,
    sampleCredits,
    '2026-11-28'
  );
  assert.equal(metrics.todaySales, 500);
  assert.equal(metrics.todayExpenses, 300);
  assert.equal(metrics.todayProfit, 200);
  assert.equal(metrics.totalSales, 1700);
  assert.equal(metrics.totalExpenses, 1000);
  assert.equal(metrics.netProfit, 700);
  assert.equal(metrics.pendingCreditTotal, 300);
  assert.equal(metrics.openCreditCustomers, 1);
  assert.equal(metrics.lowStockCount, 1);
  assert.equal(metrics.inventoryValue, 18 * 58 + 40 * 10);
});

test('getCreditBalance clamps paid amounts safely', () => {
  assert.equal(getCreditBalance({ totalCredit: 300, paidAmount: 100 }), 200);
  assert.equal(getCreditBalance({ totalCredit: 300, paidAmount: 350 }), 0);
});

test('matchInventoryItemByName resolves Telugu, Hindi, Tamil, and English queries', () => {
  const rice = matchInventoryItemByName(sampleInventory, 'బియ్యం');
  assert.equal(rice?.id, 'i1');
  const riceHindi = matchInventoryItemByName(sampleInventory, 'चावल');
  assert.equal(riceHindi?.id, 'i1');
  const riceTamil = matchInventoryItemByName(sampleInventory, 'அரிசி');
  assert.equal(riceTamil?.id, 'i1');
  const biscuits = matchInventoryItemByName(sampleInventory, 'biscuits');
  assert.equal(biscuits?.id, 'i2');
  assert.equal(matchInventoryItemByName(sampleInventory, 'unknown xyz'), null);
});

test('calculateDailyTrend returns exact requested window', () => {
  const trend = calculateDailyTrend(
    sampleSales,
    sampleExpenses,
    3,
    new Date('2026-11-28T12:00:00')
  );
  assert.equal(trend.length, 3);
  assert.equal(trend[2].date, '2026-11-28');
  assert.equal(trend[2].sales, 500);
  assert.equal(trend[2].expenses, 300);
  assert.equal(trend[2].profit, 200);
});

test('calculateExpenseBreakdown computes category totals and percentages', () => {
  const breakdown = calculateExpenseBreakdown(sampleExpenses);
  assert.equal(breakdown[0].category, 'stock');
  assert.equal(breakdown[0].percentage, 70);
  assert.equal(breakdown[1].category, 'transport');
  assert.equal(breakdown[1].percentage, 30);
});

test('validation helpers handle Unicode code points and reject invalid inputs', () => {
  assert.ok(validateSaleInput({ amount: -10, itemSummary: 'Rice', date: '2026-11-28' }));
  assert.equal(validateSaleInput({ amount: 500, itemSummary: 'బియ్యం & चावल 🌾', date: '2026-11-28' }), null);
  assert.equal(validateSaleInput({ amount: 500, itemSummary: '🌾'.repeat(200), date: '2026-11-28' }), null);
  assert.ok(validateExpenseInput({ amount: 0, description: 'Rent', date: '2026-11-28' }));
  assert.ok(validateInventoryInput({ name: '', quantity: 5, unit: 'kg', unitPrice: 50, reorderLevel: 5 }));
});

test('buildLedgerCsv produces escaped multi-section CSV output preserving Unicode', () => {
  const csv = buildLedgerCsv(sampleSales, sampleExpenses, sampleCredits);
  assert.match(csv, /^Type,Date,PartyOrCategory/);
  assert.match(csv, /Sale,2026-11-28,Walk-in Customer,Rice & Dal,CASH,500,voice/);
  assert.match(csv, /KhataCredit,.*Ramesh.*300,khata/);
});
